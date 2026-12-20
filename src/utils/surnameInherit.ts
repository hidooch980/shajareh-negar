import { Gender, MarriageRecord, MarriageStatus, Person } from '../types/family';
import { sanitizeMarriages, syncMarriagesBidirectional } from './marriages';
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

export function resolveFatherClan(
  fatherId: string | undefined,
  people: Person[]
): { clan: string; subBranch: string } {
  if (!fatherId) return { clan: '', subBranch: '' };
  const father = people.find((p) => p.id === fatherId);
  return {
    clan: father?.clan?.trim() ?? '',
    subBranch: father?.subBranch?.trim() ?? '',
  };
}

export function shouldAutoFillLastName(currentLastName: string, autoFilledLastName: string | null): boolean {
  const cur = currentLastName.trim();
  if (cur === '') return true;
  return autoFilledLastName !== null && cur === autoFilledLastName.trim();
}

export const shouldAutoFillField = shouldAutoFillLastName;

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

export interface WizardSpouseDraft {
  key?: string;
  firstName: string;
  lastName?: string;
  gender: Gender;
  birthYear?: string;
  isAlive?: boolean;
  deathYear?: string;
  marriageStatus?: MarriageStatus;
  marriageDate?: string;
  endDate?: string;
}

export interface WizardChildDraft {
  name: string;
  gender: Gender;
  birthYear?: string;
  /** Existing spouse personId, draft spouse key ('draft:...'), or '__none__' */
  otherParentKey?: string;
}

/** Surname new children inherit from the parent being saved (including newly drafted husband). */
export function childSurnameFor(
  parent: Person,
  people: Person[],
  draftSpouses: WizardSpouseDraft[] = []
): string {
  if (parent.gender === 'female') {
    const husband = parent.spouseIds
      .map((id) => people.find((p) => p.id === id))
      .find((p) => p && p.gender === 'male' && deriveLastName(p));
    if (husband) return deriveLastName(husband);
    const draftHusband = draftSpouses.find(
      (s) =>
        s.firstName.trim() &&
        s.gender === 'male' &&
        deriveLastName({ fullName: composeFullName(s.firstName, s.lastName ?? ''), lastName: s.lastName })
    );
    if (draftHusband) {
      return deriveLastName({
        fullName: composeFullName(draftHusband.firstName, draftHusband.lastName ?? ''),
        lastName: draftHusband.lastName,
      });
    }
  }
  return deriveLastName(parent);
}

/**
 * Creates new spouses drafted in the wizard, links spouseIds bidirectionally,
 * saves deceased/widowed/divorced status, and syncs marriage records on both sides.
 */
export function appendWizardSpouses(
  people: Person[],
  personId: string,
  drafts: WizardSpouseDraft[]
): { people: Person[]; created: Person[]; draftKeyToId: Record<string, string> } {
  const target = people.find((p) => p.id === personId);
  const rows = drafts.filter((d) => d.firstName.trim());
  if (!target || rows.length === 0) return { people, created: [], draftKeyToId: {} };

  const draftKeyToId: Record<string, string> = {};
  const newTargetMarriages: MarriageRecord[] = [...(target.marriages ?? [])];

  const created = rows.map((d) => {
    const cleanLast = d.lastName?.trim() || undefined;
    const fullName = composeFullName(d.firstName, cleanLast ?? '');
    const isAlive = d.isAlive ?? true;
    const deathDate = !isAlive ? d.deathYear?.trim() || undefined : undefined;
    const status: MarriageStatus =
      d.marriageStatus ?? (!isAlive ? 'widowed' : 'married');
    const marriageDate = d.marriageDate?.trim() || undefined;
    const endDate =
      status === 'married'
        ? undefined
        : d.endDate?.trim() || (!isAlive ? deathDate : undefined) || undefined;

    const spouseRecord: MarriageRecord = {
      spouseId: target.id,
      status,
      ...(marriageDate ? { marriageDate } : {}),
      ...(endDate ? { endDate } : {}),
    };

    const person = createBlankPerson({
      fullName,
      lastName: cleanLast || deriveLastName({ fullName, lastName: cleanLast }) || undefined,
      gender: d.gender === 'female' ? 'female' : 'male',
      birthDate: d.birthYear?.trim() || undefined,
      isAlive,
      deathDate,
      spouseIds: [target.id],
      marriages: [spouseRecord],
    });

    if (d.key) {
      draftKeyToId[d.key] = person.id;
      draftKeyToId[`draft:${d.key}`] = person.id;
    }

    newTargetMarriages.push({
      spouseId: person.id,
      status,
      ...(marriageDate ? { marriageDate } : {}),
      ...(endDate ? { endDate } : {}),
    });

    return person;
  });

  const createdIds = created.map((c) => c.id);
  const nextPeople = people.map((p) =>
    p.id === target.id
      ? {
          ...p,
          spouseIds: [...new Set([...p.spouseIds, ...createdIds])],
          marriages: sanitizeMarriages(newTargetMarriages, [...p.spouseIds, ...createdIds]),
        }
      : p
  );

  const synced = syncMarriagesBidirectional(
    [...nextPeople, ...created],
    target.id,
    newTargetMarriages
  );

  return { people: synced, created, draftKeyToId };
}

/**
 * Creates the new children drafted in the wizard under the saved person.
 * Supports per-child spouse selection (for multiple marriages) and accurate
 * father-surname inheritance when a mother has multiple husbands.
 */
export function appendWizardChildren(
  people: Person[],
  parentId: string,
  drafts: WizardChildDraft[],
  draftKeyToId: Record<string, string> = {}
): { people: Person[]; created: Person[] } {
  const parent = people.find((p) => p.id === parentId);
  const rows = drafts.filter((d) => d.name.trim());
  if (!parent || rows.length === 0) return { people, created: [] };

  const oppositeSpouses = parent.spouseIds
    .map((id) => people.find((p) => p.id === id))
    .filter((p): p is Person => !!p && p.gender !== parent.gender);
  const defaultOther = oppositeSpouses.length === 1 ? oppositeSpouses[0] : undefined;

  const created = rows.map((d) => {
    let other: Person | undefined = defaultOther;
    if (d.otherParentKey) {
      if (d.otherParentKey === '__none__') {
        other = undefined;
      } else {
        const resolvedId = draftKeyToId[d.otherParentKey] ?? d.otherParentKey;
        const found = people.find((p) => p.id === resolvedId && p.id !== parent.id);
        if (found) other = found;
      }
    }

    const father =
      parent.gender === 'male'
        ? parent
        : other?.gender === 'male'
          ? other
          : undefined;
    const mother =
      parent.gender === 'female'
        ? parent
        : other?.gender === 'female'
          ? other
          : undefined;

    const parentIds = [father?.id, mother?.id].filter((x): x is string => !!x);
    if (!parentIds.includes(parent.id)) parentIds.unshift(parent.id);
    if (other && !parentIds.includes(other.id) && parentIds.length < 2) {
      parentIds.push(other.id);
    }

    // Father's surname takes precedence (even when mother has multiple husbands!)
    const surname =
      (father ? deriveLastName(father) : '') ||
      childSurnameFor(parent, people);

    const inheritedClan = father?.clan?.trim() || parent.clan?.trim() || undefined;
    const inheritedSubBranch = father?.subBranch?.trim() || parent.subBranch?.trim() || undefined;

    return createBlankPerson({
      fullName: composeFullName(d.name, surname),
      lastName: surname || undefined,
      clan: inheritedClan,
      subBranch: inheritedSubBranch,
      gender: d.gender === 'female' ? 'female' : 'male',
      birthDate: d.birthYear?.trim() || undefined,
      isAlive: true,
      parentIds,
    });
  });

  return { people: [...people, ...created], created };
}
