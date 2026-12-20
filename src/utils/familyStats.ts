import { Person } from '../types/family';
import { persianCompare } from './persian';
import { normalizePersianText } from './smartSearch';
import {
  ReferenceYear,
  computeApproxAge,
  diffYears,
  getDefaultReferenceYear,
  parseYearInfo,
} from './consistencyChecker';

export interface GenerationBucket {
  generation: number;
  count: number;
}

export interface NameFrequency {
  name: string;
  count: number;
}

export interface CityFrequency {
  city: string;
  count: number;
}

export interface OldestLivingHighlight {
  person: Person;
  birthYear: number;
  approxAge: number;
}

export interface LargestFamilyHighlight {
  parent: Person;
  childCount: number;
}

export interface AverageLifespanHighlight {
  years: number;
  sampleSize: number;
}

export interface FamilyStats {
  total: number;
  livingCount: number;
  deceasedCount: number;
  maleCount: number;
  femaleCount: number;
  couplesCount: number;
  generationCount: number;
  averageChildrenPerParent: number;
  generationBreakdown: GenerationBucket[];
  topMaleNames: NameFrequency[];
  topFemaleNames: NameFrequency[];
  topBirthPlaces: CityFrequency[];
  topResidences: CityFrequency[];
  oldestLiving: OldestLivingHighlight | null;
  largestFamily: LargestFamilyHighlight | null;
  averageLifespan: AverageLifespanHighlight | null;
}

function extractFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return '';
  const firstWord = trimmed.split(/\s+/)[0] ?? '';
  return firstWord.trim();
}

function tallyTopStrings(
  values: string[],
  limit = 5
): { label: string; count: number }[] {
  const groups = new Map<string, { display: string; count: number }>();

  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = normalizePersianText(trimmed);
    if (!key) continue;
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      groups.set(key, { display: trimmed, count: 1 });
    }
  }

  return Array.from(groups.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return persianCompare(a.display, b.display);
    })
    .slice(0, limit)
    .map((entry) => ({ label: entry.display, count: entry.count }));
}

/**
 * Computes cycle-safe topological generation depth (1-based) from tree roots.
 */
function computeGenerations(people: Person[]): Map<string, number> {
  const peopleMap = new Map<string, Person>();
  for (const p of people) peopleMap.set(p.id, p);

  const memo = new Map<string, number>();

  const getDepth = (id: string, visiting: Set<string>): number => {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 1; // Break cycle safely

    const person = peopleMap.get(id);
    if (!person) return 1;

    visiting.add(id);
    let maxParentDepth = 0;
    for (const pid of person.parentIds) {
      if (pid === id || !peopleMap.has(pid)) continue;
      if (visiting.has(pid)) continue;
      const d = getDepth(pid, visiting);
      if (d > maxParentDepth) maxParentDepth = d;
    }
    visiting.delete(id);

    const depth = maxParentDepth + 1;
    memo.set(id, depth);
    return depth;
  };

  for (const p of people) {
    getDepth(p.id, new Set());
  }

  return memo;
}

/**
 * Computes comprehensive family tree analytics and highlights.
 */
export function computeFamilyStats(
  people: Person[],
  referenceYear: ReferenceYear = getDefaultReferenceYear()
): FamilyStats {
  if (people.length === 0) {
    return {
      total: 0,
      livingCount: 0,
      deceasedCount: 0,
      maleCount: 0,
      femaleCount: 0,
      couplesCount: 0,
      generationCount: 0,
      averageChildrenPerParent: 0,
      generationBreakdown: [],
      topMaleNames: [],
      topFemaleNames: [],
      topBirthPlaces: [],
      topResidences: [],
      oldestLiving: null,
      largestFamily: null,
      averageLifespan: null,
    };
  }

  const peopleMap = new Map<string, Person>();
  for (const p of people) peopleMap.set(p.id, p);

  let livingCount = 0;
  let deceasedCount = 0;
  let maleCount = 0;
  let femaleCount = 0;

  const maleFirstNames: string[] = [];
  const femaleFirstNames: string[] = [];
  const birthPlaces: string[] = [];
  const residences: string[] = [];

  const couplePairs = new Set<string>();
  const childrenCountMap = new Map<string, number>();

  let oldestLiving: OldestLivingHighlight | null = null;
  let lifespanSum = 0;
  let lifespanCount = 0;

  for (const p of people) {
    if (p.isAlive) livingCount += 1;
    else deceasedCount += 1;

    if (p.gender === 'male') {
      maleCount += 1;
      const firstName = extractFirstName(p.fullName);
      if (firstName) maleFirstNames.push(firstName);
    } else {
      femaleCount += 1;
      const firstName = extractFirstName(p.fullName);
      if (firstName) femaleFirstNames.push(firstName);
    }

    if (p.birthPlace?.trim()) birthPlaces.push(p.birthPlace.trim());
    if (p.residence?.trim()) residences.push(p.residence.trim());

    for (const sid of p.spouseIds) {
      if (sid === p.id || !peopleMap.has(sid)) continue;
      const pairKey = p.id < sid ? `${p.id}::${sid}` : `${sid}::${p.id}`;
      couplePairs.add(pairKey);
    }

    for (const pid of new Set(p.parentIds)) {
      if (pid === p.id || !peopleMap.has(pid)) continue;
      childrenCountMap.set(pid, (childrenCountMap.get(pid) ?? 0) + 1);
    }

    const birth = parseYearInfo(p.birthDate);
    const death = parseYearInfo(p.deathDate);

    if (p.isAlive && birth) {
      const approxAge = computeApproxAge(birth, referenceYear);
      if (approxAge >= 0) {
        if (!oldestLiving || approxAge > oldestLiving.approxAge) {
          oldestLiving = {
            person: p,
            birthYear: birth.year,
            approxAge,
          };
        }
      }
    }

    if (birth && death) {
      const span = diffYears(death, birth);
      if (span > 0 && span <= 125) {
        lifespanSum += span;
        lifespanCount += 1;
      }
    }
  }

  // Generations
  const genMap = computeGenerations(people);
  const genCounts = new Map<number, number>();
  let maxGen = 0;
  for (const gen of genMap.values()) {
    genCounts.set(gen, (genCounts.get(gen) ?? 0) + 1);
    if (gen > maxGen) maxGen = gen;
  }

  const generationBreakdown: GenerationBucket[] = [];
  for (let g = 1; g <= maxGen; g += 1) {
    generationBreakdown.push({
      generation: g,
      count: genCounts.get(g) ?? 0,
    });
  }

  // Average children per parent & largest family
  let totalChildren = 0;
  let parentCount = 0;
  let largestFamily: LargestFamilyHighlight | null = null;

  for (const [parentId, count] of childrenCountMap.entries()) {
    if (count <= 0) continue;
    totalChildren += count;
    parentCount += 1;
    const parent = peopleMap.get(parentId);
    if (parent && (!largestFamily || count > largestFamily.childCount)) {
      largestFamily = { parent, childCount: count };
    }
  }

  const averageChildrenPerParent =
    parentCount > 0 ? Math.round((totalChildren / parentCount) * 10) / 10 : 0;

  const topMaleNames = tallyTopStrings(maleFirstNames, 5).map((x) => ({
    name: x.label,
    count: x.count,
  }));
  const topFemaleNames = tallyTopStrings(femaleFirstNames, 5).map((x) => ({
    name: x.label,
    count: x.count,
  }));
  const topBirthPlaces = tallyTopStrings(birthPlaces, 5).map((x) => ({
    city: x.label,
    count: x.count,
  }));
  const topResidences = tallyTopStrings(residences, 5).map((x) => ({
    city: x.label,
    count: x.count,
  }));

  const averageLifespan: AverageLifespanHighlight | null =
    lifespanCount > 0
      ? {
          years: Math.round((lifespanSum / lifespanCount) * 10) / 10,
          sampleSize: lifespanCount,
        }
      : null;

  return {
    total: people.length,
    livingCount,
    deceasedCount,
    maleCount,
    femaleCount,
    couplesCount: couplePairs.size,
    generationCount: maxGen,
    averageChildrenPerParent,
    generationBreakdown,
    topMaleNames,
    topFemaleNames,
    topBirthPlaces,
    topResidences,
    oldestLiving,
    largestFamily,
    averageLifespan,
  };
}
