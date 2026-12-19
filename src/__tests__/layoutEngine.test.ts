import { describe, expect, it } from 'vitest';
import { computeTreeLayout } from '../utils/layoutEngine';
import { createSampleProject } from '../data/sampleFamily';
import { createBlankPerson } from '../utils/treeOps';

describe('layoutEngine', () => {
  it('lays out sample 4-generation family with finite non-overlapping coordinates', () => {
    const sample = createSampleProject();
    const layout = computeTreeLayout(sample.people);

    expect(layout.nodes).toHaveLength(14);
    expect(layout.maxGeneration).toBe(3);
    expect(layout.spouseLinks).toHaveLength(5);
    expect(layout.edges.length).toBeGreaterThan(0);

    // No NaN values
    for (const n of layout.nodes) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeGreaterThanOrEqual(0);
    }

    // Spouses share the exact same y coordinate (even married-in spouses without parents)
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

    // No overlapping cards in the same generation
    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        if (a.generation !== b.generation) continue;
        const overlapsX = a.x < b.x + b.width && a.x + a.width > b.x;
        expect(overlapsX).toBe(false);
      }
    }
  });

  it('handles empty list and orphan members cleanly', () => {
    const empty = computeTreeLayout([]);
    expect(empty.nodes).toHaveLength(0);
    expect(empty.width).toBeGreaterThan(0);

    const orphans = [
      createBlankPerson({ id: 'o1', fullName: 'عضو یک', gender: 'male' }),
      createBlankPerson({ id: 'o2', fullName: 'عضو دو', gender: 'female' }),
    ];
    const laid = computeTreeLayout(orphans);
    expect(laid.nodes).toHaveLength(2);
    expect(laid.nodes[0].x).not.toBe(laid.nodes[1].x);
  });
});
