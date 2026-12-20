import { describe, expect, it } from 'vitest';
import { batchAddChildren } from '../utils/batchAdd';
import { createBlankPerson } from '../utils/treeOps';

describe('batchAddChildren — quick batch sibling creation', () => {
  it('adds non-empty children linked to father & mother and symmetrically links parents as spouses', () => {
    const father = createBlankPerson({ fullName: 'رضا راد', gender: 'male' });
    const mother = createBlankPerson({ fullName: 'سارا راد', gender: 'female' });

    const { people, created } = batchAddChildren(
      [father, mother],
      [
        { fullName: 'امیر راد', gender: 'male', birthDate: '1385' },
        { fullName: '   ', gender: 'female' },
        { fullName: 'نیلوفر راد', gender: 'female', birthDate: '1388' },
      ],
      { fatherId: father.id, motherId: mother.id, linkParentsAsSpouses: true }
    );

    expect(created).toHaveLength(2);
    expect(people).toHaveLength(4);
    expect(created[0].fullName).toBe('امیر راد');
    expect(created[0].parentIds).toEqual([father.id, mother.id]);
    expect(created[1].gender).toBe('female');
    expect(created[1].birthDate).toBe('1388');

    const updatedFather = people.find((p) => p.id === father.id)!;
    const updatedMother = people.find((p) => p.id === mother.id)!;
    expect(updatedFather.spouseIds).toContain(mother.id);
    expect(updatedMother.spouseIds).toContain(father.id);
  });

  it('supports adding standalone members when no parents are chosen', () => {
    const { people, created } = batchAddChildren([], [
      { fullName: 'نفر اول', gender: 'male' },
      { fullName: 'نفر دوم', gender: 'female' },
    ]);

    expect(created).toHaveLength(2);
    expect(people).toHaveLength(2);
    expect(created[0].parentIds).toEqual([]);
    expect(created[1].parentIds).toEqual([]);
  });
});
