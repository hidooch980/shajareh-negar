import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  appendWizardChildren,
  resolveFatherClan,
  shouldAutoFillField,
} from '../utils/surnameInherit';
import {
  countActiveFilters,
  extractUniqueClans,
  extractUniqueSubBranches,
  smartSearchPeople,
} from '../utils/smartSearch';
import { exportProjectToGedcom, parseGedcomToPeople } from '../utils/gedcom';
import { FamilyProject } from '../types/family';

function makePerson(overrides: Partial<Person> & { id: string; fullName: string }): Person {
  return {
    gender: 'male',
    isAlive: true,
    parentIds: [],
    spouseIds: [],
    ...overrides,
  };
}

describe('clanTags — Clan & Sub-branch Inheritance, Search & GEDCOM (v9.4.0)', () => {
  const samplePeople: Person[] = [
    makePerson({
      id: 'f1',
      fullName: 'کریم ملازهی',
      lastName: 'ملازهی',
      clan: 'طایفه ملازهی',
      subBranch: 'تیره حاجی‌محمد',
    }),
    makePerson({
      id: 'm1',
      fullName: 'زهرا ریگی',
      gender: 'female',
      lastName: 'ریگی',
      clan: 'طایفه ریگی',
      spouseIds: ['f1'],
    }),
    makePerson({
      id: 'c1',
      fullName: 'احمد ملازهی',
      lastName: 'ملازهی',
      clan: 'طایفه ملازهی',
      subBranch: 'تیره کلانتر',
      parentIds: ['f1', 'm1'],
    }),
  ];

  it('resolves father clan & subBranch and respects manual user edits', () => {
    expect(resolveFatherClan('f1', samplePeople)).toEqual({
      clan: 'طایفه ملازهی',
      subBranch: 'تیره حاجی‌محمد',
    });
    expect(resolveFatherClan(undefined, samplePeople)).toEqual({ clan: '', subBranch: '' });

    expect(shouldAutoFillField('', null)).toBe(true);
    expect(shouldAutoFillField('طایفه ملازهی', 'طایفه ملازهی')).toBe(true);
    expect(shouldAutoFillField('طایفه دلخواه کاربر', 'طایفه ملازهی')).toBe(false);
  });

  it('inherits clan & subBranch automatically when appending wizard children', () => {
    const res = appendWizardChildren(samplePeople, 'f1', [
      { name: 'سعید', gender: 'male', birthYear: '1390' },
    ]);
    expect(res.created).toHaveLength(1);
    expect(res.created[0].clan).toBe('طایفه ملازهی');
    expect(res.created[0].subBranch).toBe('تیره حاجی‌محمد');
  });

  it('extracts unique clans & sub-branches and matches/filters in smartSearchPeople', () => {
    expect(extractUniqueClans(samplePeople)).toEqual(['طایفه ریگی', 'طایفه ملازهی']);
    expect(extractUniqueSubBranches(samplePeople, 'طایفه ملازهی')).toEqual([
      'تیره حاجی‌محمد',
      'تیره کلانتر',
    ]);

    // Search by clan text
    const clanHits = smartSearchPeople(samplePeople, 'ریگی');
    expect(clanHits.some((r) => r.person.id === 'm1')).toBe(true);

    // Search by subBranch text => includes 'تیره' reason
    const subHits = smartSearchPeople(samplePeople, 'کلانتر');
    expect(subHits).toHaveLength(1);
    expect(subHits[0].person.id).toBe('c1');
    expect(subHits[0].reasons).toContain('تیره');

    // Structured clan & subBranch filters
    const filtered = smartSearchPeople(samplePeople, '', {
      clan: 'طایفه ملازهی',
      subBranch: 'تیره کلانتر',
    });
    expect(filtered.map((r) => r.person.id)).toEqual(['c1']);
    expect(countActiveFilters({ clan: 'طایفه ملازهی', subBranch: 'تیره کلانتر' })).toBe(2);
  });

  it('preserves clan (_CLAN) and subBranch (_SUBB) across GEDCOM export/import round-trip', () => {
    const project = {
      id: 'proj-1',
      name: 'آزمایش طایفه',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      people: samplePeople,
      gallery: [],
      bookSettings: {} as FamilyProject['bookSettings'],
    } as FamilyProject;

    const ged = exportProjectToGedcom(project);
    expect(ged).toContain('1 _CLAN طایفه ملازهی');
    expect(ged).toContain('1 _SUBB تیره حاجی‌محمد');

    const imported = parseGedcomToPeople(ged);
    const karim = imported.people.find((p) => p.fullName.includes('کریم'));
    expect(karim?.clan).toBe('طایفه ملازهی');
    expect(karim?.subBranch).toBe('تیره حاجی‌محمد');
  });
});
