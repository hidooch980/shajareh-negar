import { describe, expect, it } from 'vitest';
import { generateSampleCsv, parseCsvToPeople } from '../utils/csvImport';
import { createBlankPerson } from '../utils/treeOps';

describe('csvImport bulk member parser', () => {
  it('generates UTF-8 BOM sample CSV and imports linked parents & spouses', () => {
    const sampleCsv = generateSampleCsv();
    expect(sampleCsv.startsWith('\uFEFF')).toBe(true);

    const res = parseCsvToPeople(sampleCsv, []);
    expect(res.addedCount).toBe(3);
    expect(res.skippedCount).toBe(0);
    expect(res.mergedPeople).toHaveLength(3);

    const ali = res.mergedPeople.find((p) => p.fullName === 'علی رضایی')!;
    const fatemeh = res.mergedPeople.find((p) => p.fullName === 'فاطمه کریمی')!;
    const mohammad = res.mergedPeople.find((p) => p.fullName === 'محمد رضایی')!;

    expect(ali.isAlive).toBe(false);
    expect(ali.spouseIds).toContain(fatemeh.id);
    expect(fatemeh.spouseIds).toContain(ali.id);
    expect(mohammad.parentIds).toContain(ali.id);
    expect(mohammad.parentIds).toContain(fatemeh.id);
  });

  it('deduplicates against existing people and supports semicolon delimiter', () => {
    const existing = [
      createBlankPerson({ id: 'e1', fullName: 'علی رضایی', gender: 'male' }),
    ];
    const semiCsv = [
      'نام و نام خانوادگی;جنسیت;تاریخ تولد;محل تولد;وضعیت حیات;تاریخ وفات;شغل;نام پدر;نام مادر;نام همسر;زندگی‌نامه',
      'علی رضایی;مرد;۱۳۲۰;شیراز;زنده;;;;;;',
      'حسین رضایی;مرد;۱۳۵۵;شیراز;زنده;;پزشک;علی رضایی;;;',
    ].join('\n');

    const res = parseCsvToPeople(semiCsv, existing);
    expect(res.addedCount).toBe(1);
    expect(res.skippedCount).toBe(1);
    expect(res.mergedPeople).toHaveLength(2);
    const hossein = res.mergedPeople.find((p) => p.fullName === 'حسین رضایی')!;
    expect(hossein.parentIds).toEqual(['e1']);
  });
});
