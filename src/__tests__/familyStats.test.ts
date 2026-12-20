import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import { computeFamilyStats } from '../utils/familyStats';

function makePerson(overrides: Partial<Person> & { id: string; fullName: string }): Person {
  return {
    gender: 'male',
    isAlive: true,
    parentIds: [],
    spouseIds: [],
    ...overrides,
  };
}

const REF_YEAR = { gregorian: 2026, jalali: 1405 };

describe('computeFamilyStats', () => {
  it('handles empty trees cleanly', () => {
    const stats = computeFamilyStats([], REF_YEAR);
    expect(stats.total).toBe(0);
    expect(stats.generationCount).toBe(0);
    expect(stats.oldestLiving).toBeNull();
    expect(stats.largestFamily).toBeNull();
    expect(stats.averageLifespan).toBeNull();
  });

  it('computes totals, generations, top names, top cities, and highlights accurately', () => {
    const people: Person[] = [
      makePerson({
        id: 'g1m',
        fullName: 'محمد ملازهی',
        gender: 'male',
        isAlive: false,
        birthDate: '1300',
        deathDate: '1380',
        birthPlace: 'هیدوچ',
        residence: 'هیدوچ',
        spouseIds: ['g1f'],
      }),
      makePerson({
        id: 'g1f',
        fullName: 'فاطمه کریمی',
        gender: 'female',
        isAlive: false,
        birthDate: '1305',
        deathDate: '1395',
        birthPlace: 'هیدوچ',
        residence: 'زاهدان',
        spouseIds: ['g1m'],
      }),
      makePerson({
        id: 'g2a',
        fullName: 'علی ملازهی',
        gender: 'male',
        isAlive: true,
        birthDate: '1335',
        birthPlace: 'هیدوچ',
        residence: 'زاهدان',
        parentIds: ['g1m', 'g1f'],
      }),
      makePerson({
        id: 'g2b',
        fullName: 'محمد حسینی',
        gender: 'male',
        isAlive: true,
        birthDate: '1340',
        birthPlace: 'سراوان',
        residence: 'تهران',
        parentIds: ['g1m', 'g1f'],
      }),
      makePerson({
        id: 'g2c',
        fullName: 'فاطمه ملازهی',
        gender: 'female',
        isAlive: true,
        birthDate: '1345',
        birthPlace: 'هیدوچ',
        residence: 'زاهدان',
        parentIds: ['g1m', 'g1f'],
      }),
      makePerson({
        id: 'g3a',
        fullName: 'رضا ملازهی',
        gender: 'male',
        isAlive: true,
        birthDate: '1370',
        birthPlace: 'زاهدان',
        residence: 'تهران',
        parentIds: ['g2a'],
      }),
    ];

    const stats = computeFamilyStats(people, REF_YEAR);
    expect(stats.total).toBe(6);
    expect(stats.livingCount).toBe(4);
    expect(stats.deceasedCount).toBe(2);
    expect(stats.maleCount).toBe(4);
    expect(stats.femaleCount).toBe(2);
    expect(stats.couplesCount).toBe(1);
    expect(stats.generationCount).toBe(3);
    expect(stats.generationBreakdown).toEqual([
      { generation: 1, count: 2 },
      { generation: 2, count: 3 },
      { generation: 3, count: 1 },
    ]);
    expect(stats.topMaleNames[0]).toEqual({ name: 'محمد', count: 2 });
    expect(stats.topFemaleNames[0]).toEqual({ name: 'فاطمه', count: 2 });
    expect(stats.topBirthPlaces[0]).toEqual({ city: 'هیدوچ', count: 4 });
    expect(stats.topResidences[0]).toEqual({ city: 'زاهدان', count: 3 });
    expect(stats.oldestLiving?.person.id).toBe('g2a');
    expect(stats.oldestLiving?.approxAge).toBe(70);
    expect(stats.largestFamily?.childCount).toBe(3);
    // Average lifespan: (80 + 90) / 2 = 85
    expect(stats.averageLifespan).toEqual({ years: 85, sampleSize: 2 });
    // Parents: g1m (3), g1f (3), g2a (1) => 7 / 3 = 2.3
    expect(stats.averageChildrenPerParent).toBe(2.3);
  });

  it('is cycle-safe when computing generations', () => {
    const a = makePerson({ id: 'a', fullName: 'الف', parentIds: ['b'] });
    const b = makePerson({ id: 'b', fullName: 'ب', parentIds: ['a'] });
    const stats = computeFamilyStats([a, b], REF_YEAR);
    expect(stats.total).toBe(2);
    expect(stats.generationCount).toBeGreaterThanOrEqual(1);
  });
});
