import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import { canonicalEdgeKey, findKinshipTreePath } from '../utils/kinshipPath';

function makePerson(
  id: string,
  fullName: string,
  gender: 'male' | 'female' = 'male',
  parentIds: string[] = [],
  spouseIds: string[] = []
): Person {
  return {
    id,
    fullName,
    gender,
    isAlive: true,
    parentIds,
    spouseIds,
  };
}

describe('kinshipPath — Shortest Tree Path Highlight (v9.3.0)', () => {
  const family: Person[] = [
    makePerson('gp', 'محمد بزرگ', 'male', [], ['gm']),
    makePerson('gm', 'فاطمه بزرگ', 'female', [], ['gp']),
    makePerson('father', 'علی', 'male', ['gp', 'gm'], ['mother']),
    makePerson('mother', 'زهرا', 'female', [], ['father']),
    makePerson('uncle', 'حسن', 'male', ['gp', 'gm'], ['aunt']),
    makePerson('aunt', 'مریم', 'female', [], ['uncle']),
    makePerson('son', 'رضا', 'male', ['father', 'mother'], ['sonWife']),
    makePerson('daughter', 'سارا', 'female', ['father', 'mother'], []),
    makePerson('sonWife', 'نگار', 'female', [], ['son']),
    makePerson('cousin', 'امیر', 'male', ['uncle', 'aunt'], []),
    makePerson('stranger', 'غریبه', 'male', [], []),
  ];

  it('finds exact node and edge sets for parent-child', () => {
    const path = findKinshipTreePath(family, 'son', 'father');
    expect(path).not.toBeNull();
    expect(path!.orderedIds).toEqual(['son', 'father']);
    expect(path!.nodeIds).toEqual(new Set(['son', 'father']));
    expect(path!.edgeKeys).toEqual(new Set([canonicalEdgeKey('son', 'father')]));
    expect(path!.label).toBe('پدر');
  });

  it('finds exact node and edge sets for siblings', () => {
    const path = findKinshipTreePath(family, 'son', 'daughter');
    expect(path).not.toBeNull();
    expect(path!.orderedIds).toHaveLength(3);
    expect(path!.orderedIds[0]).toBe('son');
    expect(path!.orderedIds[2]).toBe('daughter');
    expect(path!.nodeIds.has('son')).toBe(true);
    expect(path!.nodeIds.has('daughter')).toBe(true);
    expect(path!.edgeKeys.size).toBe(2);
    expect(path!.label).toBe('خواهر');
  });

  it('finds exact path for cousins via common ancestor', () => {
    const path = findKinshipTreePath(family, 'son', 'cousin');
    expect(path).not.toBeNull();
    expect(path!.orderedIds).toHaveLength(5);
    expect(path!.orderedIds[0]).toBe('son');
    expect(path!.orderedIds[1]).toBe('father');
    expect(path!.orderedIds[3]).toBe('uncle');
    expect(path!.orderedIds[4]).toBe('cousin');
    expect(path!.edgeKeys.size).toBe(4);
    expect(path!.edgeKeys.has(canonicalEdgeKey('son', 'father'))).toBe(true);
    expect(path!.edgeKeys.has(canonicalEdgeKey('uncle', 'cousin'))).toBe(true);
    expect(path!.label).toBe('پسرعمو');
  });

  it('finds exact path for spouse-in-law relations', () => {
    const path = findKinshipTreePath(family, 'sonWife', 'father');
    expect(path).not.toBeNull();
    expect(path!.orderedIds).toEqual(['sonWife', 'son', 'father']);
    expect(path!.edgeKeys).toEqual(
      new Set([
        canonicalEdgeKey('sonWife', 'son'),
        canonicalEdgeKey('son', 'father'),
      ])
    );
    expect(path!.label).toBe('پدرشوهر');
  });

  it('returns null when people are disconnected or missing', () => {
    expect(findKinshipTreePath(family, 'son', 'stranger')).toBeNull();
    expect(findKinshipTreePath(family, 'son', 'nonexistent')).toBeNull();
  });
});
