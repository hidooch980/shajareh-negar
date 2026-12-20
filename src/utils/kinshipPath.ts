import { Person } from '../types/family';
import { calculateKinship } from './kinship';

export interface KinshipTreePath {
  personAId: string;
  personBId: string;
  personAName: string;
  personBName: string;
  nodeIds: Set<string>;
  edgeKeys: Set<string>;
  orderedIds: string[];
  label: string;
}

/**
 * Canonical unordered edge key for two person IDs: "min(u,v)|max(u,v)".
 */
export function canonicalEdgeKey(u: string, v: string): string {
  return u < v ? `${u}|${v}` : `${v}|${u}`;
}

/**
 * Finds the shortest undirected path in the family graph (via parentIds & spouseIds)
 * between personAId and personBId, enriched with canonical edgeKeys and the Persian
 * relationship label from kinship.ts. Returns null if either person is missing or
 * no path connects them.
 */
export function findKinshipTreePath(
  people: Person[],
  personAId: string,
  personBId: string
): KinshipTreePath | null {
  const personMap = new Map(people.map((p) => [p.id, p]));
  const personA = personMap.get(personAId);
  const personB = personMap.get(personBId);
  if (!personA || !personB) return null;

  if (personAId === personBId) {
    const kinship = calculateKinship(people, personAId, personBId);
    return {
      personAId,
      personBId,
      personAName: personA.fullName,
      personBName: personB.fullName,
      nodeIds: new Set([personAId]),
      edgeKeys: new Set<string>(),
      orderedIds: [personAId],
      label: kinship.label,
    };
  }

  // Build undirected adjacency list (parentIds + bidirectional spouseIds)
  const adj = new Map<string, Set<string>>();
  const addUndirected = (a: string, b: string) => {
    if (a === b || !personMap.has(a) || !personMap.has(b)) return;
    let setA = adj.get(a);
    if (!setA) {
      setA = new Set<string>();
      adj.set(a, setA);
    }
    setA.add(b);

    let setB = adj.get(b);
    if (!setB) {
      setB = new Set<string>();
      adj.set(b, setB);
    }
    setB.add(a);
  };

  for (const p of people) {
    for (const pid of p.parentIds) {
      addUndirected(p.id, pid);
    }
    for (const sid of p.spouseIds) {
      addUndirected(p.id, sid);
    }
  }

  // BFS for shortest path from personAId to personBId
  const visited = new Set<string>([personAId]);
  const prev = new Map<string, string>();
  const queue: string[] = [personAId];
  let found = false;

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr === personBId) {
      found = true;
      break;
    }
    const neighbors = adj.get(curr);
    if (!neighbors) continue;
    for (const nb of neighbors) {
      if (visited.has(nb)) continue;
      visited.add(nb);
      prev.set(nb, curr);
      if (nb === personBId) {
        found = true;
        break;
      }
      queue.push(nb);
    }
    if (found) break;
  }

  if (!found) return null;

  const orderedIds: string[] = [];
  let cursor: string | undefined = personBId;
  while (cursor !== undefined) {
    orderedIds.push(cursor);
    cursor = prev.get(cursor);
  }
  orderedIds.reverse();

  const nodeIds = new Set<string>(orderedIds);
  const edgeKeys = new Set<string>();
  for (let i = 0; i < orderedIds.length - 1; i++) {
    edgeKeys.add(canonicalEdgeKey(orderedIds[i], orderedIds[i + 1]));
  }

  const kinship = calculateKinship(people, personAId, personBId);

  return {
    personAId,
    personBId,
    personAName: personA.fullName,
    personBName: personB.fullName,
    nodeIds,
    edgeKeys,
    orderedIds,
    label: kinship.connected ? kinship.label : `خویشاوند (${orderedIds.length - 1} مرحله)`,
  };
}
