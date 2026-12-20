import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  analyzeTreeConsistency,
  diffYears,
  parseYearInfo,
} from '../utils/consistencyChecker';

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

describe('parseYearInfo & diffYears', () => {
  it('normalizes Persian and Arabic digits and detects Jalali vs Gregorian calendars', () => {
    expect(parseYearInfo('۱۳۴۵/۰۲/۱۰')).toEqual({
      year: 1345,
      calendar: 'jalali',
      approxGregorianYear: 1966,
    });
    expect(parseYearInfo('١٩٨٥-٠٥-١٢')).toEqual({
      year: 1985,
      calendar: 'gregorian',
      approxGregorianYear: 1985,
    });
    expect(parseYearInfo('متولد 1390')).toEqual({
      year: 1390,
      calendar: 'jalali',
      approxGregorianYear: 2011,
    });
    expect(parseYearInfo('نامشخص')).toBeNull();
    expect(parseYearInfo('0999')).toBeNull();
  });

  it('compares years accurately both within the same calendar and across Jalali/Gregorian', () => {
    const j1350 = parseYearInfo('1350')!;
    const j1380 = parseYearInfo('1380')!;
    const g2001 = parseYearInfo('2001')!;
    expect(diffYears(j1380, j1350)).toBe(30);
    expect(diffYears(g2001, j1350)).toBe(30);
  });
});

describe('analyzeTreeConsistency', () => {
  it('returns 100 health score and zero issues for an empty or clean tree', () => {
    expect(analyzeTreeConsistency([], REF_YEAR).healthScore).toBe(100);

    const father = makePerson({ id: 'p1', fullName: 'محمد ملازهی', birthDate: '1335', spouseIds: ['p2'] });
    const mother = makePerson({ id: 'p2', fullName: 'فاطمه کریمی', gender: 'female', birthDate: '1340', spouseIds: ['p1'] });
    const child = makePerson({ id: 'p3', fullName: 'احمد ملازهی', birthDate: '1365', parentIds: ['p1', 'p2'] });

    const report = analyzeTreeConsistency([father, mother, child], REF_YEAR);
    expect(report.issues).toHaveLength(0);
    expect(report.healthScore).toBe(100);
  });

  it('detects exact and near-duplicate members once per pair', () => {
    const father = makePerson({ id: 'f1', fullName: 'کریم ملازهی', birthDate: '1320' });
    const a = makePerson({ id: 'p1', fullName: 'علی ملازهی', birthDate: '1355', parentIds: ['f1'] });
    const b = makePerson({ id: 'p2', fullName: 'علي ملازهی', birthDate: '1355', parentIds: ['f1'] }); // Arabic yeh exact match
    const c = makePerson({ id: 'p3', fullName: 'محمد رضا ملازهی', birthDate: '1360', parentIds: ['f1'] });
    const d = makePerson({ id: 'p4', fullName: 'محمدرضا ملازهی', birthDate: '1360', parentIds: ['f1'] }); // close name + same father

    const report = analyzeTreeConsistency([father, a, b, c, d], REF_YEAR);
    const dups = report.issues.filter((i) => i.category === 'duplicate');
    expect(dups).toHaveLength(2);
    expect(dups.every((i) => i.severity === 'warning')).toBe(true);
  });

  it('detects impossible dates: death before birth, alive with deathDate, age > 120, child before parent, young parent', () => {
    const ancient = makePerson({ id: 'p1', fullName: 'رستم کهن', birthDate: '1270', isAlive: true, spouseIds: ['p2'] });
    const aliveDead = makePerson({ id: 'p2', fullName: 'زهرا سادات', gender: 'female', birthDate: '1350', deathDate: '1400', isAlive: true, spouseIds: ['p1'] });
    const badDeath = makePerson({ id: 'p3', fullName: 'حسن رحیمی', birthDate: '1370', deathDate: '1360', isAlive: false, parentIds: ['p1'] });
    const youngParent = makePerson({ id: 'p4', fullName: 'سعید کریمی', birthDate: '1370', parentIds: ['p1'] });
    const childBefore = makePerson({ id: 'p5', fullName: 'رضا کریمی', birthDate: '1369', parentIds: ['p4'] });
    const childTooSoon = makePerson({ id: 'p6', fullName: 'مریم کریمی', gender: 'female', birthDate: '1379', parentIds: ['p4'] });

    const report = analyzeTreeConsistency([ancient, aliveDead, badDeath, youngParent, childBefore, childTooSoon], REF_YEAR);
    const dateIds = report.issues.filter((i) => i.category === 'dates').map((i) => i.id);
    expect(dateIds).toContain('dates:age-over-120:p1');
    expect(dateIds).toContain('dates:alive-with-death:p2');
    expect(dateIds).toContain('dates:death-before-birth:p3');
    expect(dateIds).toContain('dates:child-before-parent:p5:p4');
    expect(dateIds).toContain('dates:young-parent:p6:p4');
  });

  it('detects structural issues (self-reference, >2 parents, asymmetric spouse) and orphans', () => {
    const p1 = makePerson({ id: 'p1', fullName: 'پدر اول' });
    const p2 = makePerson({ id: 'p2', fullName: 'مادر اول', gender: 'female' });
    const p3 = makePerson({ id: 'p3', fullName: 'والد سوم' });
    const weird = makePerson({
      id: 'p4',
      fullName: 'عضو خطادار',
      parentIds: ['p1', 'p2', 'p3', 'p4'],
      spouseIds: ['p1'], // asymmetric: p1 does not list p4
    });
    const orphan = makePerson({ id: 'p5', fullName: 'فرد جداافتاده' });

    const report = analyzeTreeConsistency([p1, p2, p3, weird, orphan], REF_YEAR);
    const ids = report.issues.map((i) => i.id);
    expect(ids).toContain('structure:self-ref:p4');
    expect(ids).toContain('structure:too-many-parents:p4');
    expect(ids).toContain('structure:asymmetric-spouse:p4:p1');
    expect(ids).toContain('orphan:p5');
    expect(report.healthScore).toBeLessThan(100);
    expect(report.healthScore).toBeGreaterThanOrEqual(0);
  });
});
