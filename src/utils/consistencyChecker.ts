import { Person } from '../types/family';
import { levenshteinDistance, normalizePersianText } from './smartSearch';
import { toPersianDigits } from './persian';

export type CalendarKind = 'jalali' | 'gregorian';

export interface YearInfo {
  year: number;
  calendar: CalendarKind;
  approxGregorianYear: number;
}

export type IssueSeverity = 'error' | 'warning' | 'info';
export type IssueCategory = 'duplicate' | 'dates' | 'structure' | 'orphan';

export interface ConsistencyIssue {
  id: string;
  category: IssueCategory;
  severity: IssueSeverity;
  title: string;
  description: string;
  personIds: string[];
}

export interface ConsistencyReport {
  issues: ConsistencyIssue[];
  healthScore: number;
  counts: {
    total: number;
    errors: number;
    warnings: number;
    infos: number;
    byCategory: Record<IssueCategory, number>;
  };
}

export interface ReferenceYear {
  gregorian: number;
  jalali: number;
}

export function getDefaultReferenceYear(now: Date = new Date()): ReferenceYear {
  const gregorian = now.getFullYear();
  // Before ~March 21 (Farvardin 1), Jalali year is gregorian - 622; otherwise gregorian - 621
  const isBeforeNowruz = now.getMonth() < 2 || (now.getMonth() === 2 && now.getDate() < 21);
  const jalali = gregorian - (isBeforeNowruz ? 622 : 621);
  return { gregorian, jalali };
}

/**
 * Extracts a 4-digit year from a Persian/Arabic/Latin date string and detects its calendar.
 * - 1100..1450 => 'jalali' (approxGregorianYear = y + 621)
 * - 1700..2100 => 'gregorian'
 */
export function parseYearInfo(raw?: string | number | null): YearInfo | null {
  if (raw === undefined || raw === null) return null;
  const normalized = normalizePersianText(String(raw));
  const match = normalized.match(/\b(\d{4})\b/);
  if (!match) return null;
  const year = Number.parseInt(match[1], 10);
  if (Number.isNaN(year)) return null;

  if (year >= 1100 && year <= 1450) {
    return { year, calendar: 'jalali', approxGregorianYear: year + 621 };
  }
  if (year >= 1700 && year <= 2100) {
    return { year, calendar: 'gregorian', approxGregorianYear: year };
  }
  return null;
}

/**
 * Returns (a - b) in years. Uses direct subtraction when calendars match,
 * and Jalali <-> Gregorian approximation (+621) when calendars differ.
 */
export function diffYears(a: YearInfo, b: YearInfo): number {
  if (a.calendar === b.calendar) {
    return a.year - b.year;
  }
  return a.approxGregorianYear - b.approxGregorianYear;
}

/**
 * Computes approximate age of a person as of the reference year.
 */
export function computeApproxAge(
  birth: YearInfo,
  ref: ReferenceYear = getDefaultReferenceYear()
): number {
  return birth.calendar === 'jalali' ? ref.jalali - birth.year : ref.gregorian - birth.year;
}

function getFatherId(person: Person, peopleMap: Map<string, Person>): string | null {
  for (const pid of person.parentIds) {
    const parent = peopleMap.get(pid);
    if (parent && parent.gender === 'male') return parent.id;
  }
  return null;
}

/**
 * Runs a comprehensive consistency analysis over the family tree:
 * 1. Potential duplicate members
 * 2. Impossible or contradictory dates
 * 3. Structural relationship anomalies (self-links, >2 parents, asymmetric spouses)
 * 4. Disconnected (orphan) members
 */
export function analyzeTreeConsistency(
  people: Person[],
  referenceYear: ReferenceYear = getDefaultReferenceYear()
): ConsistencyReport {
  const issues: ConsistencyIssue[] = [];

  if (people.length === 0) {
    return {
      issues: [],
      healthScore: 100,
      counts: {
        total: 0,
        errors: 0,
        warnings: 0,
        infos: 0,
        byCategory: { duplicate: 0, dates: 0, structure: 0, orphan: 0 },
      },
    };
  }

  const peopleMap = new Map<string, Person>();
  for (const p of people) {
    peopleMap.set(p.id, p);
  }

  const birthMap = new Map<string, YearInfo | null>();
  const deathMap = new Map<string, YearInfo | null>();
  const childrenCountMap = new Map<string, number>();
  const incomingSpouseMap = new Map<string, Set<string>>();

  for (const p of people) {
    birthMap.set(p.id, parseYearInfo(p.birthDate));
    deathMap.set(p.id, parseYearInfo(p.deathDate));
    childrenCountMap.set(p.id, 0);
    incomingSpouseMap.set(p.id, new Set());
  }

  for (const p of people) {
    for (const pid of new Set(p.parentIds)) {
      if (pid !== p.id && peopleMap.has(pid)) {
        childrenCountMap.set(pid, (childrenCountMap.get(pid) ?? 0) + 1);
      }
    }
    for (const sid of new Set(p.spouseIds)) {
      if (sid !== p.id && peopleMap.has(sid)) {
        incomingSpouseMap.get(sid)?.add(p.id);
      }
    }
  }

  // 1. Potential duplicates (checked once per pair with sorted IDs)
  const seenDupPairs = new Set<string>();
  const normNameMap = new Map<string, string>();
  for (const p of people) {
    normNameMap.set(p.id, normalizePersianText(p.fullName));
  }

  for (let i = 0; i < people.length; i += 1) {
    for (let j = i + 1; j < people.length; j += 1) {
      const first = people[i];
      const second = people[j];
      const [a, b] = first.id < second.id ? [first, second] : [second, first];
      const pairKey = `${a.id}::${b.id}`;
      if (seenDupPairs.has(pairKey)) continue;

      const nameA = normNameMap.get(a.id) ?? '';
      const nameB = normNameMap.get(b.id) ?? '';
      if (!nameA || !nameB) continue;

      const exactMatch = nameA === nameB;
      let isLikelyDup = exactMatch;
      let reason = 'نام کامل یکسان دارند';

      if (!isLikelyDup) {
        const minLen = Math.min(nameA.length, nameB.length);
        const maxDist = minLen >= 7 ? 2 : minLen >= 4 ? 1 : 0;
        if (maxDist > 0 && levenshteinDistance(nameA, nameB) <= maxDist) {
          const fatherA = getFatherId(a, peopleMap);
          const fatherB = getFatherId(b, peopleMap);
          const sameFather = Boolean(fatherA && fatherB && fatherA === fatherB);

          const birthA = birthMap.get(a.id);
          const birthB = birthMap.get(b.id);
          const sameBirthYear = Boolean(birthA && birthB && diffYears(birthA, birthB) === 0);

          if (sameFather) {
            isLikelyDup = true;
            reason = 'نام بسیار مشابه و پدر مشترک دارند';
          } else if (sameBirthYear) {
            isLikelyDup = true;
            reason = 'نام بسیار مشابه و سال تولد یکسان دارند';
          }
        }
      }

      if (isLikelyDup) {
        seenDupPairs.add(pairKey);
        issues.push({
          id: `dup:${pairKey}`,
          category: 'duplicate',
          severity: 'warning',
          title: 'احتمال ثبت تکراری عضو',
          description: `«${a.fullName}» و «${b.fullName}» ${reason}. لطفاً بررسی کنید که یک فرد دوبار ثبت نشده باشد.`,
          personIds: [a.id, b.id],
        });
      }
    }
  }

  // 2. Date consistency & 3. Structural consistency
  for (const p of people) {
    const birth = birthMap.get(p.id) ?? null;
    const death = deathMap.get(p.id) ?? null;

    if (birth && death && diffYears(death, birth) < 0) {
      issues.push({
        id: `dates:death-before-birth:${p.id}`,
        category: 'dates',
        severity: 'error',
        title: 'سال فوت قبل از سال تولد',
        description: `برای «${p.fullName}» سال فوت (${toPersianDigits(death.year)}) قبل از سال تولد (${toPersianDigits(birth.year)}) ثبت شده است.`,
        personIds: [p.id],
      });
    }

    if (p.isAlive && p.deathDate && p.deathDate.trim().length > 0) {
      issues.push({
        id: `dates:alive-with-death:${p.id}`,
        category: 'dates',
        severity: 'warning',
        title: 'تعارض وضعیت حیات و تاریخ فوت',
        description: `وضعیت «${p.fullName}» در قید حیات است اما تاریخ فوت (${toPersianDigits(p.deathDate.trim())}) وارد شده است.`,
        personIds: [p.id],
      });
    }

    if (p.isAlive && birth) {
      const age = computeApproxAge(birth, referenceYear);
      if (age > 120) {
        issues.push({
          id: `dates:age-over-120:${p.id}`,
          category: 'dates',
          severity: 'warning',
          title: 'سن بالای ۱۲۰ سال',
          description: `سن «${p.fullName}» حدود ${toPersianDigits(age)} سال محاسبه می‌شود و وضعیت او «در قید حیات» است.`,
          personIds: [p.id],
        });
      }
    }

    // Parent-child date checks
    if (birth) {
      for (const pid of new Set(p.parentIds)) {
        if (pid === p.id) continue;
        const parent = peopleMap.get(pid);
        if (!parent) continue;
        const parentBirth = birthMap.get(parent.id);
        if (!parentBirth) continue;

        const ageDiff = diffYears(birth, parentBirth);
        if (ageDiff <= 0) {
          issues.push({
            id: `dates:child-before-parent:${p.id}:${parent.id}`,
            category: 'dates',
            severity: 'error',
            title: 'تاریخ تولد فرزند قبل از والد',
            description: `تاریخ تولد «${p.fullName}» (${toPersianDigits(birth.year)}) قبل یا هم‌زمان با والدش «${parent.fullName}» (${toPersianDigits(parentBirth.year)}) ثبت شده است.`,
            personIds: [p.id, parent.id],
          });
        } else if (ageDiff < 12) {
          issues.push({
            id: `dates:young-parent:${p.id}:${parent.id}`,
            category: 'dates',
            severity: 'warning',
            title: 'سن والد کمتر از ۱۲ سال',
            description: `سن والد «${parent.fullName}» هنگام تولد فرزندش «${p.fullName}» کمتر از ۱۲ سال (${toPersianDigits(ageDiff)} سال) است.`,
            personIds: [p.id, parent.id],
          });
        }
      }
    }

    // Structure: self-reference
    if (p.parentIds.includes(p.id) || p.spouseIds.includes(p.id)) {
      issues.push({
        id: `structure:self-ref:${p.id}`,
        category: 'structure',
        severity: 'error',
        title: 'ارجاع عضو به خودش',
        description: `«${p.fullName}» به‌عنوان والد یا همسر خودش ثبت شده است.`,
        personIds: [p.id],
      });
    }

    // Structure: more than 2 parents
    const uniqueParents = Array.from(new Set(p.parentIds));
    if (uniqueParents.length > 2) {
      issues.push({
        id: `structure:too-many-parents:${p.id}`,
        category: 'structure',
        severity: 'error',
        title: 'بیش از دو والد ثبت شده است',
        description: `برای «${p.fullName}» تعداد ${toPersianDigits(uniqueParents.length)} والد ثبت شده که باید حداکثر ۲ نفر باشد.`,
        personIds: [p.id],
      });
    }

    // Structure: asymmetric spouse link
    for (const sid of new Set(p.spouseIds)) {
      if (sid === p.id) continue;
      const spouse = peopleMap.get(sid);
      if (!spouse) continue;
      if (!spouse.spouseIds.includes(p.id)) {
        issues.push({
          id: `structure:asymmetric-spouse:${p.id}:${spouse.id}`,
          category: 'structure',
          severity: 'warning',
          title: 'رابطه همسری یک‌طرفه',
          description: `«${p.fullName}» نام «${spouse.fullName}» را به‌عنوان همسر دارد، اما در مشخصات «${spouse.fullName}» این رابطه ثبت نشده است.`,
          personIds: [p.id, spouse.id],
        });
      }
    }
  }

  // 4. Orphan / disconnected members (only when tree has > 1 person)
  if (people.length > 1) {
    for (const p of people) {
      const hasValidParent = p.parentIds.some((pid) => pid !== p.id && peopleMap.has(pid));
      const hasValidSpouse =
        p.spouseIds.some((sid) => sid !== p.id && peopleMap.has(sid)) ||
        (incomingSpouseMap.get(p.id)?.size ?? 0) > 0;
      const hasChildren = (childrenCountMap.get(p.id) ?? 0) > 0;

      if (!hasValidParent && !hasValidSpouse && !hasChildren) {
        issues.push({
          id: `orphan:${p.id}`,
          category: 'orphan',
          severity: 'info',
          title: 'عضو بدون اتصال به شجره‌نامه',
          description: `«${p.fullName}» هیچ والد، همسر یا فرزندی ندارد و به شاخه‌های شجره‌نامه متصل نیست.`,
          personIds: [p.id],
        });
      }
    }
  }

  // Sort issues: error -> warning -> info
  const severityOrder: Record<IssueSeverity, number> = { error: 0, warning: 1, info: 2 };
  issues.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  const byCategory: Record<IssueCategory, number> = {
    duplicate: 0,
    dates: 0,
    structure: 0,
    orphan: 0,
  };
  let errors = 0;
  let warnings = 0;
  let infos = 0;

  for (const issue of issues) {
    byCategory[issue.category] += 1;
    if (issue.severity === 'error') errors += 1;
    else if (issue.severity === 'warning') warnings += 1;
    else infos += 1;
  }

  const rawScore = 100 - errors * 12 - warnings * 5 - infos * 2;
  const healthScore = Math.max(0, Math.min(100, rawScore));

  return {
    issues,
    healthScore,
    counts: {
      total: issues.length,
      errors,
      warnings,
      infos,
      byCategory,
    },
  };
}
