import {
  LayoutNode,
  ParentChildEdge,
  Person,
  SpouseLink,
  TreeLayout,
} from '../types/family';
import { computeGenerations } from './treeOps';

export const CARD_WIDTH = 196;
export const CARD_HEIGHT = 104;
export const SPOUSE_GAP = 32;
export const UNIT_GAP = 54;
export const LEVEL_GAP = 96;
export const CANVAS_PADDING = 72;

interface RowUnit {
  members: Person[];
  width: number;
  desiredCenterX?: number;
  x: number;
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

  const nodeMap: Record<string, LayoutNode> = {};
  const rowUnitsByGen = new Map<number, RowUnit[]>();

  // Build units per generation (grouping spouses together)
  for (let g = 0; g <= maxGen; g++) {
    const rowPeople = byGen.get(g) ?? [];
    const rowIdSet = new Set(rowPeople.map((p) => p.id));
    const placed = new Set<string>();
    const units: RowUnit[] = [];

    // Prefer people with parents in the tree first as unit anchors
    const sortedRow = [...rowPeople].sort((a, b) => {
      const aHasParents = a.parentIds.length > 0 ? 0 : 1;
      const bHasParents = b.parentIds.length > 0 ? 0 : 1;
      if (aHasParents !== bHasParents) return aHasParents - bHasParents;
      return a.id.localeCompare(b.id);
    });

    for (const p of sortedRow) {
      if (placed.has(p.id)) continue;
      const group: Person[] = [p];
      placed.add(p.id);

      // Attach spouses in the same generation
      for (const sid of p.spouseIds) {
        if (!placed.has(sid) && rowIdSet.has(sid)) {
          const spouse = rowPeople.find((x) => x.id === sid);
          if (spouse) {
            group.push(spouse);
            placed.add(spouse.id);
          }
        }
      }

      const width =
        group.length * CARD_WIDTH + Math.max(0, group.length - 1) * SPOUSE_GAP;
      units.push({ members: group, width, x: 0 });
    }

    rowUnitsByGen.set(g, units);
  }

  // Position row by row top-down using parent barycenter ordering
  for (let g = 0; g <= maxGen; g++) {
    const units = rowUnitsByGen.get(g) ?? [];

    for (const unit of units) {
      const parentXs: number[] = [];
      for (const m of unit.members) {
        for (const pid of m.parentIds) {
          const pNode = nodeMap[pid];
          if (pNode) {
            parentXs.push(pNode.x + pNode.width / 2);
          }
        }
      }
      if (parentXs.length > 0) {
        unit.desiredCenterX =
          parentXs.reduce((acc, v) => acc + v, 0) / parentXs.length;
      }
    }

    // Sort units by desiredCenterX (those without parents go after or stay stable)
    units.sort((a, b) => {
      if (a.desiredCenterX !== undefined && b.desiredCenterX !== undefined) {
        return a.desiredCenterX - b.desiredCenterX;
      }
      if (a.desiredCenterX !== undefined) return -1;
      if (b.desiredCenterX !== undefined) return 1;
      return 0;
    });

    // Initial placement respecting desiredCenterX while preventing overlaps
    let cursorX = CANVAS_PADDING;
    for (let i = 0; i < units.length; i++) {
      const unit = units[i];
      if (unit.desiredCenterX !== undefined) {
        const wantedX = unit.desiredCenterX - unit.width / 2;
        unit.x = Math.max(cursorX, wantedX);
      } else {
        unit.x = cursorX;
      }
      cursorX = unit.x + unit.width + UNIT_GAP;
    }

    // Create layout nodes for this generation
    const y = CANVAS_PADDING + g * (CARD_HEIGHT + LEVEL_GAP);
    for (const unit of units) {
      let memberX = unit.x;
      for (const m of unit.members) {
        nodeMap[m.id] = {
          person: m,
          x: memberX,
          y,
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          generation: g,
        };
        memberX += CARD_WIDTH + SPOUSE_GAP;
      }
    }
  }

  // Center each row relative to the overall bounding width if a row has only roots
  // and also normalize minX to CANVAS_PADDING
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
      n.x += shiftX;
    }
    maxX += shiftX;
  }

  // Re-center top generation(s) above their children when they have fewer units than lower rows
  for (let g = maxGen - 1; g >= 0; g--) {
    const units = rowUnitsByGen.get(g) ?? [];
    if (units.length === 1) {
      const unit = units[0];
      const memberIds = new Set(unit.members.map((m) => m.id));
      const childNodes = allNodes.filter((n) =>
        n.person.parentIds.some((pid) => memberIds.has(pid))
      );
      if (childNodes.length > 0) {
        const minChildX = Math.min(...childNodes.map((c) => c.x));
        const maxChildX = Math.max(...childNodes.map((c) => c.x + c.width));
        const targetCenter = (minChildX + maxChildX) / 2;
        const unitNodes = unit.members.map((m) => nodeMap[m.id]);
        const currentMin = Math.min(...unitNodes.map((u) => u.x));
        const currentMax = Math.max(...unitNodes.map((u) => u.x + u.width));
        const currentCenter = (currentMin + currentMax) / 2;
        const delta = targetCenter - currentCenter;
        if (currentMin + delta >= CANVAS_PADDING) {
          for (const u of unitNodes) {
            u.x += delta;
          }
        }
      }
    }
  }

  // Recompute final bounds
  minX = Infinity;
  maxX = -Infinity;
  maxY = -Infinity;
  for (const n of allNodes) {
    if (n.x < minX) minX = n.x;
    if (n.x + n.width > maxX) maxX = n.x + n.width;
    if (n.y + n.height > maxY) maxY = n.y + n.height;
  }

  if (minX < CANVAS_PADDING) {
    const fix = CANVAS_PADDING - minX;
    for (const n of allNodes) n.x += fix;
    maxX += fix;
  }

  // Build spouse links
  const spouseLinks: SpouseLink[] = [];
  const seenSpouses = new Set<string>();
  for (const n of allNodes) {
    for (const sid of n.person.spouseIds) {
      const other = nodeMap[sid];
      if (!other) continue;
      const key = [n.person.id, sid].sort().join(':');
      if (seenSpouses.has(key)) continue;
      seenSpouses.add(key);

      const left = n.x <= other.x ? n : other;
      const right = n.x <= other.x ? other : n;
      spouseLinks.push({
        id: `spouse_${key}`,
        personAId: left.person.id,
        personBId: right.person.id,
        x1: left.x + left.width,
        y1: left.y + left.height / 2,
        x2: right.x,
        y2: right.y + right.height / 2,
      });
    }
  }

  // Build parent-to-child smooth curved edges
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
        // Same generation couple: start from midpoint between them
        const left = p1.x <= p2.x ? p1 : p2;
        const right = p1.x <= p2.x ? p2 : p1;
        startX = (left.x + left.width + right.x) / 2;
        startY = left.y + left.height / 2;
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
    const midY = startY + (endY - startY) * 0.55;

    const path = `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`;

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
    width: Math.max(600, maxX + CANVAS_PADDING),
    height: Math.max(400, maxY + CANVAS_PADDING),
    maxGeneration: maxGen,
  };
}
