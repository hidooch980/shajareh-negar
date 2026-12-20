import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  appendWizardChildren,
  composeFullName,
  deriveLastName,
  resolveFatherLastName,
  shouldAutoFillLastName,
  splitFullName,
} from '../utils/surnameInherit';
import { batchAddChildren } from '../utils/batchAdd';
import { parseGedcomToPeople } from '../utils/gedcom';
import { clampStep, nextStep, validateStep, WIZARD_STEP_COUNT } from '../utils/wizardSteps';

const mk = (p: Partial<Person> & { id: string; fullName: string }): Person => ({
  gender: 'male', isAlive: true, parentIds: [], spouseIds: [], ...p,
});
const fatherA = mk({ id: 'a', fullName: 'حسن ملازهی', lastName: 'ملازهی' });
const fatherB = mk({ id: 'b', fullName: 'کریم سپهری' });
const noSurname = mk({ id: 'n', fullName: 'حسن' });
const people = [fatherA, fatherB, noSurname];

describe('surname inheritance', () => {
  it('resolves father surname (explicit or derived) and handles missing', () => {
    expect(resolveFatherLastName('a', people)).toBe('ملازهی');
    expect(resolveFatherLastName('b', people)).toBe('سپهری');
    expect(resolveFatherLastName('n', people)).toBe('');
    expect(resolveFatherLastName('zzz', people)).toBe('');
    expect(resolveFatherLastName(undefined, people)).toBe('');
    expect(deriveLastName(null)).toBe('');
  });
  it('new child with pre-filled father gets surname; empty always fills', () => {
    expect(shouldAutoFillLastName('', null)).toBe(true);
    expect(shouldAutoFillLastName('   ', null)).toBe(true);
  });
  it('switching father after auto-fill updates; manual override is kept', () => {
    expect(shouldAutoFillLastName('ملازهی', 'ملازهی')).toBe(true);
    expect(shouldAutoFillLastName('ملازهی هیدوچ', 'ملازهی')).toBe(false);
  });
  it('existing person with surname is not overwritten', () => {
    expect(shouldAutoFillLastName('رضایی', null)).toBe(false);
  });
  it('composes and splits full names without duplication', () => {
    expect(composeFullName('علی', 'ملازهی')).toBe('علی ملازهی');
    expect(composeFullName('علی ملازهی', 'ملازهی')).toBe('علی ملازهی');
    expect(composeFullName('علی', '')).toBe('علی');
    expect(splitFullName('علی ملازهی', 'ملازهی')).toEqual({ firstName: 'علی', lastName: 'ملازهی' });
    expect(splitFullName('علی', 'ملازهی')).toEqual({ firstName: 'علی', lastName: '' });
  });
});

describe('wizard multi-child creation', () => {
  it('creates children under a father + single wife, inheriting surname, skipping empty rows', () => {
    const wife = mk({ id: 'w', fullName: 'زهرا', gender: 'female', spouseIds: ['a'] });
    const base = [{ ...fatherA, spouseIds: ['w'] }, wife];
    const res = appendWizardChildren(base, 'a', [
      { name: 'علی', gender: 'male', birthYear: '۱۴۰۰' },
      { name: '  ', gender: 'female' },
      { name: 'مریم', gender: 'female' },
    ]);
    expect(res.created).toHaveLength(2);
    expect(res.created[0].fullName).toBe('علی ملازهی');
    expect(res.created[0].birthDate).toBe('۱۴۰۰');
    expect(res.created[1].gender).toBe('female');
    for (const c of res.created) expect(c.parentIds.sort()).toEqual(['a', 'w']);
    expect(res.people).toHaveLength(4);
  });
  it('mother inherits husband surname for children', () => {
    const wife = mk({ id: 'w', fullName: 'زهرا احمدی', gender: 'female', spouseIds: ['a'] });
    const res = appendWizardChildren([{ ...fatherA, spouseIds: ['w'] }, wife], 'w', [{ name: 'سارا', gender: 'female' }]);
    expect(res.created[0].fullName).toBe('سارا ملازهی');
    expect(res.created[0].parentIds.sort()).toEqual(['a', 'w']);
  });
  it('no drafts is a no-op', () => {
    expect(appendWizardChildren(people, 'a', []).people).toBe(people);
  });
});

describe('batch add surname', () => {
  it('uses father surname, then explicit override', () => {
    expect(batchAddChildren(people, [{ fullName: 'علی', gender: 'male' }], { fatherId: 'a' }).created[0].fullName).toBe('علی ملازهی');
    expect(batchAddChildren(people, [{ fullName: 'علی', gender: 'male' }], { fatherId: 'a', surname: 'هیدوچی' }).created[0].fullName).toBe('علی هیدوچی');
    expect(batchAddChildren(people, [{ fullName: 'علی', gender: 'male' }], { fatherId: 'n', defaultSurname: 'پیش‌فرض' }).created[0].fullName).toBe('علی پیش‌فرض');
  });
});

describe('wizard steps', () => {
  it('validates name on step 1 and clamps', () => {
    expect(WIZARD_STEP_COUNT).toBe(5);
    expect(validateStep(0, '')).toBeTruthy();
    expect(validateStep(0, 'علی')).toBeNull();
    expect(nextStep(0, 1, '').step).toBe(0);
    expect(nextStep(0, 1, 'علی')).toEqual({ step: 1, error: null });
    expect(nextStep(3, 1, '').step).toBe(1);
    expect(clampStep(99)).toBe(4);
  });
});

describe('residence', () => {
  it('parses GEDCOM RESI/PLAC into residence', () => {
    const txt = ['0 HEAD', '0 @I1@ INDI', '1 NAME Ali /Mollazehi/', '1 SEX M', '1 RESI', '2 PLAC Hidooch', '0 TRLR'].join('\n');
    const res = parseGedcomToPeople(txt);
    expect(res.people[0].residence).toBe('Hidooch');
  });
});
