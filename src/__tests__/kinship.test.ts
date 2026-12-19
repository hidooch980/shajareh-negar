import { describe, expect, it } from 'vitest';
import { calculateKinship } from '../utils/kinship';
import { createSampleProject } from '../data/sampleFamily';
import { createBlankPerson } from '../utils/treeOps';

describe('calculateKinship Persian relationship calculator', () => {
  it('computes direct, generational, cousin, and in-law relations accurately on sample tree', () => {
    const { people } = createSampleProject();

    // Self & spouse
    expect(calculateKinship(people, 'p8', 'p8').label).toBe('خود شخص');
    expect(calculateKinship(people, 'p8', 'p9').label).toBe('همسر');

    // Parent & child
    expect(calculateKinship(people, 'p8', 'p3').label).toBe('پدر');
    expect(calculateKinship(people, 'p8', 'p4').label).toBe('مادر');
    expect(calculateKinship(people, 'p3', 'p8').label).toBe('پسر');
    expect(calculateKinship(people, 'p3', 'p10').label).toBe('دختر');

    // Sibling
    expect(calculateKinship(people, 'p8', 'p10').label).toBe('خواهر');
    expect(calculateKinship(people, 'p10', 'p8').label).toBe('برادر');

    // Paternal vs Maternal grandparent
    expect(calculateKinship(people, 'p8', 'p1').label).toBe('پدربزرگ پدری');
    expect(calculateKinship(people, 'p11', 'p1').label).toBe('پدربزرگ مادری');
    expect(calculateKinship(people, 'p11', 'p2').label).toBe('مادربزرگ مادری');

    // Grandchild & great-grandchild (نتیجه)
    expect(calculateKinship(people, 'p1', 'p8').label).toBe('نوه (پسری)');
    expect(calculateKinship(people, 'p1', 'p11').label).toBe('نوه (دختری)');
    expect(calculateKinship(people, 'p1', 'p13').label).toBe('نتیجه');
    expect(calculateKinship(people, 'p13', 'p1').label).toBe('جد (پدرِ پدربزرگ/مادربزرگ)');

    // Paternal/maternal uncles & aunts
    expect(calculateKinship(people, 'p8', 'p7').label).toBe('عمو');
    expect(calculateKinship(people, 'p8', 'p5').label).toBe('عمه');
    expect(calculateKinship(people, 'p11', 'p3').label).toBe('دایی');

    // Cousins (پسرعمه / پسردایی / دختردایی)
    expect(calculateKinship(people, 'p8', 'p11').label).toBe('پسرعمه');
    expect(calculateKinship(people, 'p11', 'p8').label).toBe('پسردایی');
    expect(calculateKinship(people, 'p11', 'p10').label).toBe('دختردایی');

    // In-laws (پدرشوهر، مادرشوهر، عروس، داماد، خواهرشوهر)
    expect(calculateKinship(people, 'p9', 'p3').label).toBe('پدرشوهر');
    expect(calculateKinship(people, 'p9', 'p4').label).toBe('مادرشوهر');
    expect(calculateKinship(people, 'p3', 'p9').label).toBe('عروس');
    expect(calculateKinship(people, 'p1', 'p6').label).toBe('داماد');
    expect(calculateKinship(people, 'p9', 'p10').label).toBe('خواهرشوهر');

    // Path IDs returned for highlighting
    const cousinRes = calculateKinship(people, 'p8', 'p11');
    expect(cousinRes.connected).toBe(true);
    expect(cousinRes.pathIds[0]).toBe('p8');
    expect(cousinRes.pathIds[cousinRes.pathIds.length - 1]).toBe('p11');
  });

  it('handles disconnected members cleanly', () => {
    const p1 = createBlankPerson({ id: 'x1', fullName: 'نفر اول', gender: 'male' });
    const p2 = createBlankPerson({ id: 'x2', fullName: 'نفر دوم', gender: 'female' });
    const res = calculateKinship([p1, p2], 'x1', 'x2');
    expect(res.connected).toBe(false);
    expect(res.pathIds).toEqual([]);
  });
});
