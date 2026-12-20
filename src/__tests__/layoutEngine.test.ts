import { describe, expect, it } from 'vitest';
import { computeTreeLayout, SPOUSE_GAP } from '../utils/layoutEngine';
import { createSampleProject } from '../data/sampleFamily';
import { createBlankPerson } from '../utils/treeOps';
import { Person } from '../types/family';

function assertNoBoundingBoxOverlap(
  nodes: ReadonlyArray<{ x: number; y: number; width: number; height: number; person: Person }>
) {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
      const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
      expect(
        overlapX && overlapY,
        `Cards overlap: ${a.person.fullName} and ${b.person.fullName}`
      ).toBe(false);
    }
  }
}

describe('layoutEngine', () => {
  it('lays out sample 4-generation family with finite non-overlapping coordinates', () => {
    const sample = createSampleProject();
    const layout = computeTreeLayout(sample.people);

    expect(layout.nodes).toHaveLength(14);
    expect(layout.maxGeneration).toBe(3);
    expect(layout.spouseLinks).toHaveLength(5);
    expect(layout.edges.length).toBeGreaterThan(0);

    for (const n of layout.nodes) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeGreaterThanOrEqual(0);
    }

    // Spouses share exact same y coordinate and sit side by side
    const arash = layout.nodeMap['p8'];
    const sara = layout.nodeMap['p9'];
    expect(arash.y).toBe(sara.y);
    expect(arash.generation).toBe(2);
    expect(sara.generation).toBe(2);

    // Every child is strictly below its parents
    for (const n of layout.nodes) {
      for (const pid of n.person.parentIds) {
        const pNode = layout.nodeMap[pid];
        if (pNode) {
          expect(n.y).toBeGreaterThan(pNode.y);
        }
      }
    }

    assertNoBoundingBoxOverlap(layout.nodes);

    // Edges have valid orthogonal SVG path commands with no NaN
    for (const edge of layout.edges) {
      expect(edge.path.startsWith('M ')).toBe(true);
      expect(edge.path).not.toContain('NaN');
    }
  });

  it('centers sibling couples above their own multi-child subtrees without overlapping', () => {
    const people: Person[] = [
      createBlankPerson({ id: 'gp1', fullName: 'پدربزرگ', gender: 'male', spouseIds: ['gp2'] }),
      createBlankPerson({ id: 'gp2', fullName: 'مادربزرگ', gender: 'female', spouseIds: ['gp1'] }),
      // Brother 1 + spouse + 3 children
      createBlankPerson({ id: 'b1', fullName: 'پسر اول', gender: 'male', parentIds: ['gp1', 'gp2'], spouseIds: ['w1'] }),
      createBlankPerson({ id: 'w1', fullName: 'همسر اول', gender: 'female', spouseIds: ['b1'] }),
      createBlankPerson({ id: 'c1', fullName: 'نوه ۱', gender: 'male', parentIds: ['b1', 'w1'] }),
      createBlankPerson({ id: 'c2', fullName: 'نوه ۲', gender: 'female', parentIds: ['b1', 'w1'] }),
      createBlankPerson({ id: 'c3', fullName: 'نوه ۳', gender: 'male', parentIds: ['b1', 'w1'] }),
      // Brother 2 + spouse + 3 children
      createBlankPerson({ id: 'b2', fullName: 'پسر دوم', gender: 'male', parentIds: ['gp1', 'gp2'], spouseIds: ['w2'] }),
      createBlankPerson({ id: 'w2', fullName: 'همسر دوم', gender: 'female', spouseIds: ['b2'] }),
      createBlankPerson({ id: 'c4', fullName: 'نوه ۴', gender: 'female', parentIds: ['b2', 'w2'] }),
      createBlankPerson({ id: 'c5', fullName: 'نوه ۵', gender: 'male', parentIds: ['b2', 'w2'] }),
      createBlankPerson({ id: 'c6', fullName: 'نوه ۶', gender: 'female', parentIds: ['b2', 'w2'] }),
    ];

    const layout = computeTreeLayout(people);
    expect(layout.nodes).toHaveLength(12);
    assertNoBoundingBoxOverlap(layout.nodes);

    // Brother 1 couple center should align with his 3 children's center
    const b1CoupleMin = Math.min(layout.nodeMap['b1'].x, layout.nodeMap['w1'].x);
    const b1CoupleMax = Math.max(
      layout.nodeMap['b1'].x + layout.nodeMap['b1'].width,
      layout.nodeMap['w1'].x + layout.nodeMap['w1'].width
    );
    const b1Center = (b1CoupleMin + b1CoupleMax) / 2;

    const b1Kids = ['c1', 'c2', 'c3'].map((id) => layout.nodeMap[id]);
    const b1KidsCenter =
      (Math.min(...b1Kids.map((k) => k.x + k.width / 2)) +
        Math.max(...b1Kids.map((k) => k.x + k.width / 2))) /
      2;
    expect(b1Center).toBeCloseTo(b1KidsCenter, 0);

    // Spouse gap is respected
    const leftSp = layout.nodeMap['b1'].x < layout.nodeMap['w1'].x ? layout.nodeMap['b1'] : layout.nodeMap['w1'];
    const rightSp = leftSp === layout.nodeMap['b1'] ? layout.nodeMap['w1'] : layout.nodeMap['b1'];
    expect(rightSp.x - (leftSp.x + leftSp.width)).toBeCloseTo(SPOUSE_GAP, 1);
  });

  it('handles multiple disconnected root trees and orphans cleanly with zero overlap', () => {
    const empty = computeTreeLayout([]);
    expect(empty.nodes).toHaveLength(0);
    expect(empty.width).toBeGreaterThan(0);

    const disconnected: Person[] = [
      createBlankPerson({ id: 'r1', fullName: 'ریشه الف', gender: 'male' }),
      createBlankPerson({ id: 'r1c', fullName: 'فرزند الف', gender: 'female', parentIds: ['r1'] }),
      createBlankPerson({ id: 'r2', fullName: 'ریشه ب', gender: 'female' }),
      createBlankPerson({ id: 'r2c', fullName: 'فرزند ب', gender: 'male', parentIds: ['r2'] }),
      createBlankPerson({ id: 'o1', fullName: 'عضو مستقل', gender: 'male' }),
    ];

    const laid = computeTreeLayout(disconnected);
    expect(laid.nodes).toHaveLength(5);
    assertNoBoundingBoxOverlap(laid.nodes);
  });
});
