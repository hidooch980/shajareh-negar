import { describe, expect, it } from 'vitest';
import { compileBook } from '../utils/bookEngine';
import { createSampleProject } from '../data/sampleFamily';
import { formatLifespan, generationLabel, toPersianDigits } from '../utils/persian';

describe('bookEngine & Persian formatting', () => {
  it('compiles all sections with accurate TOC and alphabetical index page numbers', () => {
    const sample = createSampleProject();
    const compiled = compileBook(sample.people, sample.bookSettings);

    expect(compiled.pages.length).toBeGreaterThan(6);
    expect(compiled.pages[0].kind).toBe('cover');
    expect(compiled.pages[1].kind).toBe('preface');
    expect(compiled.pages[2].kind).toBe('toc');
    expect(compiled.pages[3].kind).toBe('tree');

    // Every member has a valid chapter page number in personPageMap and index
    expect(compiled.index).toHaveLength(14);
    for (const entry of compiled.index) {
      expect(entry.pageNumber).toBeGreaterThan(3);
      const targetPage = compiled.pages.find((p) => p.pageNumber === entry.pageNumber);
      expect(targetPage?.kind).toBe('chapter');
    }

    // TOC entries point to existing pages
    for (const item of compiled.toc) {
      const targetPage = compiled.pages.find((p) => p.pageNumber === item.pageNumber);
      expect(targetPage).toBeDefined();
    }
  });

  it('respects section toggles cleanly', () => {
    const sample = createSampleProject();
    const compiled = compileBook(sample.people, {
      ...sample.bookSettings,
      includeCover: false,
      includePreface: false,
      includeToc: false,
      includeIndex: false,
    });
    expect(compiled.pages.some((p) => p.kind === 'cover')).toBe(false);
    expect(compiled.pages.some((p) => p.kind === 'toc')).toBe(false);
    expect(compiled.pages[0].kind).toBe('tree');
    expect(compiled.pages[0].pageNumber).toBe(1);
  });

  it('formats Persian digits, lifespans, and generation labels', () => {
    expect(toPersianDigits(1405)).toBe('۱۴۰۵');
    expect(formatLifespan('1345/04/12', undefined, true)).toBe('متولد ۱۳۴۵');
    expect(formatLifespan('1298/02/14', '1372/09/05', false)).toBe('۱۲۹۸ – ۱۳۷۲');
    expect(generationLabel(0)).toBe('نسل اول');
    expect(generationLabel(3)).toBe('نسل چهارم');
  });
});
