import { MarriageRecord, MarriageStatus, Person } from '../types/family';
import { toPersianDigits } from './persian';

const VALID_STATUSES: ReadonlySet<string> = new Set(['married', 'widowed', 'divorced']);

export function isValidMarriageStatus(value: unknown): value is MarriageStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value);
}

/**
 * Returns the stored MarriageRecord for (person, spouseId), or synthesizes a
 * sensible default ('widowed' if the spouse is deceased, otherwise 'married').
 */
export function getMarriageRecord(
  person: Pick<Person, 'marriages' | 'isAlive'>,
  spouseId: string,
  spouse?: Pick<Person, 'isAlive' | 'deathDate'> | null
): MarriageRecord {
  const existing = person.marriages?.find((m) => m.spouseId === spouseId);
  if (existing) {
    const status: MarriageStatus =
      existing.status === 'divorced'
        ? 'divorced'
        : existing.status === 'widowed' || (spouse && !spouse.isAlive)
          ? 'widowed'
          : 'married';
    return {
      spouseId,
      status,
      marriageDate: existing.marriageDate?.trim() || undefined,
      endDate: existing.endDate?.trim() || (status === 'widowed' && spouse?.deathDate?.trim() ? spouse.deathDate.trim() : undefined),
    };
  }
  const defaultStatus: MarriageStatus = spouse && !spouse.isAlive ? 'widowed' : 'married';
  return {
    spouseId,
    status: defaultStatus,
    endDate: defaultStatus === 'widowed' && spouse?.deathDate?.trim() ? spouse.deathDate.trim() : undefined,
  };
}

/**
 * Computes the effective marriage status between two spouses for rendering & export.
 */
export function getEffectiveMarriageStatus(
  personA: Pick<Person, 'id' | 'isAlive' | 'marriages'>,
  personB?: Pick<Person, 'id' | 'isAlive' | 'marriages'> | null
): MarriageStatus {
  const recA = personB ? personA.marriages?.find((m) => m.spouseId === personB.id) : undefined;
  const recB = personB ? personB.marriages?.find((m) => m.spouseId === personA.id) : undefined;

  if (recA?.status === 'divorced' || recB?.status === 'divorced') return 'divorced';
  if (
    recA?.status === 'widowed' ||
    recB?.status === 'widowed' ||
    !personA.isAlive ||
    (personB && !personB.isAlive)
  ) {
    return 'widowed';
  }
  return 'married';
}

/**
 * Cleans and deduplicates a person's marriage records against their valid spouseIds.
 */
export function sanitizeMarriages(
  marriages: MarriageRecord[] | undefined,
  validSpouseIds: Iterable<string>
): MarriageRecord[] | undefined {
  if (!marriages || marriages.length === 0) return undefined;
  const allowed = new Set(validSpouseIds);
  const byId = new Map<string, MarriageRecord>();
  for (const m of marriages) {
    if (!m || typeof m.spouseId !== 'string' || !allowed.has(m.spouseId)) continue;
    const status: MarriageStatus = isValidMarriageStatus(m.status) ? m.status : 'married';
    const marriageDate = m.marriageDate?.trim() || undefined;
    const endDate = status === 'married' ? undefined : m.endDate?.trim() || undefined;
    byId.set(m.spouseId, {
      spouseId: m.spouseId,
      status,
      ...(marriageDate ? { marriageDate } : {}),
      ...(endDate ? { endDate } : {}),
    });
  }
  const list = [...byId.values()];
  return list.length > 0 ? list : undefined;
}

/**
 * Synchronizes marriage records bidirectionally between personId and all of their spouses.
 * Mirrors status, marriageDate, and endDate on both sides and removes records for unlinked spouses.
 */
export function syncMarriagesBidirectional(
  people: Person[],
  personId: string,
  marriages: MarriageRecord[]
): Person[] {
  const target = people.find((p) => p.id === personId);
  if (!target) return people;

  const targetSpouseSet = new Set(target.spouseIds);
  const cleanedTarget = sanitizeMarriages(marriages, targetSpouseSet);
  const recordBySpouseId = new Map((cleanedTarget ?? []).map((m) => [m.spouseId, m]));

  return people.map((p) => {
    if (p.id === personId) {
      return { ...p, marriages: cleanedTarget };
    }

    const isLinked = targetSpouseSet.has(p.id) && p.spouseIds.includes(personId);
    const existingOthers = (p.marriages ?? []).filter((m) => m.spouseId !== personId);

    if (!isLinked) {
      const next = sanitizeMarriages(existingOthers, p.spouseIds);
      return next === p.marriages ? p : { ...p, marriages: next };
    }

    const rec = recordBySpouseId.get(p.id);
    if (!rec) {
      const next = sanitizeMarriages(existingOthers, p.spouseIds);
      return { ...p, marriages: next };
    }

    const mirrored: MarriageRecord = {
      spouseId: personId,
      status: rec.status,
      ...(rec.marriageDate ? { marriageDate: rec.marriageDate } : {}),
      ...(rec.status !== 'married' && rec.endDate ? { endDate: rec.endDate } : {}),
    };
    return {
      ...p,
      marriages: sanitizeMarriages([...existingOthers, mirrored], p.spouseIds),
    };
  });
}

const ORDINALS = ['اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم'];

/** Persian ordinal label for a spouse index (0-based): همسر اول، همسر دوم، ... */
export function formatSpouseOrdinal(index: number): string {
  if (index >= 0 && index < ORDINALS.length) {
    return `همسر ${ORDINALS[index]}`;
  }
  return `همسر ${toPersianDigits(index + 1)}ام`;
}

/** Persian badge label for marriage status. */
export function formatMarriageStatusLabel(
  status: MarriageStatus,
  spouseIsAlive?: boolean
): string {
  if (status === 'divorced') return 'جداشده';
  if (status === 'widowed' || spouseIsAlive === false) {
    return spouseIsAlive === false ? 'فوت همسر (مرحوم)' : 'فوت همسر';
  }
  return 'همسر فعلی';
}

/** Compact inline summary of a spouse for BookPages / MembersDirectory. */
export function formatSpouseSummary(
  person: Pick<Person, 'id' | 'isAlive' | 'marriages'>,
  spouse: Pick<Person, 'id' | 'fullName' | 'isAlive' | 'marriages'>
): string {
  const status = getEffectiveMarriageStatus(person, spouse);
  if (status === 'divorced') return `${spouse.fullName} (جداشده)`;
  if (!spouse.isAlive) return `${spouse.fullName} (مرحوم)`;
  if (status === 'widowed') return `${spouse.fullName} (فوت همسر)`;
  return spouse.fullName;
}
