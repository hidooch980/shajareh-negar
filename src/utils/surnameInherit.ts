import { Gender, Person } from '../types/family';
import { createBlankPerson } from './treeOps';

/** Surname of a person: explicit lastName, else the last word of a multi-word fullName. */
export function deriveLastName(person: Pick<Person, 'fullName' | 'lastName'> | undefined | null): string {
  if (!person) return '';
  const explicit = person.lastName?.trim();
  if (explicit) return explicit;
  const parts = (person.fullName ?? '').trim().split(/\s+/).filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 1] : '';
}

export function resolveFatherLastName(fatherId: string | undefined, people: Person[]): string {
  if (!fatherId) return '';
  return deriveLastName(people.find((p) => p.id === fatherId));
}

export function shouldAutoFillLastName(currentLastName: string, autoFilledLastName: string | null): boolean {
  const cur = currentLastName.trim();
  if (cur === '') return true;
  return autoFilledLastName !== null && cur === autoFilledLastName.trim();
}

/** Joins first name + surname into the stored fullName (no duplicate surname). */
export function composeFullName(firstName: string, lastName: string): string {
  const f = firstName.trim().replace(/\s+/g, ' ');
  const l = lastName.trim().replace(/\s+/g, ' ');
  if (!l) return f;
  if (!f) return l;
  if (f === l || f.endsWith(' ' + l)) return f;
  return f + ' ' + l;
}

/** Splits a stored fullName into first/last using an explicit or hinted surname. */
export function splitFullName(fullName: string, lastNameHint?: string): { firstName: string; lastName: string } {
  const full = fullName.trim().replace(/\s+/g, ' ');
  const hint = (lastNameHint ?? '').trim().replace(/\s+/g, ' ');
  if (hint && full.endsWith(' ' + hint)) {
    return { firstName: full.slice(0, full.length - hint.length - 1).trim(), lastName: hint };
  }
  return { firstName: full, lastName: '' };
}

export interface WizardChildDraft {
  name: string;
  gender: Gender;
  birthYear?: string;
}

/** Surname new children inherit from the parent being saved. */
export function childSurnameFor(parent: Person, people: Person[]): string {
  if (parent.gender === 'female') {
    const husband = parent.spouseIds
      .map((id) => people.find((p) => p.id === id))
      .find((p) => p && p.gender === 'male' && deriveLastName(p));
    if (husband) return deriveLastName(husband);
  }
  return deriveLastName(parent);
}

/** Creates the new children drafted in the wizard under the saved person (and their single spouse). */
export function appendWizardChildren(
  people: Person[],
  parentId: string,
  drafts: WizardChildDraft[]
): { people: Person[]; created: Person[] } {
  const parent = people.find((p) => p.id === parentId);
  const rows = drafts.filter((d) => d.name.trim());
  if (!parent || rows.length === 0) return { people, created: [] };
  const spouses = parent.spouseIds
    .map((id) => people.find((p) => p.id === id))
    .filter((p): p is Person => !!p && p.gender !== parent.gender);
  const other = spouses.length === 1 ? spouses[0] : undefined;
  const fatherId = parent.gender === 'male' ? parent.id : other?.id;
  const motherId = parent.gender === 'female' ? parent.id : other?.id;
  const surname = childSurnameFor(parent, people);
  const created = rows.map((d) =>
    createBlankPerson({
      fullName: composeFullName(d.name, surname),
      lastName: surname || undefined,
      gender: d.gender === 'female' ? 'female' : 'male',
      birthDate: d.birthYear?.trim() || undefined,
      isAlive: true,
      parentIds: [fatherId, motherId].filter((x): x is string => !!x),
    })
  );
  return { people: [...people, ...created], created };
}
