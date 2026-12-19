import { describe, expect, it } from 'vitest';
import { computeFanChartLayout } from '../utils/fanChart';
import { createSampleProject } from '../data/sampleFamily';

describe('computeFanChartLayout radial/fan chart', () => {
  it('generates concentric rings for descendants and ancestors with valid SVG paths', () => {
    const { people } = createSampleProject();

    const descFan = computeFanChartLayout(people, 'p1', 'descendants', 4);
    expect(descFan.centerPerson?.id).toBe('p1');
    expect(descFan.maxRing).toBe(3);
    expect(descFan.sectors.length).toBeGreaterThan(5);
    for (const s of descFan.sectors) {
      expect(Number.isFinite(s.labelX)).toBe(true);
      expect(Number.isFinite(s.labelY)).toBe(true);
      expect(s.pathD.startsWith('M ')).toBe(true);
      expect(s.outerRadius).toBeGreaterThan(s.innerRadius);
    }

    const ancFan = computeFanChartLayout(people, 'p13', 'ancestors', 4);
    expect(ancFan.centerPerson?.id).toBe('p13');
    expect(ancFan.maxRing).toBe(3);
    expect(ancFan.sectors.some((s) => s.person.id === 'p8')).toBe(true);
    expect(ancFan.sectors.some((s) => s.person.id === 'p1')).toBe(true);
  });

  it('handles empty list cleanly', () => {
    const empty = computeFanChartLayout([], null, 'descendants');
    expect(empty.centerPerson).toBeNull();
    expect(empty.sectors).toEqual([]);
  });
});
