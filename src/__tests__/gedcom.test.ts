import { describe, expect, it } from 'vitest';
import { exportProjectToGedcom, parseGedcomToPeople } from '../utils/gedcom';
import { createEmptyProject } from '../utils/storage';
import { createBlankPerson } from '../utils/treeOps';

describe('GEDCOM 5.5.1 import & export', () => {
  it('round-trips a family project preserving metadata, bio, spouse links, and parent-child links', () => {
    const father = createBlankPerson({
      fullName: 'حاج ابراهیم ملازهی',
      nickname: 'بزرگ خاندان',
      gender: 'male',
      birthDate: '1310',
      birthPlace: 'هیدوچ',
      isAlive: false,
      deathDate: '1392',
      deathPlace: 'سراوان',
      occupation: 'کشاورز و معتمد محل',
      biography: 'سطر اول خاطرات پدر.\nسطر دوم از زندگی ایشان.',
    });

    const mother = createBlankPerson({
      fullName: 'بی‌بی فاطمه ملازهی',
      gender: 'female',
      birthDate: '1318',
      birthPlace: 'هیدوچ',
      isAlive: true,
      occupation: 'خانه‌دار',
    });

    father.spouseIds = [mother.id];
    mother.spouseIds = [father.id];

    const child1 = createBlankPerson({
      fullName: 'اسدالله ملازهی',
      gender: 'male',
      birthDate: '1358',
      birthPlace: 'هیدوچ',
      isAlive: true,
      occupation: 'خباز و مدیر سیستم',
      parentIds: [father.id, mother.id],
    });

    const child2 = createBlankPerson({
      fullName: 'مریم ملازهی',
      gender: 'female',
      birthDate: '1362',
      isAlive: true,
      parentIds: [father.id, mother.id],
    });

    const project = createEmptyProject('خاندان ملازهی');
    project.people = [father, mother, child1, child2];

    const gedcom = exportProjectToGedcom(project);

    expect(gedcom).toContain('0 HEAD');
    expect(gedcom).toContain('1 CHAR UTF-8');
    expect(gedcom).toContain('2 VERS 5.5.1');
    expect(gedcom).toContain('1 SOUR ShajarehNegar');
    expect(gedcom).toContain('0 TRLR');

    const { people: parsed, warnings } = parseGedcomToPeople(gedcom);
    expect(warnings).toEqual([]);
    expect(parsed).toHaveLength(4);

    const pFather = parsed.find((p) => p.fullName === 'حاج ابراهیم ملازهی')!;
    const pMother = parsed.find((p) => p.fullName === 'بی‌بی فاطمه ملازهی')!;
    const pChild1 = parsed.find((p) => p.fullName === 'اسدالله ملازهی')!;
    const pChild2 = parsed.find((p) => p.fullName === 'مریم ملازهی')!;

    expect(pFather).toBeDefined();
    expect(pFather.nickname).toBe('بزرگ خاندان');
    expect(pFather.gender).toBe('male');
    expect(pFather.birthDate).toBe('1310');
    expect(pFather.birthPlace).toBe('هیدوچ');
    expect(pFather.isAlive).toBe(false);
    expect(pFather.deathDate).toBe('1392');
    expect(pFather.deathPlace).toBe('سراوان');
    expect(pFather.occupation).toBe('کشاورز و معتمد محل');
    expect(pFather.biography).toBe('سطر اول خاطرات پدر.\nسطر دوم از زندگی ایشان.');

    expect(pMother.gender).toBe('female');
    expect(pMother.isAlive).toBe(true);

    // Symmetric spouse links
    expect(pFather.spouseIds).toContain(pMother.id);
    expect(pMother.spouseIds).toContain(pFather.id);

    // Parent-child links preserved for both children
    expect(pChild1.parentIds).toHaveLength(2);
    expect(pChild1.parentIds).toContain(pFather.id);
    expect(pChild1.parentIds).toContain(pMother.id);
    expect(pChild2.parentIds).toContain(pFather.id);
    expect(pChild2.parentIds).toContain(pMother.id);
  });

  it('returns warning and empty list on empty/invalid GEDCOM input', () => {
    const result = parseGedcomToPeople('0 HEAD\n0 TRLR');
    expect(result.people).toEqual([]);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});
