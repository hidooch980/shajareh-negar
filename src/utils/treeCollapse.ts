import { Person } from '../types/family';

export interface VisibleTreeResult {
  visiblePeople: Person[];
  hiddenIds: Set<string>;
  hiddenDescendantCountById: Map<string, number>;
  hasChildrenSet: Set<string>;
}

/**
 * Builds lookup maps for parent->children and bidirectional spouse relationships.
 */
function buildGraphMaps(people: Person[]) {
  const personMap = new Map<string, Person>();
  const childrenByParent = new Map<string, Set<string>>();
  const spousesById = new Map<string, Set<string>>();

  for (const p of people) {
    personMap.set(p.id, p);
  }

  for (const p of people) {
    for (const pid of p.parentIds) {
      if (!personMap.has(pid) || pid === p.id) continue;
      let set = childrenByParent.get(pid);
      if (!set) {
        set = new Set<string>();
        childrenByParent.set(pid, set);
      }
      set.add(p.id);
    }

    for (const sid of p.spouseIds) {
      if (!personMap.has(sid) || sid === p.id) continue;
      let setA = spousesById.get(p.id);
      if (!setA) {
        setA = new Set<string>();
        spousesById.set(p.id, setA);
      }
      setA.add(sid);

      let setB = spousesById.get(sid);
      if (!setB) {
        setB = new Set<string>();
        spousesById.set(sid, setB);
      }
      setB.add(p.id);
    }
  }

  return { personMap, childrenByParent, spousesById };
}

/**
 * Collects all strict descendants of rootId (cycle-safe, excludes rootId itself).
 */
function collectStrictDescendants(
  rootId: string,
  childrenByParent: Map<string, Set<string>>
): Set<string> {
  const descendants = new Set<string>();
  const queue: string[] = [];

  const directChildren = childrenByParent.get(rootId);
  if (directChildren) {
    for (const childId of directChildren) {
      if (childId !== rootId && !descendants.has(childId)) {
        descendants.add(childId);
        queue.push(childId);
      }
    }
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const children = childrenByParent.get(curr);
    if (!children) continue;
    for (const childId of children) {
      if (childId !== rootId && !descendants.has(childId)) {
        descendants.add(childId);
        queue.push(childId);
      }
    }
  }

  return descendants;
}

/**
 * Given a set of hidden descendant IDs, finds spouses of those descendants who have
 * no other visible connection (no visible parent, no visible child, no visible spouse)
 * outside the hidden subtree.
 */
function findHiddenOnlySpouses(
  hiddenDescendants: Set<string>,
  protectedIds: Set<string>,
  personMap: Map<string, Person>,
  childrenByParent: Map<string, Set<string>>,
  spousesById: Map<string, Set<string>>
): Set<string> {
  const hiddenSpouses = new Set<string>();
  const candidates = new Set<string>();

  for (const descId of hiddenDescendants) {
    const spouses = spousesById.get(descId);
    if (!spouses) continue;
    for (const sid of spouses) {
      if (!hiddenDescendants.has(sid) && !protectedIds.has(sid)) {
        candidates.add(sid);
      }
    }
  }

  for (const sid of candidates) {
    const spouse = personMap.get(sid);
    if (!spouse) continue;

    // Visible parent outside hidden descendants?
    const hasVisibleParent = spouse.parentIds.some(
      (pid) => personMap.has(pid) && !hiddenDescendants.has(pid)
    );
    if (hasVisibleParent) continue;

    // Visible child outside hidden descendants?
    const spouseChildren = childrenByParent.get(sid);
    let hasVisibleChild = false;
    if (spouseChildren) {
      for (const cid of spouseChildren) {
        if (!hiddenDescendants.has(cid)) {
          hasVisibleChild = true;
          break;
        }
      }
    }
    if (hasVisibleChild) continue;

    // Visible spouse outside hidden descendants?
    const spouseSpouses = spousesById.get(sid);
    let hasVisibleSpouse = false;
    if (spouseSpouses) {
      for (const otherSid of spouseSpouses) {
        if (!hiddenDescendants.has(otherSid)) {
          hasVisibleSpouse = true;
          break;
        }
      }
    }
    if (hasVisibleSpouse) continue;

    hiddenSpouses.add(sid);
  }

  return hiddenSpouses;
}

/**
 * Computes visible people when branches rooted at collapsedIds are collapsed.
 *
 * - For every id in collapsedIds, hides all of their strict descendants (cycle-safe)
 *   and spouses of those hidden descendants who have no other visible connection
 *   outside the collapsed subtree.
 * - Computes hiddenDescendantCountById for every collapsed node so the UI can show
 *   a "+۱۲ نفر" pill.
 * - Computes hasChildrenSet for every parent with >= 1 child in the full tree.
 */
export function computeVisiblePeople(
  people: Person[],
  collapsedIds: Set<string>
): VisibleTreeResult {
  const { personMap, childrenByParent, spousesById } = buildGraphMaps(people);

  const hasChildrenSet = new Set<string>();
  for (const [parentId, children] of childrenByParent.entries()) {
    if (children.size > 0) {
      hasChildrenSet.add(parentId);
    }
  }

  if (collapsedIds.size === 0 || people.length === 0) {
    return {
      visiblePeople: people,
      hiddenIds: new Set<string>(),
      hiddenDescendantCountById: new Map<string, number>(),
      hasChildrenSet,
    };
  }

  const validCollapsed = new Set<string>();
  for (const cid of collapsedIds) {
    if (personMap.has(cid)) {
      validCollapsed.add(cid);
    }
  }

  // Collect strict descendants per collapsed root and overall union
  const descendantsByRoot = new Map<string, Set<string>>();
  const allHiddenDescendants = new Set<string>();

  for (const cid of validCollapsed) {
    const desc = collectStrictDescendants(cid, childrenByParent);
    descendantsByRoot.set(cid, desc);
    for (const d of desc) {
      allHiddenDescendants.add(d);
    }
  }

  // Never hide a collapsed root itself unless it is already a strict descendant of another collapsed root
  const hiddenSpouses = findHiddenOnlySpouses(
    allHiddenDescendants,
    validCollapsed,
    personMap,
    childrenByParent,
    spousesById
  );

  const hiddenIds = new Set<string>(allHiddenDescendants);
  for (const sid of hiddenSpouses) {
    hiddenIds.add(sid);
  }

  // Compute exact hidden count tucked under each collapsed root
  const hiddenDescendantCountById = new Map<string, number>();
  for (const cid of validCollapsed) {
    const desc = descendantsByRoot.get(cid) ?? new Set<string>();
    const branchHidden = new Set<string>(desc);
    for (const d of desc) {
      const spouses = spousesById.get(d);
      if (!spouses) continue;
      for (const sid of spouses) {
        if (hiddenSpouses.has(sid)) {
          branchHidden.add(sid);
        }
      }
    }
    hiddenDescendantCountById.set(cid, branchHidden.size);
  }

  const visiblePeople = people.filter((p) => !hiddenIds.has(p.id));

  return {
    visiblePeople,
    hiddenIds,
    hiddenDescendantCountById,
    hasChildrenSet,
  };
}

/**
 * Returns a new collapsedIds set with any collapsed branch expanded if it currently
 * hides at least one of the targetIds (e.g., kinship path nodes or a jump-to person).
 */
export function expandCollapsedForTargets(
  people: Person[],
  collapsedIds: Set<string>,
  targetIds: Iterable<string>
): Set<string> {
  if (collapsedIds.size === 0) return collapsedIds;
  const targets = new Set(targetIds);
  if (targets.size === 0) return collapsedIds;

  const { personMap, childrenByParent, spousesById } = buildGraphMaps(people);
  const next = new Set<string>(collapsedIds);
  let changed = false;

  for (const cid of collapsedIds) {
    if (!personMap.has(cid)) continue;
    const desc = collectStrictDescendants(cid, childrenByParent);
    const branchSpouses = findHiddenOnlySpouses(
      desc,
      new Set([cid]),
      personMap,
      childrenByParent,
      spousesById
    );

    let hidesTarget = false;
    for (const t of targets) {
      if (desc.has(t) || branchSpouses.has(t)) {
        hidesTarget = true;
        break;
      }
    }

    if (hidesTarget) {
      next.delete(cid);
      changed = true;
    }
  }

  return changed ? next : collapsedIds;
}
