import { Gender, Person } from '../types/family';
import { createBlankPerson } from './treeOps';
import { composeFullName, resolveFatherLastName } from './surnameInherit';

export interface BatchChildRow {
  fullName: string;
  gender: Gender;
  birthDate?: string;
}

export interface BatchAddChildrenOptions {
  fatherId?: string | null;
  motherId?: string | null;
  linkParentsAsSpouses?: boolean;
  /** Surname for all rows; defaults to the selected father's surname. */
  surname?: string;
  /** Fallback (e.g. project default surname) when father has none. */
  defaultSurname?: string;
}

export interface BatchAddChildrenResult {
  people: Person[];
  created: Person[];
}

/**
 * Adds multiple children (or standalone members when no parent is selected)
 * in a single immutable operation.
 *
 * - Skips rows whose trimmed fullName is empty.
 * - Links each created person to valid selected fatherId / motherId.
 * - When both fatherId and motherId are provided and linkParentsAsSpouses !== false,
 *   symmetrically links them as spouses if not already linked.
 */
export function batchAddChildren(
  people: Person[],
  rows: BatchChildRow[],
  options: BatchAddChildrenOptions = {}
): BatchAddChildrenResult {
  const byId = new Map(people.map((p) => [p.id, p]));
  const fatherId = options.fatherId && byId.has(options.fatherId) ? options.fatherId : null;
  const motherId =
    options.motherId && byId.has(options.motherId) && options.motherId !== fatherId
      ? options.motherId
      : null;

  const parentIds: string[] = [];
  if (fatherId) parentIds.push(fatherId);
  if (motherId) parentIds.push(motherId);

  const surname = (options.surname?.trim() || (fatherId ? resolveFatherLastName(fatherId, people) : '') || options.defaultSurname?.trim() || '');
  const created: Person[] = [];
  for (const row of rows) {
    const trimmedName = row.fullName.trim();
    if (!trimmedName) continue;
    const birthDate = row.birthDate?.trim() || undefined;
    created.push(
      createBlankPerson({
        fullName: composeFullName(trimmedName, surname),
        lastName: surname || undefined,
        gender: row.gender === 'female' ? 'female' : 'male',
        birthDate,
        parentIds: [...parentIds],
      })
    );
  }

  if (created.length === 0) {
    return { people, created: [] };
  }

  let nextPeople = people;
  if (fatherId && motherId && options.linkParentsAsSpouses !== false) {
    nextPeople = people.map((p) => {
      if (p.id === fatherId && !p.spouseIds.includes(motherId)) {
        return { ...p, spouseIds: [...p.spouseIds, motherId] };
      }
      if (p.id === motherId && !p.spouseIds.includes(fatherId)) {
        return { ...p, spouseIds: [...p.spouseIds, fatherId] };
      }
      return p;
    });
  }

  return {
    people: [...nextPeople, ...created],
    created,
  };
}
