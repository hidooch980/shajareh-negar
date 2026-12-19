import { describe, expect, it } from 'vitest';
import {
  addChild,
  addParent,
  addSpouse,
  createBlankPerson,
  deletePerson,
  getAncestors,
  getDescendants,
  getFamilyStats,
  getLineage,
} from '../utils/treeOps';
import { createSampleProject } from '../data/sampleFamily';

describe('treeOps CRUD & lineage', () => {
  it('adds spouse bidirectionally and infers opposite gender', () => {
    const p1 = createBlankPerson({ id: 'a', fullName: 'علی', gender: 'male' });
    const { people, newPerson } = addSpouse([p1], 'a', { fullName: 'زهرا' });
    expect(people).toHaveLength(2);
    expect(newPerson.gender).toBe('female');
    expect(newPerson.spouseIds).toEqual(['a']);
    expect(people.find((p) => p.id === 'a')?.spouseIds).toEqual([newPerson.id]);
  });

  it('adds child linked to both parent and single spouse', () => {
    const p1 = createBlankPerson({ id: 'a', fullName: 'علی', gender: 'male', spouseIds: ['b'] });
    const p2 = createBlankPerson({ id: 'b', fullName: 'زهرا', gender: 'female', spouseIds: ['a'] });
    const { people, newPerson } = addChild([p1, p2], 'a', { fullName: 'رضا', gender: 'male' });
    expect(people).toHaveLength(3);
    expect(newPerson.parentIds).toEqual(['a', 'b']);
  });

  it('adds parent and pairs with existing single parent', () => {
    const father = createBlankPerson({ id: 'f', fullName: 'پدر', gender: 'male' });
    const child = createBlankPerson({ id: 'c', fullName: 'فرزند', gender: 'male', parentIds: ['f'] });
    const { people, newPerson } = addParent([father, child], 'c', {
      fullName: 'مادر',
      gender: 'female',
    });
    expect(people).toHaveLength(3);
    expect(people.find((p) => p.id === 'c')?.parentIds).toEqual(['f', newPerson.id]);
    expect(people.find((p) => p.id === 'f')?.spouseIds).toContain(newPerson.id);
    expect(newPerson.spouseIds).toContain('f');
  });

  it('deletes person without leaving dangling parentIds or spouseIds', () => {
    const sample = createSampleProject();
    const after = deletePerson(sample.people, 'p3');
    expect(after.some((p) => p.id === 'p3')).toBe(false);
    for (const p of after) {
      expect(p.parentIds).not.toContain('p3');
      expect(p.spouseIds).not.toContain('p3');
    }
  });

  it('computes ancestors, descendants, lineage, and stats accurately', () => {
    const sample = createSampleProject();
    const ancestorsOfKian = getAncestors(sample.people, 'p13');
    expect(ancestorsOfKian.has('p8')).toBe(true);
    expect(ancestorsOfKian.has('p9')).toBe(true);
    expect(ancestorsOfKian.has('p3')).toBe(true);
    expect(ancestorsOfKian.has('p1')).toBe(true);
    expect(ancestorsOfKian.has('p14')).toBe(false);

    const descendantsOfKarim = getDescendants(sample.people, 'p1');
    expect(descendantsOfKarim.has('p3')).toBe(true);
    expect(descendantsOfKarim.has('p8')).toBe(true);
    expect(descendantsOfKarim.has('p13')).toBe(true);
    expect(descendantsOfKarim.has('p14')).toBe(true);

    const lineageOfJalal = getLineage(sample.people, 'p3');
    expect(lineageOfJalal.has('p1')).toBe(true);
    expect(lineageOfJalal.has('p3')).toBe(true);
    expect(lineageOfJalal.has('p8')).toBe(true);
    expect(lineageOfJalal.has('p13')).toBe(true);

    const stats = getFamilyStats(sample.people);
    expect(stats.totalMembers).toBe(14);
    expect(stats.generationsCount).toBe(4);
    expect(stats.couplesCount).toBe(5);
  });
});
