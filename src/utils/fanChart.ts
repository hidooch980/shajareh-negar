import { Person } from '../types/family';
import { getChildrenOf, getParentsOf } from './treeOps';

export type FanMode = 'descendants' | 'ancestors';

export interface FanSector {
  person: Person;
  ring: number;
  startAngle: number; // degrees
  endAngle: number;   // degrees
  innerRadius: number;
  outerRadius: number;
  pathD: string;
  labelX: number;
  labelY: number;
  labelAngle: number;
}

export interface FanChartLayout {
  centerPerson: Person | null;
  centerRadius: number;
  sectors: FanSector[];
  maxRing: number;
  size: number;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArcSector(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  // Handle nearly-full circle cleanly (360deg arc can collapse in SVG)
  const clampedEnd = endDeg - startDeg >= 359.5 ? startDeg + 359.5 : endDeg;
  const largeArc = clampedEnd - startDeg > 180 ? 1 : 0;

  const p1 = polarToCartesian(cx, cy, outerR, startDeg);
  const p2 = polarToCartesian(cx, cy, outerR, clampedEnd);
  const p3 = polarToCartesian(cx, cy, innerR, clampedEnd);
  const p4 = polarToCartesian(cx, cy, innerR, startDeg);

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

interface TreeNode {
  person: Person;
  children: TreeNode[];
  weight: number;
}

function buildHierarchy(
  people: Person[],
  root: Person,
  mode: FanMode,
  maxDepth: number,
  visited: Set<string>,
  depth = 0
): TreeNode {
  visited.add(root.id);
  if (depth >= maxDepth) {
    return { person: root, children: [], weight: 1 };
  }

  const nextList =
    mode === 'descendants'
      ? getChildrenOf(people, root.id)
      : getParentsOf(people, root);

  const children: TreeNode[] = [];
  for (const child of nextList) {
    if (!visited.has(child.id)) {
      children.push(buildHierarchy(people, child, mode, maxDepth, new Set(visited), depth + 1));
    }
  }

  const weight = children.length === 0 ? 1 : children.reduce((acc, c) => acc + c.weight, 0);
  return { person: root, children, weight };
}

export function computeFanChartLayout(
  people: Person[],
  rootPersonId: string | null,
  mode: FanMode = 'descendants',
  maxDepth = 4
): FanChartLayout {
  const centerRadius = 68;
  const ringThickness = 78;

  if (people.length === 0) {
    return { centerPerson: null, centerRadius, sectors: [], maxRing: 0, size: 520 };
  }

  const root =
    people.find((p) => p.id === rootPersonId) ??
    people.find((p) => p.parentIds.length === 0) ??
    people[0];

  const tree = buildHierarchy(people, root, mode, maxDepth, new Set());
  const sectors: FanSector[] = [];
  let maxRing = 0;

  // Determine max depth first to compute canvas size
  const findDepth = (node: TreeNode, d: number): number => {
    if (node.children.length === 0) return d;
    return Math.max(...node.children.map((c) => findDepth(c, d + 1)));
  };
  maxRing = findDepth(tree, 0);

  const outerMax = centerRadius + Math.max(1, maxRing) * ringThickness + 36;
  const size = outerMax * 2;
  const cx = size / 2;
  const cy = size / 2;

  // Use 360° for descendants, 220° graceful fan for ancestors
  const totalSpan = mode === 'ancestors' ? 220 : 360;
  const initialStart = mode === 'ancestors' ? -110 : 0;

  const placeChildren = (
    node: TreeNode,
    ring: number,
    startAngle: number,
    endAngle: number
  ) => {
    if (node.children.length === 0) return;
    const totalWeight = node.children.reduce((s, c) => s + c.weight, 0) || 1;
    let cursor = startAngle;

    const innerR = centerRadius + (ring - 1) * ringThickness;
    const outerR = centerRadius + ring * ringThickness;
    const midR = (innerR + outerR) / 2;

    for (const child of node.children) {
      const span = ((endAngle - startAngle) * child.weight) / totalWeight;
      const childStart = cursor;
      const childEnd = cursor + span;
      cursor = childEnd;

      const midAngle = (childStart + childEnd) / 2;
      const pos = polarToCartesian(cx, cy, midR, midAngle);
      const gap = span > 8 ? 1.2 : 0.3;

      sectors.push({
        person: child.person,
        ring,
        startAngle: childStart,
        endAngle: childEnd,
        innerRadius: innerR,
        outerRadius: outerR,
        pathD: describeArcSector(cx, cy, innerR + 2, outerR - 2, childStart + gap / 2, childEnd - gap / 2),
        labelX: pos.x,
        labelY: pos.y,
        labelAngle: midAngle,
      });

      placeChildren(child, ring + 1, childStart, childEnd);
    }
  };

  placeChildren(tree, 1, initialStart, initialStart + totalSpan);

  return {
    centerPerson: root,
    centerRadius,
    sectors,
    maxRing,
    size,
  };
}
