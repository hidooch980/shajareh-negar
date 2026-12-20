import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  buildPatronymicChain,
  countActiveFilters,
  extractUniqueCities,
  extractYearFromDate,
  levenshteinDistance,
  normalizePersianText,
  smartSearchPeople,
} from '../utils/smartSearch';

const samplePeople: Person[] = [
  {
    id: 'p1',
    fullName: 'کریم ملازهی',
    lastName: 'ملازهی',
    nickname: 'حاج کریم',
    gender: 'male',
    birthDate: '۱۳۱۰',
    birthPlace: 'هیدوچ',
    residence: 'هیدوچ',
    isAlive: false,
    deathDate: '۱۳۸۰',
    occupation: 'کشاورز',
    parentIds: [],
    spouseIds: ['p2'],
  },
  {
    id: 'p2',
    fullName: 'زهرا سارانی',
    lastName: 'سارانی',
    gender: 'female',
    birthDate: '۱۳۱۵',
    birthPlace: 'سراوان',
    residence: 'هیدوچ',
    isAlive: false,
    deathDate: '۱۳۹۲',
    parentIds: [],
    spouseIds: ['p1'],
  },
  {
    id: 'p3',
    fullName: 'محمد ملازهی',
    lastName: 'ملازهی',
    nickname: 'استاد محمد',
    gender: 'male',
    birthDate: '۱۳۴۰/۰۴/۱۲',
    birthPlace: 'هیدوچ',
    residence: 'زاهدان',
    isAlive: true,
    occupation: 'مهندس ساختمان',
    parentIds: ['p1', 'p2'],
    spouseIds: [],
  },
  {
    id: 'p4',
    fullName: 'احمد ملازهی',
    lastName: 'ملازهی',
    gender: 'male',
    birthDate: '1370',
    birthPlace: 'زاهدان',
    residence: 'تهران',
    isAlive: true,
    occupation: 'برنامه‌نویس',
    parentIds: ['p3'],
    spouseIds: [],
  },
  {
    id: 'p5',
    fullName: 'فاطمه ملازهی',
    lastName: 'ملازهی',
    gender: 'female',
    birthDate: '۱۳۷۵',
    birthPlace: 'زاهدان',
    residence: 'مشهد',
    isAlive: true,
    occupation: 'پزشک',
    parentIds: ['p3'],
    spouseIds: [],
  },
];

describe('smartSearch utilities', () => {
  it('normalizes Arabic/Persian characters, ZWNJ, diacritics, and digits', () => {
    expect(normalizePersianText('علي كریم‌زاده ۱۳۷۵')).toBe('علی کریم‌زاده 1375'.replace('\u200c', ''));
    expect(normalizePersianText('أحمد إسلامي آفتاب ٠١٢٣')).toBe('احمد اسلامی افتاب 0123');
    expect(normalizePersianText('فاطمة')).toBe('فاطمه');
  });

  it('extracts 4-digit years from Persian and ASCII date strings', () => {
    expect(extractYearFromDate('۱۳۴۰/۰۴/۱۲')).toBe(1340);
    expect(extractYearFromDate('1370')).toBe(1370);
    expect(extractYearFromDate('نامشخص')).toBeNull();
  });

  it('builds natural Persian patronymic lineage chain for males and females', () => {
    expect(buildPatronymicChain(samplePeople[3], samplePeople)).toBe('احمد پسر محمد پسر کریم');
    expect(buildPatronymicChain(samplePeople[4], samplePeople)).toBe('فاطمه دختر محمد پسر کریم');
    expect(buildPatronymicChain(samplePeople[0], samplePeople)).toBe('');
  });

  it('is cycle-safe in buildPatronymicChain when parentIds contain a cycle', () => {
    const cyclic: Person[] = [
      { id: 'a', fullName: 'علی', gender: 'male', isAlive: true, parentIds: ['b'], spouseIds: [] },
      { id: 'b', fullName: 'رضا', gender: 'male', isAlive: true, parentIds: ['a'], spouseIds: [] },
    ];
    expect(buildPatronymicChain(cyclic[0], cyclic)).toBe('علی پسر رضا');
  });

  it('supports multi-token patronymic search ("احمد محمد" and "احمد پسر محمد")', () => {
    const r1 = smartSearchPeople(samplePeople, 'احمد محمد');
    expect(r1.map((x) => x.person.id)).toContain('p4');
    expect(r1.find((x) => x.person.id === 'p4')?.reasons).toContain('نام پدر');

    const r2 = smartSearchPeople(samplePeople, 'احمد پسر محمد');
    expect(r2.map((x) => x.person.id)).toEqual(['p4']);
  });

  it('supports typo-tolerant fuzzy matching (Levenshtein <= 1 for tokens >= 4 chars)', () => {
    expect(levenshteinDistance('تهران', 'تهرن')).toBe(1);
    const fuzzyCity = smartSearchPeople(samplePeople, 'تهرن');
    expect(fuzzyCity.map((x) => x.person.id)).toEqual(['p4']);
    expect(fuzzyCity[0].reasons).toContain('تطابق تقریبی');

    const fuzzyJob = smartSearchPeople(samplePeople, 'کشورز');
    expect(fuzzyJob.map((x) => x.person.id)).toEqual(['p1']);
    expect(fuzzyJob[0].reasons).toContain('شغل');
    expect(fuzzyJob[0].reasons).toContain('تطابق تقریبی');
  });

  it('applies advanced filters: status, gender, city, and birth year range', () => {
    const livingFemales = smartSearchPeople(samplePeople, '', {
      status: 'living',
      gender: 'female',
    });
    expect(livingFemales.map((x) => x.person.id)).toEqual(['p5']);

    const deceased = smartSearchPeople(samplePeople, '', { status: 'deceased' });
    expect(deceased.map((x) => x.person.id).sort()).toEqual(['p1', 'p2']);

    const zahedan = smartSearchPeople(samplePeople, '', { city: 'زاهدان' });
    expect(zahedan.map((x) => x.person.id).sort()).toEqual(['p3', 'p4', 'p5']);

    const yearRange = smartSearchPeople(samplePeople, '', {
      birthYearFrom: '۱۳۳۰',
      birthYearTo: '۱۳۷۲',
    });
    expect(yearRange.map((x) => x.person.id).sort()).toEqual(['p3', 'p4']);
  });

  it('extracts sorted unique cities and counts active filters', () => {
    const cities = extractUniqueCities(samplePeople);
    expect(cities).toEqual(['تهران', 'زاهدان', 'سراوان', 'مشهد', 'هیدوچ']);
    expect(countActiveFilters({ status: 'living', gender: 'all', city: 'تهران', birthYearFrom: '1360' })).toBe(3);
  });
});
