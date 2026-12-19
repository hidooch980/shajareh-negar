import { describe, expect, it } from 'vitest';
import {
  compileBook,
  computeFamilyBookStats,
  getDuplexGutterSide,
} from '../utils/bookEngine';
import { createSampleProject } from '../data/sampleFamily';
import { formatLifespan, generationLabel, toPersianDigits } from '../utils/persian';

describe('bookEngine & Persian formatting', () => {
  it('compiles all heirloom v6 sections with accurate TOC and alphabetical index page numbers', () => {
    const sample = createSampleProject();
    const compiled = compileBook(sample.people, sample.bookSettings);

    expect(compiled.pages.length).toBeGreaterThan(10);
    expect(compiled.pages[0].kind).toBe('cover');
    expect(compiled.pages[1].kind).toBe('opening');
    expect(compiled.pages[2].kind).toBe('preface');
    expect(compiled.pages[3].kind).toBe('toc');
    expect(compiled.pages[4].kind).toBe('tree');
    expect(compiled.pages[5].kind).toBe('stats');

    // Memorial chapter & keepsake pages included by default
    expect(compiled.pages.some((p) => p.kind === 'memorial')).toBe(true);
    const keepsakePages = compiled.pages.filter((p) => p.kind === 'keepsake');
    expect(keepsakePages).toHaveLength(2);
    expect(compiled.pages[compiled.pages.length - 1].kind).toBe('keepsake');

    // Every member has a valid chapter page number in personPageMap and index
    expect(compiled.index).toHaveLength(14);
    for (const entry of compiled.index) {
      expect(entry.pageNumber).toBeGreaterThan(5);
      const targetPage = compiled.pages.find((p) => p.pageNumber === entry.pageNumber);
      expect(targetPage?.kind).toBe('chapter');
    }

    // TOC entries point to existing pages
    for (const item of compiled.toc) {
      const targetPage = compiled.pages.find((p) => p.pageNumber === item.pageNumber);
      expect(targetPage).toBeDefined();
    }
  });

  it('respects section toggles cleanly including v6 heirloom toggles', () => {
    const sample = createSampleProject();
    const compiled = compileBook(sample.people, {
      ...sample.bookSettings,
      includeCover: false,
      includeOpeningPage: false,
      includePreface: false,
      includeToc: false,
      includeStatsPage: false,
      includeMemorialPage: false,
      includeIndex: false,
      keepsakePagesCount: 0,
    });
    expect(compiled.pages.some((p) => p.kind === 'cover')).toBe(false);
    expect(compiled.pages.some((p) => p.kind === 'opening')).toBe(false);
    expect(compiled.pages.some((p) => p.kind === 'stats')).toBe(false);
    expect(compiled.pages.some((p) => p.kind === 'memorial')).toBe(false);
    expect(compiled.pages.some((p) => p.kind === 'keepsake')).toBe(false);
    expect(compiled.pages.some((p) => p.kind === 'toc')).toBe(false);
    expect(compiled.pages[0].kind).toBe('tree');
    expect(compiled.pages[0].pageNumber).toBe(1);
  });

  it('computes family stats (generations, living/deceased, top cities, oldest ancestors)', () => {
    const sample = createSampleProject();
    const stats = computeFamilyBookStats(sample.people);

    expect(stats.totalMembers).toBe(14);
    expect(stats.generationsCount).toBe(4);
    expect(stats.livingCount + stats.deceasedCount).toBe(14);
    expect(stats.deceasedCount).toBeGreaterThan(0);
    expect(stats.topBirthPlaces.length).toBeGreaterThan(0);
    expect(stats.topBirthPlaces[0].place).toBe('تهران');
    expect(stats.topBirthPlaces.some((p) => p.place === 'یزد')).toBe(true);
    expect(stats.oldestAncestors.length).toBeGreaterThan(0);
    expect(stats.oldestAncestors[0].birthYear).toBe('۱۲۹۸');
  });

  it('alternates duplex gutter binding margins on odd and even pages', () => {
    expect(getDuplexGutterSide(1, true)).toBe('odd');
    expect(getDuplexGutterSide(2, true)).toBe('even');
    expect(getDuplexGutterSide(3, true)).toBe('odd');
    expect(getDuplexGutterSide(4, true)).toBe('even');
    expect(getDuplexGutterSide(1, false)).toBe('none');
    expect(getDuplexGutterSide(2, undefined)).toBe('none');
  });

  it('formats Persian digits, lifespans, and generation labels', () => {
    expect(toPersianDigits(1405)).toBe('۱۴۰۵');
    expect(formatLifespan('1345/04/12', undefined, true)).toBe('متولد ۱۳۴۵');
    expect(formatLifespan('1298/02/14', '1372/09/05', false)).toBe('۱۲۹۸ – ۱۳۷۲');
    expect(generationLabel(0)).toBe('نسل اول');
    expect(generationLabel(3)).toBe('نسل چهارم');
  });
});
