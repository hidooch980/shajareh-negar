import { Person } from '../types/family';
import { extractYear, persianCompare, toPersianDigits } from './persian';

export const MIN_MEMBER_SEARCH_CHARS = 3;

export function normalizePersianText(input: string): string {
  return (input || '')
    .replace(/[\u064A\u0649]/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u0640/g, '')
    .replace(/\u200C/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function findFather(person: Person, allPeople: Person[]): Person | undefined {
  return allPeople.find((p) => person.parentIds.includes(p.id) && p.gender === 'male');
}

export function filterPeopleByQuery(
  candidates: Person[],
  allPeople: Person[],
  query: string,
  minChars = MIN_MEMBER_SEARCH_CHARS
): { ready: boolean; matches: Person[]; normalizedQuery: string } {
  const normalizedQuery = normalizePersianText(query);
  if (normalizedQuery.length < minChars) return { ready: false, matches: [], normalizedQuery };
  const scored = candidates
    .map((p) => {
      const name = normalizePersianText(p.fullName);
      const fields = [name, normalizePersianText(p.nickname || ''), normalizePersianText(p.birthDate || ''), normalizePersianText(findFather(p, allPeople)?.fullName || '')];
      if (!fields.some((f) => f.includes(normalizedQuery))) return null;
      return { p, prefix: name.startsWith(normalizedQuery) };
    })
    .filter((x): x is { p: Person; prefix: boolean } => x !== null);
  scored.sort((a, b) => (a.prefix === b.prefix ? persianCompare(a.p.fullName, b.p.fullName) : a.prefix ? -1 : 1));
  return { ready: true, matches: scored.map((s) => s.p), normalizedQuery };
}

export function getPersonSublabel(person: Person, allPeople: Person[]): string {
  const parts: string[] = [];
  const father = findFather(person, allPeople);
  if (father) parts.push(`${person.gender === 'female' ? 'دختر' : 'فرزند'} ${father.fullName}`);
  const year = extractYear(person.birthDate);
  if (year) parts.push(`متولد ${toPersianDigits(year)}`);
  if (!parts.length && person.nickname) parts.push(person.nickname);
  return parts.join(' • ');
}
