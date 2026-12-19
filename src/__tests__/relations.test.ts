import { describe, expect, it } from 'vitest';
import {
  createPersonWithRelations,
  formatParentNames,
  getEligibleParents,
  updatePersonWithRelations,
} from '../utils/treeOps';
import { createSampleProject } from '../data/sampleFamily';

describe('v3 existing parent & spouse linking with cycle prevention', () => {
  it('excludes self and descendants from eligible parents to prevent cycles', () => {
    const { people } = createSampleProject();
    // p1 (حاج میرزا کریم) is ancestor of p3, p5, p7, p8, p10, p11, p13, p14
    const { fathers, mothers } = getEligibleParents(people, 'p1');
    const eligibleIds = new Set([...fathers.map((p) => p.id), ...mothers.map((p) => p.id)]);

    expect(eligibleIds.has('p1')).toBe(false);
    expect(eligibleIds.has('p3')).toBe(false);
    expect(eligibleIds.has('p8')).toBe(false);
    expect(eligibleIds.has('p13')).toBe(false);
    // Married-in non-descendant (e.g. p4 پروین) is eligible as a mother
    expect(eligibleIds.has('p4')).toBe(true);
  });

  it('keeps spouseIds symmetric when linking and unlinking spouses on edit', () => {
    const { people } = createSampleProject();
    // p7 (رضا) has no spouse initially; link p7 with p10 (نگار)
    const linked = updatePersonWithRelations(people, 'p7', {}, 'p1', 'p2', ['p10']);
    expect(linked.find((p) => p.id === 'p7')?.spouseIds).toEqual(['p10']);
    expect(linked.find((p) => p.id === 'p10')?.spouseIds).toContain('p7');

    // Now unlink p10 from p7
    const unlinked = updatePersonWithRelations(linked, 'p7', {}, 'p1', 'p2', []);
    expect(unlinked.find((p) => p.id === 'p7')?.spouseIds).toEqual([]);
    expect(unlinked.find((p) => p.id === 'p10')?.spouseIds).not.toContain('p7');
  });

  it('creates a new person linked to existing father, mother, and spouse', () => {
    const { people } = createSampleProject();
    const { people: next, newPerson } = createPersonWithRelations(
      people,
      { fullName: 'دارا سپهری', gender: 'male' },
      'p8',
      'p9',
      ['p14']
    );
    expect(newPerson.parentIds).toEqual(['p8', 'p9']);
    expect(newPerson.spouseIds).toEqual(['p14']);
    expect(next.find((p) => p.id === 'p14')?.spouseIds).toContain(newPerson.id);
    expect(formatParentNames(next, newPerson)).toBe('آرش سپهری و سارا نادری');
  });
});
