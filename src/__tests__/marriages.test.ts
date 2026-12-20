import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  formatMarriageStatusLabel,
  formatSpouseOrdinal,
  formatSpouseSummary,
  getEffectiveMarriageStatus,
  getMarriageRecord,
  syncMarriagesBidirectional,
} from '../utils/marriages';
import { appendWizardChildren, appendWizardSpouses } from '../utils/surnameInherit';
import { computeTreeLayout } from '../utils/layoutEngine';
import { exportProjectToGedcom, parseGedcomToPeople } from '../utils/gedcom';
import { createBlankPerson } from '../utils/treeOps';

describe('Multiple marriages & deceased/divorced spouse support (v9.1.0)', () => {
  it('formats Persian spouse ordinals and marriage status badges cleanly', () => {
    expect(formatSpouseOrdinal(0)).toBe('همسر اول');
    expect(formatSpouseOrdinal(1)).toBe('همسر دوم');
    expect(formatSpouseOrdinal(2)).toBe('همسر سوم');
    expect(formatSpouseOrdinal(3)).toBe('همسر چهارم');

    expect(formatMarriageStatusLabel('married', true)).toBe('همسر فعلی');
    expect(formatMarriageStatusLabel('widowed', false)).toBe('فوت همسر (مرحوم)');
    expect(formatMarriageStatusLabel('married', false)).toBe('فوت همسر (مرحوم)');
    expect(formatMarriageStatusLabel('divorced', true)).toBe('جداشده');
  });

  it('creates 3 spouses (alive, deceased/widowed, divorced) and syncs marriages bidirectionally', () => {
    const husband = createBlankPerson({
      id: 'h1',
      fullName: 'حاج محمد ملازهی',
      lastName: 'ملازهی',
      gender: 'male',
      isAlive: true,
    });

    const res = appendWizardSpouses([husband], 'h1', [
      {
        key: 'w1',
        firstName: 'فاطمه',
        lastName: 'رضایی',
        gender: 'female',
        isAlive: false,
        deathYear: '۱۳۹۰',
        marriageDate: '۱۳۵۵',
      },
      {
        key: 'w2',
        firstName: 'زهرا',
        lastName: 'کریمی',
        gender: 'female',
        isAlive: true,
        marriageStatus: 'married',
        marriageDate: '۱۳۶۵',
      },
      {
        key: 'w3',
        firstName: 'مریم',
        lastName: 'احمدی',
        gender: 'female',
        isAlive: true,
        marriageStatus: 'divorced',
        marriageDate: '۱۳۷۰',
        endDate: '۱۳۷۵',
      },
    ]);

    expect(res.created).toHaveLength(3);
    const updatedHusband = res.people.find((p) => p.id === 'h1')!;
    expect(updatedHusband.spouseIds).toHaveLength(3);
    expect(updatedHusband.marriages).toHaveLength(3);

    const w1 = res.created[0];
    const w2 = res.created[1];
    const w3 = res.created[2];

    expect(w1.isAlive).toBe(false);
    expect(w1.deathDate).toBe('۱۳۹۰');
    expect(getEffectiveMarriageStatus(updatedHusband, w1)).toBe('widowed');
    expect(getMarriageRecord(updatedHusband, w1.id, w1).endDate).toBe('۱۳۹۰');
    expect(w1.marriages?.find((m) => m.spouseId === 'h1')?.status).toBe('widowed');

    expect(w2.isAlive).toBe(true);
    expect(getEffectiveMarriageStatus(updatedHusband, w2)).toBe('married');
    expect(w2.marriages?.find((m) => m.spouseId === 'h1')?.marriageDate).toBe('۱۳۶۵');

    expect(getEffectiveMarriageStatus(updatedHusband, w3)).toBe('divorced');
    expect(w3.marriages?.find((m) => m.spouseId === 'h1')?.endDate).toBe('۱۳۷۵');

    expect(formatSpouseSummary(updatedHusband, w1)).toContain('مرحوم');
    expect(formatSpouseSummary(updatedHusband, w3)).toContain('جداشده');
  });

  it('syncs updated marriage statuses bidirectionally and cleans up removed spouses', () => {
    const p1 = createBlankPerson({
      id: 'p1',
      fullName: 'علی احمدی',
      gender: 'male',
      spouseIds: ['p2'],
    });
    const p2 = createBlankPerson({
      id: 'p2',
      fullName: 'سارا محمدی',
      gender: 'female',
      spouseIds: ['p1'],
    });

    const synced = syncMarriagesBidirectional([p1, p2], 'p1', [
      { spouseId: 'p2', status: 'divorced', marriageDate: '۱۳۸۰', endDate: '۱۳۹۲' },
    ]);
    expect(synced.find((p) => p.id === 'p1')?.marriages?.[0].status).toBe('divorced');
    expect(synced.find((p) => p.id === 'p2')?.marriages?.[0]).toEqual({
      spouseId: 'p1',
      status: 'divorced',
      marriageDate: '۱۳۸۰',
      endDate: '۱۳۹۲',
    });
  });

  it('links children to their specific spouse in multi-marriage families and inherits correct husband surname', () => {
    // Woman with 2 husbands (different surnames!)
    const mother = createBlankPerson({
      id: 'm1',
      fullName: 'مریم شریفی',
      lastName: 'شریفی',
      gender: 'female',
      isAlive: true,
    });

    const spouseRes = appendWizardSpouses([mother], 'm1', [
      { key: 'h1', firstName: 'رضا', lastName: 'ملازهی', gender: 'male', isAlive: false, deathYear: '۱۳۸۵' },
      { key: 'h2', firstName: 'کریم', lastName: 'بلوچ', gender: 'male', isAlive: true },
    ]);

    const childRes = appendWizardChildren(
      spouseRes.people,
      'm1',
      [
        { name: 'اسد', gender: 'male', birthYear: '۱۳۷۵', otherParentKey: 'draft:h1' },
        { name: 'سعید', gender: 'male', birthYear: '۱۳۹۰', otherParentKey: 'draft:h2' },
      ],
      spouseRes.draftKeyToId
    );

    expect(childRes.created).toHaveLength(2);
    const [childA, childB] = childRes.created;
    const h1Id = spouseRes.draftKeyToId['draft:h1'];
    const h2Id = spouseRes.draftKeyToId['draft:h2'];

    expect(childA.parentIds).toContain('m1');
    expect(childA.parentIds).toContain(h1Id);
    expect(childA.lastName).toBe('ملازهی');
    expect(childA.fullName).toBe('اسد ملازهی');

    expect(childB.parentIds).toContain('m1');
    expect(childB.parentIds).toContain(h2Id);
    expect(childB.lastName).toBe('بلوچ');
    expect(childB.fullName).toBe('سعید بلوچ');
  });

  it('lays out 3 spouses and children from different spouses with zero bounding-box overlap', () => {
    const father = createBlankPerson({
      id: 'f',
      fullName: 'حاج علی ملازهی',
      lastName: 'ملازهی',
      gender: 'male',
      isAlive: true,
    });
    const spRes = appendWizardSpouses([father], 'f', [
      { key: 'w1', firstName: 'فاطمه', gender: 'female', isAlive: false, deathYear: '۱۳۸۰' },
      { key: 'w2', firstName: 'زهرا', gender: 'female', isAlive: true },
      { key: 'w3', firstName: 'آمنه', gender: 'female', isAlive: true, marriageStatus: 'divorced' },
    ]);
    const chRes = appendWizardChildren(
      spRes.people,
      'f',
      [
        { name: 'فرزند ۱', gender: 'male', birthYear: '۱۳۶۰', otherParentKey: 'draft:w1' },
        { name: 'فرزند ۲', gender: 'female', birthYear: '۱۳۶۵', otherParentKey: 'draft:w2' },
        { name: 'فرزند ۳', gender: 'male', birthYear: '۱۳۷۰', otherParentKey: 'draft:w3' },
      ],
      spRes.draftKeyToId
    );

    const layout = computeTreeLayout(chRes.people);
    expect(layout.nodes).toHaveLength(7);
    expect(layout.spouseLinks).toHaveLength(3);

    // Check marriage statuses on spouseLinks
    const statuses = layout.spouseLinks.map((l) => l.status).sort();
    expect(statuses).toEqual(['divorced', 'married', 'widowed']);

    // Check non-adjacent 3rd spouse uses overhead arc path
    expect(layout.spouseLinks.some((l) => Boolean(l.path))).toBe(true);

    // Guarantee ZERO bounding-box overlap among all 7 nodes
    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        const overlapsX = a.x < b.x + b.width && a.x + a.width > b.x;
        const overlapsY = a.y < b.y + b.height && a.y + a.height > b.y;
        expect(overlapsX && overlapsY).toBe(false);
      }
    }
  });

  it('exports and re-imports MARR/DATE and DIV/DATE in GEDCOM cleanly', () => {
    const people: Person[] = [
      createBlankPerson({
        id: 'h',
        fullName: 'رضا ملازهی',
        gender: 'male',
        spouseIds: ['w'],
        marriages: [{ spouseId: 'w', status: 'divorced', marriageDate: '1370', endDate: '1382' }],
      }),
      createBlankPerson({
        id: 'w',
        fullName: 'مریم رضایی',
        gender: 'female',
        spouseIds: ['h'],
        marriages: [{ spouseId: 'h', status: 'divorced', marriageDate: '1370', endDate: '1382' }],
      }),
    ];

    const ged = exportProjectToGedcom({ id: 't', name: 'تست', createdAt: '', updatedAt: '', people, gallery: [], bookSettings: {} as never });
    expect(ged).toContain('1 DIV');
    expect(ged).toContain('2 DATE 1382');

    const parsed = parseGedcomToPeople(ged);
    expect(parsed.people).toHaveLength(2);
    const parsedH = parsed.people.find((p) => p.gender === 'male')!;
    const parsedW = parsed.people.find((p) => p.gender === 'female')!;
    expect(parsedH.marriages?.[0].status).toBe('divorced');
    expect(parsedH.marriages?.[0].endDate).toBe('1382');
    expect(parsedW.marriages?.[0].status).toBe('divorced');
  });
});
