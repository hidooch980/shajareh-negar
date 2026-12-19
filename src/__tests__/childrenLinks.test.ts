import { describe, expect, it } from 'vitest';
import { createBlankPerson, getEligibleChildren, syncChildrenLinks } from '../utils/treeOps';

const grand = createBlankPerson({ fullName: 'پدربزرگ', gender: 'male' });
const dad = { ...createBlankPerson({ fullName: 'پدر', gender: 'male' }), parentIds: [grand.id] };
const mom = createBlankPerson({ fullName: 'مادر', gender: 'female' });
const oldDad = createBlankPerson({ fullName: 'پدر قبلی', gender: 'male' });
const kid = { ...createBlankPerson({ fullName: 'فرزند', gender: 'male' }), parentIds: [oldDad.id, mom.id] };
const kid2 = { ...createBlankPerson({ fullName: 'فرزند دوم', gender: 'female' }), parentIds: [dad.id, mom.id] };
const people = [grand, dad, mom, oldDad, kid, kid2];

describe('children links', () => {
  it('links existing child, replacing same-gender parent and keeping the other parent', () => {
    const res = syncChildrenLinks(people, dad.id, 'male', [kid.id, kid2.id]);
    const k = res.find((p) => p.id === kid.id)!;
    expect(k.parentIds).toContain(dad.id);
    expect(k.parentIds).toContain(mom.id);
    expect(k.parentIds).not.toContain(oldDad.id);
  });
  it('unlinks deselected children but keeps their other parent', () => {
    const res = syncChildrenLinks(people, dad.id, 'male', []);
    const k2 = res.find((p) => p.id === kid2.id)!;
    expect(k2.parentIds).toEqual([mom.id]);
  });
  it('prevents cycles: ancestors and self are not eligible children', () => {
    const ids = getEligibleChildren(people, dad.id, [mom.id]).map((p) => p.id);
    expect(ids).not.toContain(grand.id);
    expect(ids).not.toContain(dad.id);
    expect(ids).not.toContain(mom.id);
    expect(ids).toContain(kid.id);
    const res = syncChildrenLinks(people, dad.id, 'male', [grand.id, kid2.id]);
    expect(res.find((p) => p.id === grand.id)!.parentIds).not.toContain(dad.id);
  });
});
