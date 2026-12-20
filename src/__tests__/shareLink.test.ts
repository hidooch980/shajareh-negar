import { describe, expect, it } from 'vitest';
import { FamilyProject, Person } from '../types/family';
import {
  applyPrivacyMask,
  buildReadOnlySnapshotJson,
  bytesToBase64Url,
  decodeSharePayload,
  encodeSharePayload,
  parseReadOnlySnapshotJson,
  SHARE_HASH_PREFIX,
  sharedPayloadToProject,
} from '../utils/shareLink';

function makeProject(people: Person[]): FamilyProject {
  return {
    id: 'proj-1',
    name: 'خاندان ملازهی هیدوچ',
    description: 'شجره‌نامه تاریخی خاندان',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    people,
    gallery: [],
    bookSettings: {
      title: 'شجره‌نامه خاندان ملازهی',
      subtitle: '',
      familyName: 'ملازهی',
      author: 'اسدالله',
      publicationYear: '۱۴۰۵',
      preface: '',
      coverTheme: 'classic-gold',
      pageSize: 'A4',
      includeCover: true,
      includePreface: true,
      includeToc: true,
      includeTreeDiagram: true,
      includeChapters: true,
      includeTimeline: true,
      includeGallery: false,
      includeIndex: true,
      includeQrCode: false,
      qrCodeUrl: '',
    },
  };
}

const SAMPLE_PEOPLE: Person[] = [
  {
    id: 'p1',
    fullName: 'حاج محمد ملازهی',
    lastName: 'ملازهی',
    nickname: 'بزرگ خاندان',
    gender: 'male',
    isAlive: false,
    birthDate: '1302/03/15',
    birthPlace: 'هیدوچ',
    deathDate: '1381/11/20',
    deathPlace: 'سراوان',
    residence: 'هیدوچ',
    clan: 'ملازهی',
    subBranch: 'شاخه هیدوچ',
    occupation: 'کشاورز و ریش‌سفید',
    biography: 'از بزرگان شناخته‌شده منطقه سیب و سوران بود.',
    photo: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    voiceMemories: [
      { id: 'v1', title: 'خاطره قدیمی', audioUrl: 'data:audio/webm;base64,AAAA', recordedAt: '2026-01-01' },
    ],
    parentIds: [],
    spouseIds: ['p2'],
    marriages: [{ spouseId: 'p2', status: 'widowed', marriageDate: '1325' }],
  },
  {
    id: 'p2',
    fullName: 'فاطمه ملازهی',
    lastName: 'ملازهی',
    gender: 'female',
    isAlive: true,
    birthDate: '1335/06/10',
    birthPlace: 'هیدوچ',
    residence: 'زاهدان',
    clan: 'ملازهی',
    subBranch: 'شاخه هیدوچ',
    occupation: 'خانه‌دار',
    biography: 'اطلاعات خصوصی فرد در قید حیات',
    photo: 'data:image/jpeg;base64,/9j/BBBB',
    parentIds: [],
    spouseIds: ['p1'],
    marriages: [{ spouseId: 'p1', status: 'widowed', marriageDate: '1325' }],
  },
  {
    id: 'p3',
    fullName: 'اسدالله ملازهی',
    lastName: 'ملازهی',
    gender: 'male',
    isAlive: true,
    birthDate: '1365/04/01',
    birthPlace: 'سراوان',
    residence: 'تهران',
    clan: 'ملازهی',
    subBranch: 'شاخه هیدوچ',
    occupation: 'مهندس',
    biography: 'یادداشت شخصی',
    parentIds: ['p1', 'p2'],
    spouseIds: [],
  },
];

describe('shareLink privacy masking & encoding', () => {
  it('masks sensitive fields for living people while preserving deceased heritage and family links', () => {
    const { people, maskedCount } = applyPrivacyMask(SAMPLE_PEOPLE, {
      hideLivingDetails: true,
      hideNotes: false,
      hidePhotos: true,
    });

    expect(maskedCount).toBe(2);

    const ancestor = people.find((p) => p.id === 'p1')!;
    expect(ancestor.isAlive).toBe(false);
    expect(ancestor.birthDate).toBe('1302/03/15');
    expect(ancestor.deathDate).toBe('1381/11/20');
    expect(ancestor.biography).toContain('سیب و سوران');
    expect(ancestor.photo).toBeUndefined();
    expect(ancestor.voiceMemories).toBeUndefined();

    const living = people.find((p) => p.id === 'p3')!;
    expect(living.fullName).toBe('اسدالله ملازهی');
    expect(living.clan).toBe('ملازهی');
    expect(living.subBranch).toBe('شاخه هیدوچ');
    expect(living.parentIds).toEqual(['p1', 'p2']);
    expect(living.birthDate).toBeUndefined();
    expect(living.birthPlace).toBeUndefined();
    expect(living.residence).toBeUndefined();
    expect(living.occupation).toBeUndefined();
    expect(living.biography).toBeUndefined();
    expect(living.photo).toBeUndefined();
  });

  it('strips biographies for deceased people too when hideNotes is true', () => {
    const { people } = applyPrivacyMask(SAMPLE_PEOPLE, {
      hideLivingDetails: false,
      hideNotes: true,
    });
    expect(people.every((p) => p.biography === undefined)).toBe(true);
    expect(people.find((p) => p.id === 'p3')?.birthDate).toBe('1365/04/01');
  });

  it('round-trips Persian UTF-8 project cleanly through encodeSharePayload and decodeSharePayload', async () => {
    const project = makeProject(SAMPLE_PEOPLE);
    const encoded = await encodeSharePayload(
      project,
      { hideLivingDetails: true, hideNotes: false },
      'https://hidooch980.github.io/shajareh-negar/'
    );

    expect(encoded.hash.startsWith(SHARE_HASH_PREFIX)).toBe(true);
    expect(encoded.url.startsWith('https://hidooch980.github.io/shajareh-negar/#share=')).toBe(true);
    expect(encoded.includedCount).toBe(3);
    expect(encoded.maskedCount).toBe(2);
    expect(encoded.exceedsUrlLimit).toBe(false);

    const decoded = await decodeSharePayload(encoded.url);
    expect(decoded).not.toBeNull();
    expect(decoded!.name).toBe('خاندان ملازهی هیدوچ');
    expect(decoded!.maskedCount).toBe(2);
    expect(decoded!.people).toHaveLength(3);
    expect(decoded!.people[0].fullName).toBe('حاج محمد ملازهی');
    expect(decoded!.people[0].deathPlace).toBe('سراوان');
    expect(decoded!.people[2].fullName).toBe('اسدالله ملازهی');
    expect(decoded!.people[2].birthDate).toBeUndefined();
    expect(decoded!.people[2].parentIds).toEqual(['p1', 'p2']);

    const viewProject = sharedPayloadToProject(decoded!);
    expect(viewProject.accessRole).toBe('viewer');
    expect(viewProject.people).toHaveLength(3);
  });

  it('decodes uncompressed u. fallback tokens cleanly', async () => {
    const compact = {
      v: 1,
      n: 'تست بدون فشرده‌سازی',
      cr: '2026-01-01T00:00:00.000Z',
      pr: [1, 0],
      mc: 1,
      pl: [{ i: 'a1', n: 'علی رضایی', g: 'm', a: 1 }],
    };
    const token = 'u.' + bytesToBase64Url(new TextEncoder().encode(JSON.stringify(compact)));
    const decoded = await decodeSharePayload('#share=' + token);
    expect(decoded).not.toBeNull();
    expect(decoded!.name).toBe('تست بدون فشرده‌سازی');
    expect(decoded!.people[0].fullName).toBe('علی رضایی');
  });

  it('returns null safely for invalid, empty, or corrupted share hashes', async () => {
    expect(await decodeSharePayload('')).toBeNull();
    expect(await decodeSharePayload('#other=123')).toBeNull();
    expect(await decodeSharePayload('#share=')).toBeNull();
    expect(await decodeSharePayload('#share=x.invalid')).toBeNull();
    expect(await decodeSharePayload('#share=z.!!!not-base64!!!')).toBeNull();
    expect(await decodeSharePayload('#share=u.bm90LWpzb24')).toBeNull();
  });

  it('builds and parses read-only snapshot JSON fallback', () => {
    const project = makeProject(SAMPLE_PEOPLE);
    const json = buildReadOnlySnapshotJson(project, { hideLivingDetails: true, hideNotes: false });
    const parsed = parseReadOnlySnapshotJson(json);
    expect(parsed).not.toBeNull();
    expect(parsed!.people).toHaveLength(3);
    expect(parsed!.people[2].birthDate).toBeUndefined();
    expect(parseReadOnlySnapshotJson('{bad')).toBeNull();
  });
});
