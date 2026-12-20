import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  GAZETTEER,
  buildFamilyGeoMigration,
  normalizePlaceName,
  resolvePlace,
} from '../utils/geoMigration';

function makePerson(overrides: Partial<Person> & { id: string; fullName: string }): Person {
  return {
    gender: 'male',
    isAlive: true,
    parentIds: [],
    spouseIds: [],
    ...overrides,
  };
}

describe('geoMigration — Offline Gazetteer & Family Migration Engine (v9.5.0)', () => {
  it('normalizes Persian/Arabic place strings and strips administrative prefixes', () => {
    expect(normalizePlaceName('شهر هیدوچ')).toBe('هیدوچ');
    expect(normalizePlaceName('شهرستان سراوان')).toBe('سراوان');
    expect(normalizePlaceName('روستای کهن‌شهر')).toBe('کهنشهر');
    expect(normalizePlaceName('  استان تهران  ')).toBe('تهران');
    expect(normalizePlaceName('')).toBe('');
  });

  it('resolves Sistan & Baluchestan towns, Iranian capitals, and diaspora hubs offline', () => {
    expect(resolvePlace('هیدوچ')?.id).toBe('hidooch');
    expect(resolvePlace('Hidooch')?.id).toBe('hidooch');
    expect(resolvePlace('شهر هیدوچ، سیستان و بلوچستان')?.id).toBe('hidooch');
    expect(resolvePlace('سیب و سوران')?.id).toBe('sib-soran');
    expect(resolvePlace('سوران')?.id).toBe('sib-soran');
    expect(resolvePlace('سراوان')?.id).toBe('saravan');
    expect(resolvePlace('زاهدان')?.id).toBe('zahedan');
    expect(resolvePlace('خاش')?.id).toBe('khash');
    expect(resolvePlace('ایرانشهر')?.id).toBe('iranshahr');
    expect(resolvePlace('چابهار')?.id).toBe('chabahar');
    expect(resolvePlace('کنارک')?.id).toBe('konarak');
    expect(resolvePlace('نیک‌شهر')?.id).toBe('nikshahr');
    expect(resolvePlace('قصرقند')?.id).toBe('qasrqand');
    expect(resolvePlace('تهران - ایران')?.id).toBe('tehran');
    expect(resolvePlace('مشهد مقدس')?.id).toBe('mashhad');
    expect(resolvePlace('کرمانشاه')?.id).toBe('kermanshah');
    expect(resolvePlace('کرمان')?.id).toBe('kerman');
    expect(resolvePlace('دبی، امارات')?.id).toBe('dubai');
    expect(resolvePlace('مسقط')?.id).toBe('muscat');
    expect(resolvePlace('تورنتو')?.id).toBe('toronto');
    expect(resolvePlace('لندن')?.id).toBe('london');

    // Gazetteer has rich coverage (>= 70 places)
    expect(GAZETTEER.length).toBeGreaterThanOrEqual(70);
  });

  it('computes personal migration flows (birthPlace -> residence) and inter-generational flows (parent -> child)', () => {
    const grandfather = makePerson({
      id: 'p1',
      fullName: 'حاج محمد ملازهی',
      birthPlace: 'شهر هیدوچ، سیستان و بلوچستان',
      residence: 'هیدوچ',
      clan: 'ملازهی',
    });
    const father = makePerson({
      id: 'p2',
      fullName: 'احمد ملازهی',
      birthPlace: 'هیدوچ',
      residence: 'زاهدان',
      parentIds: ['p1'],
      clan: 'ملازهی',
    });
    const son = makePerson({
      id: 'p3',
      fullName: 'علی ملازهی',
      birthPlace: 'زاهدان',
      residence: 'تهران - ایران',
      parentIds: ['p2'],
      clan: 'ملازهی',
    });
    const daughter = makePerson({
      id: 'p4',
      fullName: 'مریم ملازهی',
      gender: 'female',
      birthPlace: 'زاهدان',
      residence: 'دبی',
      parentIds: ['p2'],
      clan: 'ملازهی',
    });
    const uncle = makePerson({
      id: 'p5',
      fullName: 'کریم ملازهی',
      birthPlace: 'هیدوچ',
      residence: 'تهران',
      parentIds: ['p1'],
      clan: 'ملازهی',
    });

    const result = buildFamilyGeoMigration([grandfather, father, son, daughter, uncle]);

    expect(result.stats.totalPeople).toBe(5);
    expect(result.stats.totalMappedPeople).toBe(5);
    expect(result.stats.uniqueCitiesCount).toBe(4); // هیدوچ, زاهدان, تهران, دبی
    expect(result.stats.hasDiasporaCities).toBe(true);
    expect(result.stats.topOriginCity?.id).toBe('hidooch');
    expect(result.stats.topOriginCity?.count).toBe(3);
    expect(result.stats.topResidenceCity?.id).toBe('tehran');
    expect(result.stats.topResidenceCity?.count).toBe(2);

    // Personal migrations: father (hidooch->zahedan), son (zahedan->tehran), daughter (zahedan->dubai), uncle (hidooch->tehran)
    const personalFlows = result.migrationFlows.filter((f) => f.type === 'personal');
    expect(personalFlows).toHaveLength(4);
    expect(personalFlows.find((f) => f.fromId === 'hidooch' && f.toId === 'zahedan')?.count).toBe(1);
    expect(personalFlows.find((f) => f.fromId === 'zahedan' && f.toId === 'tehran')?.count).toBe(1);
    expect(personalFlows.find((f) => f.fromId === 'zahedan' && f.toId === 'dubai')?.count).toBe(1);

    // Inter-generational migration: father (born hidooch) -> son & daughter (born zahedan) => count 2
    const genFlows = result.migrationFlows.filter((f) => f.type === 'generational');
    expect(genFlows).toHaveLength(1);
    expect(genFlows[0].fromId).toBe('hidooch');
    expect(genFlows[0].toId).toBe('zahedan');
    expect(genFlows[0].count).toBe(2);

    // Multi-generation hub check
    const hidoochNode = result.cityNodes.find((n) => n.id === 'hidooch');
    expect(hidoochNode?.generations).toEqual([1, 2]);
  });

  it('preserves unmapped custom places without dropping any member', () => {
    const p1 = makePerson({
      id: 'u1',
      fullName: 'رضا کریمی',
      birthPlace: 'روستای ناشناخته کوهسار',
      residence: 'سراوان',
    });
    const p2 = makePerson({
      id: 'u2',
      fullName: 'سارا کریمی',
      gender: 'female',
      birthPlace: 'روستای ناشناخته کوهسار',
      residence: 'آبادی خیالی بهارستان',
    });

    const result = buildFamilyGeoMigration([p1, p2]);

    expect(result.stats.totalMappedPeople).toBe(1); // p1 mapped via residence سراوان
    expect(result.cityNodes.find((n) => n.id === 'saravan')?.residenceCount).toBe(1);
    expect(result.unmappedPlaces).toHaveLength(2);

    const kuhsar = result.unmappedPlaces.find((u) => u.name === 'روستای ناشناخته کوهسار');
    expect(kuhsar?.count).toBe(2);
    expect(kuhsar?.roles.birth).toBe(2);

    const baharestan = result.unmappedPlaces.find((u) => u.name === 'آبادی خیالی بهارستان');
    expect(baharestan?.count).toBe(1);
    expect(baharestan?.roles.residence).toBe(1);
  });

  it('supports filtering by generation and clan while preserving available facets', () => {
    const people: Person[] = [
      makePerson({
        id: 'g1',
        fullName: 'پدربزرگ',
        birthPlace: 'هیدوچ',
        residence: 'هیدوچ',
        clan: 'ملازهی',
      }),
      makePerson({
        id: 'g2',
        fullName: 'پدر',
        birthPlace: 'هیدوچ',
        residence: 'زاهدان',
        parentIds: ['g1'],
        clan: 'ملازهی',
      }),
      makePerson({
        id: 'g3',
        fullName: 'نوه',
        birthPlace: 'تهران',
        residence: 'مشهد',
        parentIds: ['g2'],
        clan: 'ملازهی',
      }),
      makePerson({
        id: 'c2',
        fullName: 'دوست طایفه دیگر',
        birthPlace: 'شیراز',
        residence: 'اصفهان',
        clan: 'بارکزهی',
      }),
    ];

    const byGen3 = buildFamilyGeoMigration(people, { generation: 3 });
    expect(byGen3.stats.totalPeople).toBe(1);
    expect(byGen3.availableGenerations).toEqual([1, 2, 3]);
    expect(byGen3.availableClans).toContain('ملازهی');
    expect(byGen3.availableClans).toContain('بارکزهی');
    expect(byGen3.cityNodes.find((n) => n.id === 'tehran')?.bornCount).toBe(1);
    expect(byGen3.cityNodes.find((n) => n.id === 'mashhad')?.residenceCount).toBe(1);

    const byClan = buildFamilyGeoMigration(people, { clan: 'بارکزهی' });
    expect(byClan.stats.totalPeople).toBe(1);
    expect(byClan.stats.uniqueCitiesCount).toBe(2);
    expect(byClan.cityNodes.map((n) => n.id).sort()).toEqual(['isfahan', 'shiraz']);
  });
});
