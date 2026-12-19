import { describe, expect, it } from 'vitest';
import { buildTimeline, extractNumericYear } from '../utils/timeline';
import { compileBook } from '../utils/bookEngine';
import { createSampleProject } from '../data/sampleFamily';

describe('timeline & book gallery/timeline integration', () => {
  it('extracts Persian and Latin 4-digit years and sorts chronologically', () => {
    expect(extractNumericYear('۱۳۴۵/۰۴/۱۲')).toBe(1345);
    expect(extractNumericYear('1399/03/24')).toBe(1399);
    expect(extractNumericYear('')).toBeNull();

    const sample = createSampleProject();
    const gallery = [
      {
        id: 'g1',
        title: 'عروسی ۱۳۵۵',
        date: '۱۳۵۵/۰۶/۱۰',
        imageDataUrl: 'data:image/jpeg;base64,AA==',
        taggedMemberIds: ['p3'],
      },
    ];

    const events = buildTimeline(sample.people, gallery);
    expect(events.length).toBeGreaterThan(14);
    expect(events[0].year).toBe(1298);
    expect(events.some((e) => e.type === 'photo' && e.year === 1355)).toBe(true);

    for (let i = 1; i < events.length; i++) {
      expect(events[i].year).toBeGreaterThanOrEqual(events[i - 1].year);
    }

    // Book compilation includes timeline and gallery pages
    const book = compileBook(sample.people, sample.bookSettings, gallery);
    expect(book.pages.some((p) => p.kind === 'timeline')).toBe(true);
    expect(book.pages.some((p) => p.kind === 'gallery')).toBe(true);
    expect(book.toc.some((t) => t.title === 'خط زمانی خاندان')).toBe(true);
    expect(book.toc.some((t) => t.title === 'گالری تصاویر خاندان')).toBe(true);
  });
});
