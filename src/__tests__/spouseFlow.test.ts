import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  addSpouse,
  createPersonWithRelations,
  updatePersonWithRelations,
} from '../utils/treeOps';
import {
  appendWizardChildren,
  appendWizardSpouses,
  childSurnameFor,
} from '../utils/surnameInherit';
import { computeTreeLayout } from '../utils/layoutEngine';
import { filterPeopleByQuery } from '../utils/personSearch';

const mk = (p: Partial<Person> & { id: string; fullName: string }): Person => ({
  gender: 'male',
  isAlive: true,
  parentIds: [],
  spouseIds: [],
  ...p,
});

describe('spouseFlow — adding & linking husband/spouse bidirectionally', () => {
  it('createPersonWithRelations links man -> wife and woman -> husband bidirectionally', () => {
    const man = mk({ id: 'm1', fullName: 'احمد ملازهی', gender: 'male' });
    const withWife = createPersonWithRelations(
      [man],
      { fullName: 'فاطمه رضایی', gender: 'female' },
      null,
      null,
      ['m1']
    );
    const updatedMan = withWife.people.find((p) => p.id === 'm1')!;
    expect(updatedMan.spouseIds).toContain(withWife.newPerson.id);
    expect(withWife.newPerson.spouseIds).toContain('m1');

    const woman = mk({ id: 'w1', fullName: 'زهرا ملازهی', gender: 'female' });
    const withHusband = createPersonWithRelations(
      [woman],
      { fullName: 'سعید کریمی', gender: 'male' },
      null,
      null,
      ['w1']
    );
    const updatedWoman = withHusband.people.find((p) => p.id === 'w1')!;
    expect(updatedWoman.spouseIds).toContain(withHusband.newPerson.id);
    expect(withHusband.newPerson.spouseIds).toContain('w1');
  });

  it('addSpouse infers opposite gender for woman -> husband and links both ways', () => {
    const woman = mk({ id: 'w1', fullName: 'مریم ملازهی', gender: 'female' });
    const res = addSpouse([woman], 'w1', { fullName: 'جواد حسینی' });
    expect(res.newPerson.gender).toBe('male');
    expect(res.newPerson.spouseIds).toEqual(['w1']);
    expect(res.people.find((p) => p.id === 'w1')!.spouseIds).toEqual([res.newPerson.id]);
  });

  it('updatePersonWithRelations adds and removes spouse bidirectionally', () => {
    const woman = mk({ id: 'w1', fullName: 'زهرا ملازهی', gender: 'female' });
    const man = mk({ id: 'm1', fullName: 'علی کریمی', gender: 'male' });

    const linked = updatePersonWithRelations([woman, man], 'w1', {}, null, null, ['m1']);
    expect(linked.find((p) => p.id === 'w1')!.spouseIds).toEqual(['m1']);
    expect(linked.find((p) => p.id === 'm1')!.spouseIds).toEqual(['w1']);

    const unlinked = updatePersonWithRelations(linked, 'w1', {}, null, null, []);
    expect(unlinked.find((p) => p.id === 'w1')!.spouseIds).toEqual([]);
    expect(unlinked.find((p) => p.id === 'm1')!.spouseIds).toEqual([]);
  });

  it('inline wizard spouse creation creates husband, links bidirectionally, and links Step 3 children to both parents with husband surname', () => {
    const woman = mk({ id: 'w1', fullName: 'سارا ملازهی', lastName: 'ملازهی', gender: 'female' });

    // Preview surname before saving sees drafted husband
    const preview = childSurnameFor(woman, [woman], [
      { firstName: 'رضا', lastName: 'کاظمی', gender: 'male', birthYear: '۱۳۶۰' },
    ]);
    expect(preview).toBe('کاظمی');

    // On save: appendWizardSpouses runs first, then appendWizardChildren
    const afterSpouse = appendWizardSpouses([woman], 'w1', [
      { firstName: 'رضا', lastName: 'کاظمی', gender: 'male', birthYear: '۱۳۶۰' },
      { firstName: '   ', lastName: '', gender: 'male' }, // empty draft ignored
    ]);
    expect(afterSpouse.created).toHaveLength(1);
    const husband = afterSpouse.created[0];
    expect(husband.fullName).toBe('رضا کاظمی');
    expect(husband.lastName).toBe('کاظمی');
    expect(husband.gender).toBe('male');
    expect(husband.birthDate).toBe('۱۳۶۰');
    expect(husband.spouseIds).toEqual(['w1']);
    expect(afterSpouse.people.find((p) => p.id === 'w1')!.spouseIds).toEqual([husband.id]);

    const afterChildren = appendWizardChildren(afterSpouse.people, 'w1', [
      { name: 'امیر', gender: 'male', birthYear: '۱۳۹۰' },
      { name: 'نازنین', gender: 'female', birthYear: '۱۳۹۵' },
    ]);
    expect(afterChildren.created).toHaveLength(2);
    for (const child of afterChildren.created) {
      expect(child.lastName).toBe('کاظمی');
      expect(child.fullName.endsWith('کاظمی')).toBe(true);
      expect(child.parentIds.sort()).toEqual([husband.id, 'w1'].sort());
    }
  });

  it('layoutEngine lays out both man+wife and woman(with parents)+husband with zero overlap and a spouse edge', () => {
    const father = mk({ id: 'f1', fullName: 'پدر خاندان', gender: 'male', spouseIds: ['mo1'] });
    const mother = mk({ id: 'mo1', fullName: 'مادر خاندان', gender: 'female', spouseIds: ['f1'] });
    const daughter = mk({
      id: 'd1',
      fullName: 'فاطمه ملازهی',
      gender: 'female',
      parentIds: ['f1', 'mo1'],
    });
    const res = addSpouse([father, mother, daughter], 'd1', {
      fullName: 'حسین رضایی',
      gender: 'male',
    });

    const layout = computeTreeLayout(res.people);
    expect(layout.nodes).toHaveLength(4);
    expect(layout.spouseLinks).toHaveLength(2);

    const dNode = layout.nodeMap['d1'];
    const hNode = layout.nodeMap[res.newPerson.id];
    expect(dNode).toBeDefined();
    expect(hNode).toBeDefined();
    expect(dNode.y).toBe(hNode.y);
    expect(dNode.generation).toBe(1);
    expect(hNode.generation).toBe(1);

    // Zero overlap across all pairs
    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
        const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
        expect(overlapX && overlapY).toBe(false);
      }
    }

    // Spouse edge connects daughter and husband
    const coupleEdge = layout.spouseLinks.find(
      (l) =>
        (l.personAId === 'd1' && l.personBId === res.newPerson.id) ||
        (l.personBId === 'd1' && l.personAId === res.newPerson.id)
    );
    expect(coupleEdge).toBeDefined();
  });

  it('filterPeopleByQuery supports minChars=1 for short names in PersonSearchSelect', () => {
    const people = [
      mk({ id: '1', fullName: 'مه' }),
      mk({ id: '2', fullName: 'علی ملازهی' }),
    ];
    const r = filterPeopleByQuery(people, people, 'مه', 1);
    expect(r.ready).toBe(true);
    expect(r.matches.map((p) => p.id)).toEqual(['1']);
  });
});
