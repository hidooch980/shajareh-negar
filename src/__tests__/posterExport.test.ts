import { describe, expect, it } from 'vitest';
import { FamilyProject, Person } from '../types/family';
import {
  buildWallPosterSvg,
  getPosterDimensions,
  PosterTheme,
} from '../utils/posterExport';

const SAMPLE_PROJECT: FamilyProject = {
  id: 'p-poster',
  name: 'ملازهی هیدوچ',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  people: [],
  gallery: [],
  bookSettings: {
    title: 'شجره‌نامه خاندان ملازهی',
    subtitle: '',
    familyName: 'ملازهی',
    author: '',
    publicationYear: '',
    preface: '',
    coverTheme: 'classic-gold',
    pageSize: 'A4',
    includeCover: true,
    includePreface: false,
    includeToc: true,
    includeTreeDiagram: true,
    includeChapters: true,
    includeTimeline: false,
    includeGallery: false,
    includeIndex: false,
    includeQrCode: false,
    qrCodeUrl: '',
  },
};

const SAMPLE_PEOPLE: Person[] = [
  {
    id: '1',
    fullName: 'حاج محمد ملازهی',
    gender: 'male',
    isAlive: false,
    birthDate: '1300',
    deathDate: '1380',
    clan: 'ملازهی',
    parentIds: [],
    spouseIds: ['2'],
  },
  {
    id: '2',
    fullName: 'زهرا ملازهی',
    gender: 'female',
    isAlive: false,
    birthDate: '1308',
    deathDate: '1388',
    parentIds: [],
    spouseIds: ['1'],
  },
  {
    id: '3',
    fullName: 'اسدالله ملازهی',
    gender: 'male',
    isAlive: true,
    birthDate: '1365',
    clan: 'ملازهی',
    subBranch: 'هیدوچ',
    parentIds: ['1', '2'],
    spouseIds: [],
  },
];

describe('posterExport wall poster studio', () => {
  it('computes exact ISO A3 and A1 millimeter dimensions for landscape and portrait', () => {
    const a3Land = getPosterDimensions('A3', 'landscape');
    expect(a3Land.widthMm).toBe(420);
    expect(a3Land.heightMm).toBe(297);
    expect(a3Land.cssPageSize).toBe('420mm 297mm');

    const a3Port = getPosterDimensions('A3', 'portrait');
    expect(a3Port.widthMm).toBe(297);
    expect(a3Port.heightMm).toBe(420);

    const a1Land = getPosterDimensions('A1', 'landscape');
    expect(a1Land.widthMm).toBe(841);
    expect(a1Land.heightMm).toBe(594);
    expect(a1Land.cssPageSize).toBe('841mm 594mm');

    const a1Port = getPosterDimensions('A1', 'portrait');
    expect(a1Port.widthMm).toBe(594);
    expect(a1Port.heightMm).toBe(841);
  });

  it('builds valid standalone SVG with Persian title, members, clan pills, and watermark across all 3 themes', () => {
    const themes: PosterTheme[] = ['royal', 'emerald', 'minimal'];
    for (const theme of themes) {
      const result = buildWallPosterSvg(SAMPLE_PROJECT, SAMPLE_PEOPLE, {
        paperSize: 'A1',
        orientation: 'landscape',
        theme,
        dateLabel: '۲۹ آذر ۱۴۰۵',
      });

      expect(result.svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
      expect(result.svg).toContain('width="841mm" height="594mm"');
      expect(result.svg).toContain('شجره‌نامه خاندان ملازهی هیدوچ');
      expect(result.svg).toContain('حاج محمد ملازهی');
      expect(result.svg).toContain('اسدالله ملازهی');
      expect(result.svg).toContain('ملازهی / هیدوچ');
      expect(result.svg).toContain('تولید شده با شجره‌نگار');
      expect(result.svg.trim().endsWith('</svg>')).toBe(true);
      expect(result.memberCount).toBe(3);
      expect(result.generationCount).toBe(2);
    }
  });

  it('handles an empty family tree gracefully without crashing', () => {
    const result = buildWallPosterSvg(SAMPLE_PROJECT, [], {
      paperSize: 'A3',
      orientation: 'landscape',
      theme: 'emerald',
    });

    expect(result.memberCount).toBe(0);
    expect(result.generationCount).toBe(0);
    expect(result.svg).toContain('width="420mm" height="297mm"');
    expect(result.svg).toContain('هنوز عضوی در این شجره‌نامه ثبت نشده است');
    expect(result.svg.trim().endsWith('</svg>')).toBe(true);
  });
});
