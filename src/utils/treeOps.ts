import { Gender, Person } from '../types/family';
import { sanitizeMarriages } from './marriages';

export function createPersonId(): string {
  return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

export function createBlankPerson(partial: Partial<Person> & { fullName: string; gender: Gender }): Person {
  return {
    id: partial.id ?? createPersonId(),
    fullName: partial.fullName.trim(),
    nickname: partial.nickname?.trim() || undefined,
    gender: partial.gender,
    birthDate: partial.birthDate?.trim() || undefined,
    birthPlace: partial.birthPlace?.trim() || undefined,
    residence: partial.residence?.trim() || undefined,
    clan: partial.clan?.trim() || undefined,
    subBranch: partial.subBranch?.trim() || undefined,
    lastName: partial.lastName?.trim() || undefined,
    isAlive: partial.isAlive ?? true,
    deathDate: partial.isAlive === false ? partial.deathDate?.trim() || undefined : undefined,
    deathPlace: partial.isAlive === false ? partial.deathPlace?.trim() || undefined : undefined,
    occupation: partial.occupation?.trim() || undefined,
    photo: partial.photo,
    biography: partial.biography?.trim() || undefined,
    voiceMemories:
      partial.voiceMemories && partial.voiceMemories.length > 0
        ? partial.voiceMemories
        : undefined,
    parentIds: partial.parentIds ? [...new Set(partial.parentIds)] : [],
    spouseIds: partial.spouseIds ? [...new Set(partial.spouseIds)] : [],
    marriages: sanitizeMarriages(partial.marriages, partial.spouseIds ?? []),
  };
}

export function updatePerson(people: Person[], updated: Person): Person[] {
  return people.map((p) => (p.id === updated.id ? { ...updated } : p));
}

export function addChild(
  people: Person[],
  parentId: string,
  childData: Partial<Person> & { fullName: string; gender: Gender },
  includeSpouseAsSecondParent = true
): { people: Person[]; newPerson: Person } {
  const parent = people.find((p) => p.id === parentId);
  if (!parent) {
    const newPerson = createBlankPerson(childData);
    return { people: [...people, newPerson], newPerson };
  }

  const parentIds = [parent.id];
  if (includeSpouseAsSecondParent && parent.spouseIds.length === 1) {
    const spouseExists = people.some((p) => p.id === parent.spouseIds[0]);
    if (spouseExists) {
      parentIds.push(parent.spouseIds[0]);
    }
  }

  const newPerson = createBlankPerson({
    ...childData,
    parentIds,
  });

  return {
    people: [...people, newPerson],
    newPerson,
  };
}

export function addSpouse(
  people: Person[],
  personId: string,
  spouseData: Partial<Person> & { fullName: string; gender?: Gender }
): { people: Person[]; newPerson: Person } {
  const target = people.find((p) => p.id === personId);
  const inferredGender: Gender =
    spouseData.gender ?? (target?.gender === 'male' ? 'female' : 'male');

  const newPerson = createBlankPerson({
    ...spouseData,
    gender: inferredGender,
    spouseIds: target ? [target.id] : [],
  });

  const nextPeople = people.map((p) => {
    if (p.id === personId) {
      return {
        ...p,
        spouseIds: [...new Set([...p.spouseIds, newPerson.id])],
      };
    }
    return p;
  });

  return {
    people: [...nextPeople, newPerson],
    newPerson,
  };
}

export function addParent(
  people: Person[],
  childId: string,
  parentData: Partial<Person> & { fullName: string; gender: Gender }
): { people: Person[]; newPerson: Person } {
  const child = people.find((p) => p.id === childId);
  if (!child) {
    const newPerson = createBlankPerson(parentData);
    return { people: [...people, newPerson], newPerson };
  }

  const existingParentId = child.parentIds.length === 1 ? child.parentIds[0] : undefined;
  const newPerson = createBlankPerson({
    ...parentData,
    spouseIds: existingParentId ? [existingParentId] : [],
  });

  const nextPeople = people.map((p) => {
    if (p.id === childId) {
      return {
        ...p,
        parentIds: [...new Set([...p.parentIds, newPerson.id])].slice(0, 2),
      };
    }
    if (existingParentId && p.id === existingParentId) {
      return {
        ...p,
        spouseIds: [...new Set([...p.spouseIds, newPerson.id])],
      };
    }
    return p;
  });

  return {
    people: [...nextPeople, newPerson],
    newPerson,
  };
}

export function deletePerson(people: Person[], personId: string): Person[] {
  return people
    .filter((p) => p.id !== personId)
    .map((p) => {
      const nextSpouseIds = p.spouseIds.filter((id) => id !== personId);
      return {
        ...p,
        parentIds: p.parentIds.filter((id) => id !== personId),
        spouseIds: nextSpouseIds,
        marriages: sanitizeMarriages(p.marriages, nextSpouseIds),
      };
    });
}

export function getChildrenOf(people: Person[], personId: string): Person[] {
  return people.filter((p) => p.parentIds.includes(personId));
}

export function getParentsOf(people: Person[], person: Person): Person[] {
  const map = new Map(people.map((p) => [p.id, p]));
  return person.parentIds.map((id) => map.get(id)).filter((p): p is Person => Boolean(p));
}

export function getSpousesOf(people: Person[], person: Person): Person[] {
  const map = new Map(people.map((p) => [p.id, p]));
  return person.spouseIds.map((id) => map.get(id)).filter((p): p is Person => Boolean(p));
}

export function getAncestors(people: Person[], personId: string): Set<string> {
  const map = new Map(people.map((p) => [p.id, p]));
  const result = new Set<string>();
  const stack = [personId];
  const visited = new Set<string>([personId]);

  while (stack.length > 0) {
    const currId = stack.pop()!;
    const curr = map.get(currId);
    if (!curr) continue;
    for (const pid of curr.parentIds) {
      if (!visited.has(pid) && map.has(pid)) {
        visited.add(pid);
        result.add(pid);
        stack.push(pid);
      }
    }
  }
  return result;
}

export function getDescendants(people: Person[], personId: string): Set<string> {
  const childrenMap = new Map<string, string[]>();
  for (const p of people) {
    for (const pid of p.parentIds) {
      const arr = childrenMap.get(pid) ?? [];
      arr.push(p.id);
      childrenMap.set(pid, arr);
    }
  }

  const result = new Set<string>();
  const stack = [personId];
  const visited = new Set<string>([personId]);

  while (stack.length > 0) {
    const currId = stack.pop()!;
    const kids = childrenMap.get(currId) ?? [];
    for (const cid of kids) {
      if (!visited.has(cid)) {
        visited.add(cid);
        result.add(cid);
        stack.push(cid);
      }
    }
  }
  return result;
}

export function getLineage(people: Person[], personId: string): Set<string> {
  const ancestors = getAncestors(people, personId);
  const descendants = getDescendants(people, personId);
  return new Set([personId, ...ancestors, ...descendants]);
}

export interface FamilyStats {
  totalMembers: number;
  livingCount: number;
  deceasedCount: number;
  generationsCount: number;
  couplesCount: number;
}

export function computeGenerations(people: Person[]): Map<string, number> {
  const gen = new Map<string, number>();
  const idSet = new Set(people.map((p) => p.id));

  for (const p of people) {
    gen.set(p.id, 0);
  }

  const maxIterations = Math.max(1, people.length * 2);
  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;

    // Children must be at least 1 generation below their parents
    for (const p of people) {
      let minChildGen = gen.get(p.id) ?? 0;
      for (const pid of p.parentIds) {
        if (idSet.has(pid)) {
          const pGen = gen.get(pid) ?? 0;
          if (pGen + 1 > minChildGen) {
            minChildGen = pGen + 1;
          }
        }
      }
      if (minChildGen > (gen.get(p.id) ?? 0)) {
        gen.set(p.id, minChildGen);
        changed = true;
      }
    }

    // Align spouses to the same generation (take max so married-in spouses drop to their partner's row)
    for (const p of people) {
      const myGen = gen.get(p.id) ?? 0;
      for (const sid of p.spouseIds) {
        if (idSet.has(sid)) {
          const sGen = gen.get(sid) ?? 0;
          const target = Math.max(myGen, sGen);
          if (target > myGen) {
            gen.set(p.id, target);
            changed = true;
          }
          if (target > sGen) {
            gen.set(sid, target);
            changed = true;
          }
        }
      }
    }

    if (!changed) break;
  }

  // Normalize minimum generation to 0
  let minGen = Infinity;
  for (const v of gen.values()) {
    if (v < minGen) minGen = v;
  }
  if (minGen !== Infinity && minGen > 0) {
    for (const [k, v] of gen.entries()) {
      gen.set(k, v - minGen);
    }
  }

  return gen;
}

export function getFamilyStats(people: Person[]): FamilyStats {
  const livingCount = people.filter((p) => p.isAlive).length;
  const gens = computeGenerations(people);
  const uniqueGens = new Set(gens.values());
  const coupleKeys = new Set<string>();
  for (const p of people) {
    for (const sid of p.spouseIds) {
      if (people.some((other) => other.id === sid)) {
        const key = [p.id, sid].sort().join(':');
        coupleKeys.add(key);
      }
    }
  }
  return {
    totalMembers: people.length,
    livingCount,
    deceasedCount: people.length - livingCount,
    generationsCount: people.length === 0 ? 0 : uniqueGens.size,
    couplesCount: coupleKeys.size,
  };
}

export function getEligibleParents(
  people: Person[],
  personId?: string | null
): { fathers: Person[]; mothers: Person[] } {
  const excluded = new Set<string>();
  if (personId) {
    excluded.add(personId);
    for (const descId of getDescendants(people, personId)) {
      excluded.add(descId);
    }
  }
  const eligible = people.filter((p) => !excluded.has(p.id));
  return {
    fathers: eligible.filter((p) => p.gender === 'male'),
    mothers: eligible.filter((p) => p.gender === 'female'),
  };
}

export function createPersonWithRelations(
  people: Person[],
  data: Partial<Person> & { fullName: string; gender: Gender },
  fatherId?: string | null,
  motherId?: string | null,
  spouseIds: string[] = []
): { people: Person[]; newPerson: Person } {
  const idSet = new Set(people.map((p) => p.id));
  const validParents = [fatherId, motherId].filter(
    (id): id is string => Boolean(id && idSet.has(id))
  );
  const validSpouses = [...new Set(spouseIds)].filter((id) => idSet.has(id));

  const newPerson = createBlankPerson({
    ...data,
    parentIds: validParents,
    spouseIds: validSpouses,
  });

  const nextPeople = people.map((p) => {
    if (validSpouses.includes(p.id)) {
      return {
        ...p,
        spouseIds: [...new Set([...p.spouseIds, newPerson.id])],
      };
    }
    return p;
  });

  return {
    people: [...nextPeople, newPerson],
    newPerson,
  };
}

export function updatePersonWithRelations(
  people: Person[],
  personId: string,
  updates: Partial<Person>,
  fatherId?: string | null,
  motherId?: string | null,
  spouseIds: string[] = []
): Person[] {
  const existing = people.find((p) => p.id === personId);
  if (!existing) return people;

  const { fathers, mothers } = getEligibleParents(people, personId);
  const eligibleParentIds = new Set([
    ...fathers.map((p) => p.id),
    ...mothers.map((p) => p.id),
  ]);

  const nextParentIds = [...new Set([fatherId, motherId].filter(
    (id): id is string => Boolean(id && eligibleParentIds.has(id))
  ))];

  const idSet = new Set(people.map((p) => p.id));
  const nextSpouseIds = [...new Set(spouseIds)].filter(
    (id) => id !== personId && idSet.has(id)
  );
  const nextSpouseSet = new Set(nextSpouseIds);

  return people.map((p) => {
    if (p.id === personId) {
      return {
        ...p,
        ...updates,
        id: personId,
        parentIds: nextParentIds,
        spouseIds: nextSpouseIds,
      };
    }
    // Keep spouseIds symmetric across all other members
    const currentlyLinked = p.spouseIds.includes(personId);
    const shouldBeLinked = nextSpouseSet.has(p.id);
    if (shouldBeLinked && !currentlyLinked) {
      return { ...p, spouseIds: [...p.spouseIds, personId] };
    }
    if (!shouldBeLinked && currentlyLinked) {
      const nextS = p.spouseIds.filter((sid) => sid !== personId);
      return { ...p, spouseIds: nextS, marriages: sanitizeMarriages(p.marriages, nextS) };
    }
    return p;
  });
}

export function formatParentNames(people: Person[], person: Person): string | null {
  const parents = getParentsOf(people, person);
  if (parents.length === 0) return null;
  // Put father first if both exist
  const sorted = [...parents].sort((a, b) => (a.gender === 'male' ? -1 : b.gender === 'male' ? 1 : 0));
  return sorted.map((p) => p.fullName).join(' و ');
}

/** People eligible to be selected as children of personId (excludes self, ancestors and excludeIds). */
export function getEligibleChildren(people: Person[], personId?: string, excludeIds: string[] = []): Person[] {
  const blocked = new Set<string>(excludeIds);
  if (personId) {
    blocked.add(personId);
    for (const a of getAncestors(people, personId)) blocked.add(a);
  }
  return people.filter((p) => !blocked.has(p.id));
}

/** Make exactly selectedChildIds the children of parentId (same-gender parent replaced, other parent kept). */
export function syncChildrenLinks(
  people: Person[],
  parentId: string,
  parentGender: Gender,
  selectedChildIds: string[]
): Person[] {
  const map = new Map(people.map((p) => [p.id, p]));
  const ancestors = getAncestors(people, parentId);
  const selected = new Set(
    selectedChildIds.filter((id) => id !== parentId && map.has(id) && !ancestors.has(id))
  );
  return people.map((p) => {
    if (selected.has(p.id)) {
      if (p.parentIds.includes(parentId)) return p;
      const kept = p.parentIds.filter((pid) => map.get(pid)?.gender !== parentGender);
      return { ...p, parentIds: [...kept, parentId] };
    }
    if (p.parentIds.includes(parentId)) {
      return { ...p, parentIds: p.parentIds.filter((pid) => pid !== parentId) };
    }
    return p;
  });
}
