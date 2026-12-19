import { describe, it, expect } from 'vitest';
import { filterPeopleByQuery, normalizePersianText, getPersonSublabel, MIN_MEMBER_SEARCH_CHARS } from '../utils/personSearch';
import { Person } from '../types/family';

const mk = (id: string, fullName: string, extra: Partial<Person> = {}): Person => ({
  id, fullName, gender: 'male', isAlive: true, parentIds: [], spouseIds: [], ...extra,
});
const father = mk('f', 'کریم ملازهی', { birthDate: '1320/01/01' });
const people = [
  father,
  mk('a', 'علی ملازهی', { parentIds: ['f'], birthDate: '1350/02/02' }),
  mk('b', 'محمدعلی رضایی', { nickname: 'حاجی' }),
  mk('c', 'یاسر کاظمی'),
  mk('d', 'زهرا\u200Cسادات نوری', { gender: 'female' }),
];

describe('personSearch', () => {
  it('min chars is 3', () => expect(MIN_MEMBER_SEARCH_CHARS).toBe(3));
  it('not ready under 3 chars', () => {
    for (const q of ['', 'ع', 'عل', '  عل  ']) {
      const r = filterPeopleByQuery(people, people, q);
      expect(r.ready).toBe(false);
      expect(r.matches).toEqual([]);
    }
  });
  it('ready at 3+ chars', () => {
    const r = filterPeopleByQuery(people, people, 'علی');
    expect(r.ready).toBe(true);
    expect(r.matches.map((p) => p.id)).toEqual(['a', 'b']);
  });
  it('normalizes Arabic yeh/kaf and ZWNJ', () => {
    expect(normalizePersianText('علي')).toBe('علی');
    expect(filterPeopleByQuery(people, people, 'ياسر').matches[0].id).toBe('c');
    expect(filterPeopleByQuery(people, people, 'كاظمي').matches[0].id).toBe('c');
    expect(filterPeopleByQuery(people, people, 'زهرا سادات').matches[0].id).toBe('d');
    expect(normalizePersianText('عَلـی')).toBe('علی');
  });
  it('matches nickname and father name, prefix first', () => {
    expect(filterPeopleByQuery(people, people, 'حاجی').matches[0].id).toBe('b');
    expect(filterPeopleByQuery(people, people, 'کریم').matches.map((p) => p.id)).toEqual(['f', 'a']);
  });
  it('sublabel shows father and year', () => {
    expect(getPersonSublabel(people[1], people)).toContain('کریم ملازهی');
    expect(getPersonSublabel(people[1], people)).toContain('۱۳۵۰');
  });
});
