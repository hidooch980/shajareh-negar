import { MarriageStatus, Person } from '../types/family';
import {
  formatMarriageStatusLabel,
  formatSpouseOrdinal,
  getEffectiveMarriageStatus,
  getMarriageRecord,
} from './marriages';
import { extractYear, formatLifespan, persianCompare, toPersianDigits } from './persian';
import { buildPatronymicChain } from './smartSearch';

export interface ReportSpouseInfo {
  person: Person;
  ordinalIndex: number;
  ordinalLabel: string;
  status: MarriageStatus;
  statusBadge: string;
  marriageDate?: string;
  endDate?: string;
}

export interface HourglassNode {
  person: Person;
  relationTag: string;
  patronymicChain: string;
  lifespan: string;
  spouses: ReportSpouseInfo[];
}

export interface HourglassLevel {
  level: number;
  label: string;
  members: HourglassNode[];
}

export interface HourglassReport {
  focusPerson: Person;
  focusPatronymicChain: string;
  focusLifespan: string;
  focusSpouses: ReportSpouseInfo[];
  ancestorsByLevel: HourglassLevel[];
  descendantsByLevel: HourglassLevel[];
  totalAncestors: number;
  totalDescendants: number;
  maxAncestorDepthReached: number;
  maxDescendantDepthReached: number;
}

export interface LineageReportRow {
  person: Person;
  depth: number;
  generationNumber: number;
  ordinalPath: string;
  ordinalPathPersian: string;
  patronymicChain: string;
  spouses: ReportSpouseInfo[];
  childrenCount: number;
  birthYear: string;
  deathYear: string;
  lifespan: string;
  birthPlace?: string;
  residence?: string;
}

export interface LineageReport {
  rootPerson: Person | null;
  rows: LineageReportRow[];
  totalMembers: number;
  maxDepth: number;
}

export interface GeographyGroup {
  place: string;
  count: number;
  livingCount: number;
  deceasedCount: number;
  members: Person[];
}

export interface GeographyReport {
  totalPeople: number;
  byResidence: GeographyGroup[];
  byBirthPlace: GeographyGroup[];
  uniqueResidences: number;
  uniqueBirthPlaces: number;
  unknownResidenceCount: number;
  unknownBirthPlaceCount: number;
}

export interface RosterEntry {
  person: Person;
  patronymicChain: string;
  birthYear: string;
  deathYear: string;
  lifespan: string;
  birthPlace?: string;
  deathPlace?: string;
  residence?: string;
  occupation?: string;
}

export interface RosterReport {
  totalPeople: number;
  livingCount: number;
  deceasedCount: number;
  deceased: RosterEntry[];
  living: RosterEntry[];
}

const ANCESTOR_LEVEL_LABELS: Record<number, string> = {
  1: 'پدر و مادر',
  2: 'پدربزرگ‌ها و مادربزرگ‌ها',
  3: 'اجداد نسل سوم',
  4: 'اجداد نسل چهارم',
  5: 'اجداد نسل پنجم',
};

const DESCENDANT_LEVEL_LABELS: Record<number, string> = {
  1: 'فرزندان',
  2: 'نوه‌ها',
  3: 'نتیجه‌ها',
  4: 'نبیره‌ها',
  5: 'ندیده‌ها',
};

function getAncestorLevelLabel(level: number): string {
  return ANCESTOR_LEVEL_LABELS[level] ?? `اجداد نسل ${toPersianDigits(level)}`;
}

function getDescendantLevelLabel(level: number): string {
  return DESCENDANT_LEVEL_LABELS[level] ?? `نوادگان نسل ${toPersianDigits(level)}`;
}

function buildSpouseInfos(person: Person, byId: Map<string, Person>): ReportSpouseInfo[] {
  const seen = new Set<string>();
  const validSpouses: Person[] = [];

  for (const sid of person.spouseIds) {
    if (seen.has(sid) || sid === person.id) continue;
    const spouse = byId.get(sid);
    if (!spouse) continue;
    seen.add(sid);
    validSpouses.push(spouse);
  }

  // Also include reciprocal links if spouse points to person
  for (const candidate of byId.values()) {
    if (candidate.id === person.id || seen.has(candidate.id)) continue;
    if (candidate.spouseIds.includes(person.id)) {
      seen.add(candidate.id);
      validSpouses.push(candidate);
    }
  }

  const multiple = validSpouses.length > 1;

  return validSpouses.map((spouse, index) => {
    const rec = getMarriageRecord(person, spouse.id, spouse);
    const status = getEffectiveMarriageStatus(person, spouse);
    const statusBadge =
      status === 'divorced'
        ? 'جداشده'
        : status === 'widowed' || !spouse.isAlive
          ? 'مرحوم'
          : formatMarriageStatusLabel(status);

    return {
      person: spouse,
      ordinalIndex: index,
      ordinalLabel: multiple ? formatSpouseOrdinal(index) : 'همسر',
      status,
      statusBadge,
      marriageDate: rec.marriageDate,
      endDate: rec.endDate,
    };
  });
}

function buildChildrenMap(people: Person[]): Map<string, Person[]> {
  const childrenMap = new Map<string, Person[]>();
  for (const p of people) {
    for (const pid of p.parentIds) {
      const list = childrenMap.get(pid);
      if (list) {
        list.push(p);
      } else {
        childrenMap.set(pid, [p]);
      }
    }
  }
  for (const list of childrenMap.values()) {
    list.sort((a, b) => {
      const ya = extractYear(a.birthDate);
      const yb = extractYear(b.birthDate);
      if (ya && yb && ya !== yb) return ya.localeCompare(yb, 'fa');
      return persianCompare(a.fullName, b.fullName);
    });
  }
  return childrenMap;
}

/**
 * Builds an Hourglass Report (گزارش ساعت‌شنی) centered on focusPersonId,
 * expanding upward through ancestors and downward through descendants with cycle protection.
 */
export function buildHourglassReport(
  people: Person[],
  focusPersonId: string,
  maxAncestorDepth = 4,
  maxDescendantDepth = 4
): HourglassReport | null {
  const byId = new Map<string, Person>(people.map((p) => [p.id, p]));
  const focusPerson = byId.get(focusPersonId);
  if (!focusPerson) return null;

  const childrenMap = buildChildrenMap(people);
  const safeAncestorDepth = Math.max(0, Math.min(10, Math.floor(maxAncestorDepth)));
  const safeDescendantDepth = Math.max(0, Math.min(10, Math.floor(maxDescendantDepth)));

  // 1. Expand ancestors upward (BFS by level, cycle-safe)
  const ancestorsByLevel: HourglassLevel[] = [];
  const visitedAncestors = new Set<string>([focusPerson.id]);
  let currentAncestorFrontier: Person[] = [focusPerson];
  let totalAncestors = 0;

  for (let level = 1; level <= safeAncestorDepth; level += 1) {
    const nextFrontier: Person[] = [];
    const nodes: HourglassNode[] = [];

    for (const child of currentAncestorFrontier) {
      for (const pid of child.parentIds) {
        if (visitedAncestors.has(pid)) continue;
        const parent = byId.get(pid);
        if (!parent) continue;
        visitedAncestors.add(pid);
        nextFrontier.push(parent);
        nodes.push({
          person: parent,
          relationTag:
            level === 1
              ? parent.gender === 'female'
                ? 'مادر'
                : 'پدر'
              : level === 2
                ? parent.gender === 'female'
                  ? 'مادربزرگ'
                  : 'پدربزرگ'
                : parent.gender === 'female'
                  ? `جده نسل ${toPersianDigits(level)}`
                  : `جد نسل ${toPersianDigits(level)}`,
          patronymicChain: buildPatronymicChain(parent, people, 4),
          lifespan: formatLifespan(parent.birthDate, parent.deathDate, parent.isAlive),
          spouses: [],
        });
      }
    }

    if (nodes.length === 0) break;
    ancestorsByLevel.push({
      level,
      label: getAncestorLevelLabel(level),
      members: nodes,
    });
    totalAncestors += nodes.length;
    currentAncestorFrontier = nextFrontier;
  }

  // 2. Expand descendants downward (BFS by level, cycle-safe)
  const descendantsByLevel: HourglassLevel[] = [];
  const visitedDescendants = new Set<string>([focusPerson.id]);
  let currentDescendantFrontier: Person[] = [focusPerson];
  let totalDescendants = 0;

  for (let level = 1; level <= safeDescendantDepth; level += 1) {
    const nextFrontier: Person[] = [];
    const nodes: HourglassNode[] = [];

    for (const parent of currentDescendantFrontier) {
      const children = childrenMap.get(parent.id) ?? [];
      for (const child of children) {
        if (visitedDescendants.has(child.id)) continue;
        visitedDescendants.add(child.id);
        nextFrontier.push(child);
        nodes.push({
          person: child,
          relationTag:
            level === 1
              ? child.gender === 'female'
                ? 'دختر'
                : 'پسر'
              : level === 2
                ? 'نوه'
                : level === 3
                  ? 'نتیجه'
                  : level === 4
                    ? 'نبیره'
                    : `نواده نسل ${toPersianDigits(level)}`,
          patronymicChain: buildPatronymicChain(child, people, 4),
          lifespan: formatLifespan(child.birthDate, child.deathDate, child.isAlive),
          spouses: buildSpouseInfos(child, byId),
        });
      }
    }

    if (nodes.length === 0) break;
    descendantsByLevel.push({
      level,
      label: getDescendantLevelLabel(level),
      members: nodes,
    });
    totalDescendants += nodes.length;
    currentDescendantFrontier = nextFrontier;
  }

  return {
    focusPerson,
    focusPatronymicChain: buildPatronymicChain(focusPerson, people, 6),
    focusLifespan: formatLifespan(focusPerson.birthDate, focusPerson.deathDate, focusPerson.isAlive),
    focusSpouses: buildSpouseInfos(focusPerson, byId),
    ancestorsByLevel,
    descendantsByLevel,
    totalAncestors,
    totalDescendants,
    maxAncestorDepthReached: ancestorsByLevel.length,
    maxDescendantDepthReached: descendantsByLevel.length,
  };
}

/**
 * Builds a structured generation-by-generation Lineage Outline Report (نسب‌نامه خطی),
 * either for the entire tree from root ancestors or rooted at a chosen focusPersonId.
 */
export function buildLineageReport(people: Person[], focusPersonId?: string): LineageReport {
  if (people.length === 0) {
    return { rootPerson: null, rows: [], totalMembers: 0, maxDepth: 0 };
  }

  const byId = new Map<string, Person>(people.map((p) => [p.id, p]));
  const childrenMap = buildChildrenMap(people);
  const rows: LineageReportRow[] = [];
  const visited = new Set<string>();
  let maxDepth = 0;

  const visit = (person: Person, depth: number, ordinalPath: string) => {
    if (visited.has(person.id)) return;
    visited.add(person.id);
    if (depth > maxDepth) maxDepth = depth;

    const children = (childrenMap.get(person.id) ?? []).filter((c) => !visited.has(c.id));
    rows.push({
      person,
      depth,
      generationNumber: depth + 1,
      ordinalPath,
      ordinalPathPersian: toPersianDigits(ordinalPath),
      patronymicChain: buildPatronymicChain(person, people, 5),
      spouses: buildSpouseInfos(person, byId),
      childrenCount: (childrenMap.get(person.id) ?? []).length,
      birthYear: extractYear(person.birthDate),
      deathYear: extractYear(person.deathDate),
      lifespan: formatLifespan(person.birthDate, person.deathDate, person.isAlive),
      birthPlace: person.birthPlace?.trim() || undefined,
      residence: person.residence?.trim() || undefined,
    });

    children.forEach((child, idx) => {
      visit(child, depth + 1, `${ordinalPath}.${idx + 1}`);
    });
  };

  if (focusPersonId) {
    const root = byId.get(focusPersonId);
    if (!root) {
      return { rootPerson: null, rows: [], totalMembers: 0, maxDepth: 0 };
    }
    visit(root, 0, '1');
    return {
      rootPerson: root,
      rows,
      totalMembers: rows.length,
      maxDepth,
    };
  }

  // Whole project: find roots (people with no parents present in the project)
  // Avoid listing a spouse as a separate root if their spouse has parents in the project or is already visited as a primary root.
  const rawRoots = people
    .filter((p) => !p.parentIds.some((pid) => byId.has(pid)))
    .sort((a, b) => {
      const aHasChildren = (childrenMap.get(a.id)?.length ?? 0) > 0 ? 0 : 1;
      const bHasChildren = (childrenMap.get(b.id)?.length ?? 0) > 0 ? 0 : 1;
      if (aHasChildren !== bHasChildren) return aHasChildren - bHasChildren;
      if (a.gender !== b.gender) return a.gender === 'male' ? -1 : 1;
      return persianCompare(a.fullName, b.fullName);
    });

  // Skip roots whose spouse is an in-tree descendant (married-in spouses)
  const marriedInRootIds = new Set<string>();
  for (const r of rawRoots) {
    const hasDescendantSpouse = r.spouseIds.some((sid) => {
      const sp = byId.get(sid);
      return sp ? sp.parentIds.some((pid) => byId.has(pid)) : false;
    });
    if (hasDescendantSpouse) {
      marriedInRootIds.add(r.id);
    }
  }

  const primaryRoots = rawRoots.filter((r) => !marriedInRootIds.has(r.id));

  // If two roots are married to each other, keep the first one so their shared children aren't split
  const skippedPartnerRoots = new Set<string>();
  for (const r of primaryRoots) {
    if (skippedPartnerRoots.has(r.id)) continue;
    for (const sid of r.spouseIds) {
      if (primaryRoots.some((other) => other.id === sid && other.id !== r.id)) {
        skippedPartnerRoots.add(sid);
      }
    }
  }

  let rootIndex = 0;
  for (const root of primaryRoots) {
    if (visited.has(root.id) || skippedPartnerRoots.has(root.id)) continue;
    rootIndex += 1;
    visit(root, 0, String(rootIndex));
  }

  // Fallback for any disconnected cyclic component not yet visited
  for (const p of people) {
    if (visited.has(p.id) || marriedInRootIds.has(p.id) || skippedPartnerRoots.has(p.id)) continue;
    rootIndex += 1;
    visit(p, 0, String(rootIndex));
  }

  return {
    rootPerson: null,
    rows,
    totalMembers: rows.length,
    maxDepth,
  };
}

function groupByPlace(
  people: Person[],
  extractor: (person: Person) => string | undefined
): { groups: GeographyGroup[]; unknownCount: number } {
  const map = new Map<string, { display: string; members: Person[] }>();
  let unknownCount = 0;

  for (const p of people) {
    const raw = extractor(p)?.trim();
    if (!raw) {
      unknownCount += 1;
      continue;
    }
    const key = raw.replace(/\s+/g, ' ').replace(/ي/g, 'ی').replace(/ك/g, 'ک');
    const bucket = map.get(key);
    if (bucket) {
      bucket.members.push(p);
    } else {
      map.set(key, { display: key, members: [p] });
    }
  }

  const groups: GeographyGroup[] = [...map.values()]
    .map(({ display, members }) => {
      const sorted = [...members].sort((a, b) => persianCompare(a.fullName, b.fullName));
      const livingCount = sorted.filter((m) => m.isAlive).length;
      return {
        place: display,
        count: sorted.length,
        livingCount,
        deceasedCount: sorted.length - livingCount,
        members: sorted,
      };
    })
    .sort((a, b) => b.count - a.count || persianCompare(a.place, b.place));

  return { groups, unknownCount };
}

/**
 * Builds a Geography Report (گزارش جغرافیایی و محل سکونت) grouping members
 * by current residence and by birthPlace, sorted by group size descending.
 */
export function buildGeographyReport(people: Person[]): GeographyReport {
  const residenceData = groupByPlace(people, (p) => p.residence);
  const birthPlaceData = groupByPlace(people, (p) => p.birthPlace);

  return {
    totalPeople: people.length,
    byResidence: residenceData.groups,
    byBirthPlace: birthPlaceData.groups,
    uniqueResidences: residenceData.groups.length,
    uniqueBirthPlaces: birthPlaceData.groups.length,
    unknownResidenceCount: residenceData.unknownCount,
    unknownBirthPlaceCount: birthPlaceData.unknownCount,
  };
}

/**
 * Builds a Memorial & Living Roster Report (دفتر یادبود درگذشتگان و فهرست اعضای در قید حیات).
 */
export function buildRosterReport(people: Person[]): RosterReport {
  const deceased: RosterEntry[] = [];
  const living: RosterEntry[] = [];

  for (const person of people) {
    const entry: RosterEntry = {
      person,
      patronymicChain: buildPatronymicChain(person, people, 5),
      birthYear: extractYear(person.birthDate),
      deathYear: extractYear(person.deathDate),
      lifespan: formatLifespan(person.birthDate, person.deathDate, person.isAlive),
      birthPlace: person.birthPlace?.trim() || undefined,
      deathPlace: person.deathPlace?.trim() || undefined,
      residence: person.residence?.trim() || undefined,
      occupation: person.occupation?.trim() || undefined,
    };

    if (person.isAlive) {
      living.push(entry);
    } else {
      deceased.push(entry);
    }
  }

  deceased.sort((a, b) => persianCompare(a.person.fullName, b.person.fullName));
  living.sort((a, b) => persianCompare(a.person.fullName, b.person.fullName));

  return {
    totalPeople: people.length,
    livingCount: living.length,
    deceasedCount: deceased.length,
    deceased,
    living,
  };
}
