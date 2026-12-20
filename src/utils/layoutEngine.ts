import {
  LayoutNode,
  ParentChildEdge,
  Person,
  SpouseLink,
  TreeLayout,
} from '../types/family';
import { computeGenerations } from './treeOps';
import { getEffectiveMarriageStatus } from './marriages';

export const CARD_WIDTH = 196;
export const CARD_HEIGHT = 104;
export const SPOUSE_GAP = 32;
export const UNIT_GAP = 48;
export const ROOT_GAP = 88;
export const LEVEL_GAP = 96;
export const CANVAS_PADDING = 72;

interface FamilyUnit {
  id: string;
  members: Person[];
  generation: number;
  width: number;
  subtreeWidth: number;
  x: number;
  parentUnitId: string | null;
  children: FamilyUnit[];
}

function roundCoord(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildOrthogonalPath(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  busY: number
): string {
  const sx = roundCoord(startX);
  const sy = roundCoord(startY);
  const ex = roundCoord(endX);
  const ey = roundCoord(endY);
  const by = roundCoord(busY);

  const dx = ex - sx;
  if (Math.abs(dx) < 1.5) {
    return `M ${sx} ${sy} L ${ex} ${ey}`;
  }

  const sign = dx > 0 ? 1 : -1;
  const r = roundCoord(
    Math.max(
      0,
      Math.min(
        12,
        Math.abs(dx) / 2,
        Math.abs(by - sy) / 2,
        Math.abs(ey - by) / 2
      )
    )
  );

  if (r < 1) {
    return `M ${sx} ${sy} L ${sx} ${by} L ${ex} ${by} L ${ex} ${ey}`;
  }

  return (
    `M ${sx} ${sy} ` +
    `L ${sx} ${roundCoord(by - r)} ` +
    `Q ${sx} ${by} ${roundCoord(sx + sign * r)} ${by} ` +
    `L ${roundCoord(ex - sign * r)} ${by} ` +
    `Q ${ex} ${by} ${ex} ${roundCoord(by + r)} ` +
    `L ${ex} ${ey}`
  );
}

function extractBirthSortKey(person: Person): number {
  if (!person.birthDate) return Number.MAX_SAFE_INTEGER;
  const ascii = person.birthDate.replace(/[۰-۹]/g, (d) =>
    String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  );
  const match = ascii.match(/\d{3,4}/);
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER;
}

export function computeTreeLayout(people: Person[]): TreeLayout {
  if (people.length === 0) {
    return {
      nodes: [],
      nodeMap: {},
      spouseLinks: [],
      edges: [],
      width: 600,
      height: 400,
      maxGeneration: 0,
    };
  }

  const genMap = computeGenerations(people);
  const byGen = new Map<number, Person[]>();
  let maxGen = 0;

  for (const p of people) {
    const g = genMap.get(p.id) ?? 0;
    if (g > maxGen) maxGen = g;
    const list = byGen.get(g) ?? [];
    list.push(p);
    byGen.set(g, list);
  }

  // 1. Build atomic family units per generation (grouping same-generation spouses)
  const units: FamilyUnit[] = [];
  const personToUnit = new Map<string, FamilyUnit>();

  for (let g = 0; g <= maxGen; g++) {
    const rowPeople = byGen.get(g) ?? [];
    const rowMap = new Map(rowPeople.map((p) => [p.id, p]));
    const placed = new Set<string>();

    // Prefer bloodline members (those with parents in the tree) as unit anchors
    const sortedRow = [...rowPeople].sort((a, b) => {
      const aHasParents = a.parentIds.length > 0 ? 0 : 1;
      const bHasParents = b.parentIds.length > 0 ? 0 : 1;
      if (aHasParents !== bHasParents) return aHasParents - bHasParents;
      const aBirth = extractBirthSortKey(a);
      const bBirth = extractBirthSortKey(b);
      if (aBirth !== bBirth) return aBirth - bBirth;
      return a.id.localeCompare(b.id);
    });

    for (const anchor of sortedRow) {
      if (placed.has(anchor.id)) continue;
      placed.add(anchor.id);

      const spousesInRow: Person[] = [];
      const spouseCandidates = new Set<string>(anchor.spouseIds);
      for (const other of rowPeople) {
        if (other.id !== anchor.id && other.spouseIds.includes(anchor.id)) {
          spouseCandidates.add(other.id);
        }
      }
      for (const sid of spouseCandidates) {
        if (!placed.has(sid) && rowMap.has(sid)) {
          const sp = rowMap.get(sid)!;
          spousesInRow.push(sp);
          placed.add(sp.id);
        }
      }

      // Place anchor cleanly among its spouses (for 2+ spouses, anchor sits between 1st and 2nd spouse)
      let members: Person[];
      if (spousesInRow.length >= 2) {
        members = [spousesInRow[0], anchor, ...spousesInRow.slice(1)];
      } else {
        members = [anchor, ...spousesInRow];
      }

      const width =
        members.length * CARD_WIDTH + Math.max(0, members.length - 1) * SPOUSE_GAP;

      const unit: FamilyUnit = {
        id: `unit_${members[0].id}`,
        members,
        generation: g,
        width,
        subtreeWidth: width,
        x: 0,
        parentUnitId: null,
        children: [],
      };

      units.push(unit);
      for (const m of members) {
        personToUnit.set(m.id, unit);
      }
    }
  }

  // 2. Build layout forest (attach each unit to its best primary parent unit in an upper generation)
  const roots: FamilyUnit[] = [];

  for (const unit of units) {
    const candidateCounts = new Map<FamilyUnit, number>();

    for (const m of unit.members) {
      for (const pid of m.parentIds) {
        const pUnit = personToUnit.get(pid);
        if (pUnit && pUnit.id !== unit.id && pUnit.generation < unit.generation) {
          candidateCounts.set(pUnit, (candidateCounts.get(pUnit) ?? 0) + 1);
        }
      }
    }

    if (candidateCounts.size === 0) {
      roots.push(unit);
    } else {
      let bestParent: FamilyUnit | null = null;
      let bestScore = -1;
      for (const [pUnit, count] of candidateCounts.entries()) {
        // Prefer unit containing both parents, and closest generation
        const genDiff = unit.generation - pUnit.generation;
        const score = count * 100 - genDiff;
        if (score > bestScore) {
          bestScore = score;
          bestParent = pUnit;
        }
      }
      if (bestParent) {
        unit.parentUnitId = bestParent.id;
        bestParent.children.push(unit);
      } else {
        roots.push(unit);
      }
    }
  }

  // Sort siblings: when parent unit has multiple spouses, group children under their specific couple first!
  const getParentAnchorSlot = (parentUnit: FamilyUnit, childUnit: FamilyUnit): number => {
    if (parentUnit.members.length <= 2) return 0;
    const indexById = new Map(parentUnit.members.map((m, i) => [m.id, i]));
    const matchedIndices: number[] = [];
    for (const cm of childUnit.members) {
      for (const pid of cm.parentIds) {
        const idx = indexById.get(pid);
        if (idx !== undefined) matchedIndices.push(idx);
      }
    }
    if (matchedIndices.length === 0) return parentUnit.members.length / 2;
    return matchedIndices.reduce((s, v) => s + v, 0) / matchedIndices.length;
  };

  const sortUnitsForParent = (parentUnit: FamilyUnit) => {
    parentUnit.children.sort((a, b) => {
      if (parentUnit.members.length > 2) {
        const slotA = getParentAnchorSlot(parentUnit, a);
        const slotB = getParentAnchorSlot(parentUnit, b);
        if (Math.abs(slotA - slotB) > 0.01) return slotA - slotB;
      }
      const aBirth = Math.min(...a.members.map(extractBirthSortKey));
      const bBirth = Math.min(...b.members.map(extractBirthSortKey));
      if (aBirth !== bBirth) return aBirth - bBirth;
      return a.id.localeCompare(b.id);
    });
  };

  for (const u of units) {
    if (u.children.length > 1) {
      sortUnitsForParent(u);
    }
  }

  // 3. Bottom-up pass: compute exact subtree widths (Reingold-Tilford style)
  const measureSubtree = (u: FamilyUnit): number => {
    if (u.children.length === 0) {
      u.subtreeWidth = u.width;
      return u.subtreeWidth;
    }

    let childrenWidth = 0;
    for (let i = 0; i < u.children.length; i++) {
      childrenWidth += measureSubtree(u.children[i]);
      if (i > 0) childrenWidth += UNIT_GAP;
    }

    u.subtreeWidth = Math.max(u.width, childrenWidth);
    return u.subtreeWidth;
  };

  for (const root of roots) {
    measureSubtree(root);
  }

  // Sort root trees: largest family trees first, then earliest generation
  roots.sort((a, b) => {
    if (a.generation !== b.generation) return a.generation - b.generation;
    if (b.subtreeWidth !== a.subtreeWidth) return b.subtreeWidth - a.subtreeWidth;
    return a.id.localeCompare(b.id);
  });

  // 4. Top-down pass: place each subtree centered above its children
  const placeSubtree = (u: FamilyUnit, leftX: number) => {
    if (u.children.length === 0) {
      u.x = leftX + (u.subtreeWidth - u.width) / 2;
      return;
    }

    let childrenTotalWidth = 0;
    for (let i = 0; i < u.children.length; i++) {
      childrenTotalWidth += u.children[i].subtreeWidth;
      if (i > 0) childrenTotalWidth += UNIT_GAP;
    }

    let childCursorX = leftX + (u.subtreeWidth - childrenTotalWidth) / 2;
    for (const child of u.children) {
      placeSubtree(child, childCursorX);
      childCursorX += child.subtreeWidth + UNIT_GAP;
    }

    // Center parent unit directly above the midpoint of its first & last child units
    const firstChild = u.children[0];
    const lastChild = u.children[u.children.length - 1];
    const firstCenter = firstChild.x + firstChild.width / 2;
    const lastCenter = lastChild.x + lastChild.width / 2;
    u.x = (firstCenter + lastCenter) / 2 - u.width / 2;
  };

  let rootCursorX = CANVAS_PADDING;
  for (const root of roots) {
    placeSubtree(root, rootCursorX);
    rootCursorX += root.subtreeWidth + ROOT_GAP;
  }

  // 5. Collision-free safety pass per generation (guarantees zero overlap even for non-tree graphs)
  const unitsByGen = new Map<number, FamilyUnit[]>();
  for (const u of units) {
    const arr = unitsByGen.get(u.generation) ?? [];
    arr.push(u);
    unitsByGen.set(u.generation, arr);
  }

  for (let g = 0; g <= maxGen; g++) {
    const row = unitsByGen.get(g) ?? [];
    row.sort((a, b) => a.x - b.x);
    let minAllowedX = -Infinity;
    for (const u of row) {
      if (u.x < minAllowedX) {
        u.x = minAllowedX;
      }
      minAllowedX = u.x + u.width + UNIT_GAP;
    }
  }

  // 6. Create LayoutNodes & normalize coordinates so minX/minY >= CANVAS_PADDING
  const nodeMap: Record<string, LayoutNode> = {};
  for (const u of units) {
    const y = CANVAS_PADDING + u.generation * (CARD_HEIGHT + LEVEL_GAP);
    let memberX = u.x;
    for (const m of u.members) {
      nodeMap[m.id] = {
        person: m,
        x: memberX,
        y,
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        generation: u.generation,
      };
      memberX += CARD_WIDTH + SPOUSE_GAP;
    }
  }

  const allNodes = Object.values(nodeMap);
  let minX = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of allNodes) {
    if (n.x < minX) minX = n.x;
    if (n.x + n.width > maxX) maxX = n.x + n.width;
    if (n.y + n.height > maxY) maxY = n.y + n.height;
  }

  const shiftX = minX !== Infinity ? CANVAS_PADDING - minX : 0;
  if (shiftX !== 0) {
    for (const n of allNodes) {
      n.x = roundCoord(n.x + shiftX);
    }
    maxX += shiftX;
  }

  // 7. Build spouse links (with marriage status and non-overlapping arc for 3+ spouses)
  const spouseLinks: SpouseLink[] = [];
  const seenSpouses = new Set<string>();
  let nonAdjacentArcCount = 0;
  for (const n of allNodes) {
    for (const sid of n.person.spouseIds) {
      const other = nodeMap[sid];
      if (!other) continue;
      const key = [n.person.id, sid].sort().join(':');
      if (seenSpouses.has(key)) continue;
      seenSpouses.add(key);

      const left = n.x <= other.x ? n : other;
      const right = n.x <= other.x ? other : n;
      const status = getEffectiveMarriageStatus(left.person, right.person);
      const sameRow = Math.abs(left.y - right.y) < 10;
      const gap = right.x - (left.x + left.width);

      if (sameRow && gap > SPOUSE_GAP + 12) {
        // Non-adjacent spouse in a 3+ spouse union: route a crisp arc above the intermediate card(s)
        nonAdjacentArcCount += 1;
        const x1 = roundCoord(left.x + left.width / 2);
        const y1 = roundCoord(left.y);
        const x2 = roundCoord(right.x + right.width / 2);
        const y2 = roundCoord(right.y);
        const arcLift = 16 + ((nonAdjacentArcCount - 1) % 3) * 10;
        const topY = roundCoord(Math.max(12, Math.min(y1, y2) - arcLift));
        const r = 10;
        const path =
          `M ${x1} ${y1} L ${x1} ${roundCoord(topY + r)} ` +
          `Q ${x1} ${topY} ${roundCoord(x1 + r)} ${topY} ` +
          `L ${roundCoord(x2 - r)} ${topY} ` +
          `Q ${x2} ${topY} ${x2} ${roundCoord(topY + r)} ` +
          `L ${x2} ${y2}`;
        spouseLinks.push({
          id: `spouse_${key}`,
          personAId: left.person.id,
          personBId: right.person.id,
          x1,
          y1: topY,
          x2,
          y2: topY,
          status,
          path,
        });
      } else {
        spouseLinks.push({
          id: `spouse_${key}`,
          personAId: left.person.id,
          personBId: right.person.id,
          x1: roundCoord(left.x + left.width),
          y1: roundCoord(left.y + left.height / 2),
          x2: roundCoord(right.x),
          y2: roundCoord(right.y + right.height / 2),
          status,
        });
      }
    }
  }

  // 8. Build crisp orthogonal rounded-elbow parent-to-child edges
  const edges: ParentChildEdge[] = [];
  for (const childNode of allNodes) {
    const validParents = childNode.person.parentIds
      .map((pid) => nodeMap[pid])
      .filter((p): p is LayoutNode => Boolean(p));

    if (validParents.length === 0) continue;

    let startX: number;
    let startY: number;

    if (validParents.length >= 2) {
      const p1 = validParents[0];
      const p2 = validParents[1];
      if (Math.abs(p1.y - p2.y) < 10) {
        const left = p1.x <= p2.x ? p1 : p2;
        const right = p1.x <= p2.x ? p2 : p1;
        const gap = right.x - (left.x + left.width);
        if (gap >= 0 && gap <= SPOUSE_GAP + 12) {
          // Adjacent couple: branch cleanly down from midpoint of the spouse connector
          startX = (left.x + left.width + right.x) / 2;
          startY = left.y + left.height / 2;
        } else {
          // Non-adjacent couple (e.g., 3rd+ spouse in a multi-spouse unit):
          // branch directly from the specific non-anchor spouse so each wife/husband's children stay grouped cleanly
          const specificSpouse =
            p1.person.spouseIds.length < p2.person.spouseIds.length
              ? p1
              : p2.person.spouseIds.length < p1.person.spouseIds.length
                ? p2
                : null;
          if (specificSpouse) {
            startX = specificSpouse.x + specificSpouse.width / 2;
            startY = specificSpouse.y + specificSpouse.height;
          } else {
            startX = (p1.x + p1.width / 2 + p2.x + p2.width / 2) / 2;
            startY = Math.max(p1.y + p1.height, p2.y + p2.height);
          }
        }
      } else {
        startX = (p1.x + p1.width / 2 + p2.x + p2.width / 2) / 2;
        startY = Math.max(p1.y + p1.height, p2.y + p2.height);
      }
    } else {
      const p1 = validParents[0];
      startX = p1.x + p1.width / 2;
      startY = p1.y + p1.height;
    }

    const endX = childNode.x + childNode.width / 2;
    const endY = childNode.y;

    // Shared horizontal bus line for siblings so the tree forks cleanly
    const rawBusY = endY - LEVEL_GAP * 0.44;
    const busY =
      endY > startY + 24
        ? Math.max(startY + 18, Math.min(endY - 18, rawBusY))
        : (startY + endY) / 2;

    const path = buildOrthogonalPath(startX, startY, endX, endY, busY);

    edges.push({
      id: `edge_${validParents.map((p) => p.person.id).join('_')}_to_${childNode.person.id}`,
      fromIds: validParents.map((p) => p.person.id),
      childId: childNode.person.id,
      path,
    });
  }

  return {
    nodes: allNodes,
    nodeMap,
    spouseLinks,
    edges,
    width: Math.max(600, Math.ceil(maxX + CANVAS_PADDING)),
    height: Math.max(400, Math.ceil(maxY + CANVAS_PADDING)),
    maxGeneration: maxGen,
  };
}
