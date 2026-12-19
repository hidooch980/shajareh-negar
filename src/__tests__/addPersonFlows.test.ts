import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  addParent,
  computeGenerations,
  createPersonWithRelations,
  deletePerson,
  updatePersonWithRelations,
} from '../utils/treeOps';

describe('Add/Edit/Delete Person Flows (Android bug-fix regression suite)', () => {
  it('supports adding first person on blank tree, spouse, child, parent, editing relations, and deleting cleanly', () => {
    // 1. First person on blank tree (with voice memory preserved)
    const step1 = createPersonWithRelations(
      [],
      {
        fullName: 'حاج کریم سپهری',
        gender: 'male',
        isAlive: false,
        voiceMemories: [
          {
            id: 'vm-1',
            title: 'خاطره اول',
            audioUrl: 'https://example.com/v1.webm',
            recordedAt: '2026-01-01T00:00:00Z',
          },
        ],
      },
      null,
      null,
      []
    );
    expect(step1.people).toHaveLength(1);
    expect(step1.newPerson.voiceMemories).toHaveLength(1);

    // 2. Add spouse symmetrically
    const step2 = createPersonWithRelations(
      step1.people,
      { fullName: 'بی‌بی زهره', gender: 'female', isAlive: false },
      null,
      null,
      [step1.newPerson.id]
    );
    expect(step2.people).toHaveLength(2);
    const karimAfterSpouse = step2.people.find((p) => p.id === step1.newPerson.id)!;
    const zohreh = step2.newPerson;
    expect(karimAfterSpouse.spouseIds).toContain(zohreh.id);
    expect(zohreh.spouseIds).toContain(karimAfterSpouse.id);

    // 3. Add child linked to both parents
    const step3 = createPersonWithRelations(
      step2.people,
      { fullName: 'جلال سپهری', gender: 'male', isAlive: true },
      karimAfterSpouse.id,
      zohreh.id,
      []
    );
    expect(step3.newPerson.parentIds).toEqual([karimAfterSpouse.id, zohreh.id]);
    const gensAfterChild = computeGenerations(step3.people);
    expect(gensAfterChild.get(step3.newPerson.id)).toBe((gensAfterChild.get(karimAfterSpouse.id) ?? 0) + 1);

    // 4. Add parent for Karim (shifts generations upward cleanly)
    const step4 = addParent(step3.people, karimAfterSpouse.id, {
      fullName: 'میرزا هاشم سپهری',
      gender: 'male',
      isAlive: false,
    });
    const gensAfterParent = computeGenerations(step4.people);
    expect(gensAfterParent.get(step4.newPerson.id)).toBe(0);
    expect(gensAfterParent.get(karimAfterSpouse.id)).toBe(1);
    expect(gensAfterParent.get(step3.newPerson.id)).toBe(2);

    // 5. Edit Jalal: remove father, add a new standalone spouse
    const step5a = createPersonWithRelations(
      step4.people,
      { fullName: 'مریم رضایی', gender: 'female', isAlive: true },
      null,
      null,
      []
    );
    const afterEdit: Person[] = updatePersonWithRelations(
      step5a.people,
      step3.newPerson.id,
      { fullName: 'جلال سپهری (ویرایش‌شده)' },
      null,
      zohreh.id,
      [step5a.newPerson.id]
    );
    const editedJalal = afterEdit.find((p) => p.id === step3.newPerson.id)!;
    const maryam = afterEdit.find((p) => p.id === step5a.newPerson.id)!;
    expect(editedJalal.fullName).toBe('جلال سپهری (ویرایش‌شده)');
    expect(editedJalal.parentIds).toEqual([zohreh.id]);
    expect(editedJalal.spouseIds).toEqual([maryam.id]);
    expect(maryam.spouseIds).toEqual([editedJalal.id]);

    // 6. Delete Jalal: cleans up all spouse & parent references cleanly
    const afterDelete = deletePerson(afterEdit, editedJalal.id);
    expect(afterDelete.some((p) => p.id === editedJalal.id)).toBe(false);
    expect(afterDelete.every((p) => !p.spouseIds.includes(editedJalal.id))).toBe(true);
    expect(afterDelete.every((p) => !p.parentIds.includes(editedJalal.id))).toBe(true);
  });
});
