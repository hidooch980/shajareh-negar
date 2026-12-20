import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  buildGeographyReport,
  buildHourglassReport,
  buildLineageReport,
  buildRosterReport,
} from '../utils/reportGenerators';

function makePerson(overrides: Partial<Person> & { id: string; fullName: string }): Person {
  return {
    gender: 'male',
    isAlive: true,
    parentIds: [],
    spouseIds: [],
    ...overrides,
  };
}

const sampleTree: Person[] = [
  makePerson({
    id: 'gp1',
    fullName: 'حاج محمد ملازهی',
    isAlive: false,
    birthDate: '1300',
    deathDate: '1375',
    birthPlace: 'هیدوچ',
    residence: 'هیدوچ',
    spouseIds: ['gm1'],
  }),
  makePerson({
    id: 'gm1',
    fullName: 'فاطمه ملازهی',
    gender: 'female',
    isAlive: false,
    birthDate: '1305',
    deathDate: '1382',
    birthPlace: 'هیدوچ',
    spouseIds: ['gp1'],
  }),
  makePerson({
    id: 'f1',
    fullName: 'علی ملازهی',
    isAlive: true,
    birthDate: '1335',
    birthPlace: 'هیدوچ',
    residence: 'زاهدان',
    occupation: 'کشاورز',
    parentIds: ['gp1', 'gm1'],
    spouseIds: ['m1', 'm2'],
    marriages: [
      { spouseId: 'm1', status: 'widowed', marriageDate: '1358', endDate: '1395' },
      { spouseId: 'm2', status: 'married', marriageDate: '1397' },
    ],
  }),
  makePerson({
    id: 'm1',
    fullName: 'زهرا بلوچ',
    gender: 'female',
    isAlive: false,
    birthDate: '1340',
    deathDate: '1395',
    birthPlace: 'سراوان',
    spouseIds: ['f1'],
  }),
  makePerson({
    id: 'm2',
    fullName: 'مریم ریگی',
    gender: 'female',
    isAlive: true,
    birthDate: '1350',
    birthPlace: 'زاهدان',
    residence: 'زاهدان',
    spouseIds: ['f1'],
  }),
  makePerson({
    id: 'c1',
    fullName: 'حسن ملازهی',
    isAlive: true,
    birthDate: '1360',
    birthPlace: 'زاهدان',
    residence: 'تهران',
    occupation: 'مهندس',
    parentIds: ['f1', 'm1'],
    spouseIds: [],
  }),
  makePerson({
    id: 'c2',
    fullName: 'سارا ملازهی',
    gender: 'female',
    isAlive: true,
    birthDate: '1365',
    birthPlace: 'زاهدان',
    residence: 'تهران',
    parentIds: ['f1', 'm1'],
    spouseIds: [],
  }),
  makePerson({
    id: 'gc1',
    fullName: 'آرش ملازهی',
    isAlive: true,
    birthDate: '1390',
    birthPlace: 'تهران',
    residence: 'تهران',
    parentIds: ['c1'],
    spouseIds: [],
  }),
];

describe('reportGenerators — v9.2.0 Multi-Type Genealogy Reports', () => {
  describe('buildHourglassReport', () => {
    it('returns null when focusPersonId is not found', () => {
      expect(buildHourglassReport(sampleTree, 'missing-id')).toBeNull();
    });

    it('builds multi-generation ancestors and descendants around the focus person', () => {
      const report = buildHourglassReport(sampleTree, 'f1', 4, 4);
      expect(report).not.toBeNull();
      expect(report!.focusPerson.id).toBe('f1');
      expect(report!.focusSpouses).toHaveLength(2);
      expect(report!.focusSpouses[0].ordinalLabel).toBe('همسر اول');
      expect(report!.focusSpouses[0].statusBadge).toBe('مرحوم');
      expect(report!.focusSpouses[1].ordinalLabel).toBe('همسر دوم');

      // Ancestors: Level 1 should be gp1 and gm1
      expect(report!.ancestorsByLevel).toHaveLength(1);
      expect(report!.ancestorsByLevel[0].members.map((m) => m.person.id).sort()).toEqual(['gm1', 'gp1']);
      expect(report!.totalAncestors).toBe(2);

      // Descendants: Level 1 = c1, c2; Level 2 = gc1
      expect(report!.descendantsByLevel).toHaveLength(2);
      expect(report!.descendantsByLevel[0].members.map((m) => m.person.id).sort()).toEqual(['c1', 'c2']);
      expect(report!.descendantsByLevel[1].members.map((m) => m.person.id)).toEqual(['gc1']);
      expect(report!.totalDescendants).toBe(3);
    });

    it('handles cyclic parent-child references safely without infinite loops', () => {
      const cyclic: Person[] = [
        makePerson({ id: 'a', fullName: 'الف', parentIds: ['b'] }),
        makePerson({ id: 'b', fullName: 'ب', parentIds: ['a'] }),
      ];
      const report = buildHourglassReport(cyclic, 'a', 6, 6);
      expect(report).not.toBeNull();
      expect(report!.totalAncestors).toBe(1);
      expect(report!.totalDescendants).toBe(1);
    });
  });

  describe('buildLineageReport', () => {
    it('builds full tree outline from root ancestors with depth and ordinal paths', () => {
      const report = buildLineageReport(sampleTree);
      expect(report.rootPerson).toBeNull();
      expect(report.rows[0].person.id).toBe('gp1');
      expect(report.rows[0].depth).toBe(0);
      expect(report.rows[0].ordinalPath).toBe('1');

      const f1Row = report.rows.find((r) => r.person.id === 'f1');
      expect(f1Row?.depth).toBe(1);
      expect(f1Row?.ordinalPath).toBe('1.1');
      expect(f1Row?.spouses).toHaveLength(2);

      const gc1Row = report.rows.find((r) => r.person.id === 'gc1');
      expect(gc1Row?.depth).toBe(3);
      expect(report.maxDepth).toBe(3);
    });

    it('builds a rooted branch outline when focusPersonId is supplied', () => {
      const report = buildLineageReport(sampleTree, 'c1');
      expect(report.rootPerson?.id).toBe('c1');
      expect(report.rows.map((r) => r.person.id)).toEqual(['c1', 'gc1']);
      expect(report.rows[0].depth).toBe(0);
      expect(report.rows[1].depth).toBe(1);
      expect(report.rows[1].ordinalPath).toBe('1.1');
    });
  });

  describe('buildGeographyReport', () => {
    it('groups and sorts members by residence and birthPlace descending by count', () => {
      const report = buildGeographyReport(sampleTree);
      expect(report.totalPeople).toBe(sampleTree.length);

      // Residences: تهران (3: c1, c2, gc1), زاهدان (2: f1, m2), هیدوچ (1: gp1); gm1 & m1 unknown (2)
      expect(report.byResidence.map((g) => [g.place, g.count])).toEqual([
        ['تهران', 3],
        ['زاهدان', 2],
        ['هیدوچ', 1],
      ]);
      expect(report.unknownResidenceCount).toBe(2);

      // BirthPlaces: هیدوچ (3: gp1, gm1, f1), زاهدان (3: m2, c1, c2), تهران (1: gc1), سراوان (1: m1)
      expect(report.byBirthPlace[0].count).toBe(3);
      expect(report.byBirthPlace[1].count).toBe(3);
      expect(report.unknownBirthPlaceCount).toBe(0);
    });
  });

  describe('buildRosterReport', () => {
    it('splits living and deceased members accurately with patronymic chains', () => {
      const report = buildRosterReport(sampleTree);
      expect(report.totalPeople).toBe(8);
      expect(report.deceasedCount).toBe(3);
      expect(report.livingCount).toBe(5);
      expect(report.deceased.map((d) => d.person.id).sort()).toEqual(['gm1', 'gp1', 'm1']);
      expect(report.living.map((l) => l.person.id).sort()).toEqual(['c1', 'c2', 'f1', 'gc1', 'm2']);

      const c1Entry = report.living.find((l) => l.person.id === 'c1');
      expect(c1Entry?.residence).toBe('تهران');
      expect(c1Entry?.occupation).toBe('مهندس');
      expect(c1Entry?.patronymicChain).toContain('علی');
    });
  });
});
