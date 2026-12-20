import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import { computeVisiblePeople, expandCollapsedForTargets } from '../utils/treeCollapse';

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

describe('treeCollapse — Branch Collapse & Expand (v9.3.0)', () => {
  it('hides strict descendants and hidden-only spouses, and reports exact hidden count', () => {
    const people: Person[] = [
      makePerson('gp', 'پدربزرگ', 'male', [], ['gm']),
      makePerson('gm', 'مادربزرگ', 'female', [], ['gp']),
      makePerson('father', 'پدر', 'male', ['gp', 'gm'], ['mother']),
      makePerson('mother', 'مادر', 'female', [], ['father']),
      makePerson('child1', 'فرزند اول', 'male', ['father', 'mother'], ['wife1']),
      makePerson('wife1', 'همسر فرزند اول', 'female', [], ['child1']),
      makePerson('grandchild1', 'نوه اول', 'female', ['child1', 'wife1'], []),
      makePerson('uncle', 'عمو', 'male', ['gp', 'gm'], []),
    ];

    const res = computeVisiblePeople(people, new Set(['father']));
    const visibleIds = new Set(res.visiblePeople.map((p) => p.id));

    // Father, mother (spouse of visible collapsed node), grandparents, and uncle remain visible
    expect(visibleIds.has('gp')).toBe(true);
    expect(visibleIds.has('gm')).toBe(true);
    expect(visibleIds.has('father')).toBe(true);
    expect(visibleIds.has('mother')).toBe(true);
    expect(visibleIds.has('uncle')).toBe(true);

    // Descendants (child1, grandchild1) + hidden-only spouse (wife1) are hidden
    expect(visibleIds.has('child1')).toBe(false);
    expect(visibleIds.has('wife1')).toBe(false);
    expect(visibleIds.has('grandchild1')).toBe(false);

    // Exact hidden count under father = 3 (child1, wife1, grandchild1)
    expect(res.hiddenDescendantCountById.get('father')).toBe(3);

    // hasChildrenSet includes all parents with >= 1 child
    expect(res.hasChildrenSet.has('gp')).toBe(true);
    expect(res.hasChildrenSet.has('father')).toBe(true);
    expect(res.hasChildrenSet.has('child1')).toBe(true);
    expect(res.hasChildrenSet.has('uncle')).toBe(false);
    expect(res.hasChildrenSet.has('grandchild1')).toBe(false);
  });

  it('keeps a spouse of a hidden descendant visible if that spouse has a visible parent outside the collapsed branch', () => {
    const people: Person[] = [
      makePerson('branchA', 'پدر الف', 'male'),
      makePerson('sonA', 'پسر الف', 'male', ['branchA'], ['daughterB']),
      makePerson('branchB', 'پدر ب', 'male'),
      makePerson('daughterB', 'دختر ب', 'female', ['branchB'], ['sonA']),
    ];

    const res = computeVisiblePeople(people, new Set(['branchA']));
    const visibleIds = new Set(res.visiblePeople.map((p) => p.id));

    expect(visibleIds.has('sonA')).toBe(false);
    // daughterB has visible parent branchB, so she MUST remain visible
    expect(visibleIds.has('daughterB')).toBe(true);
    expect(res.hiddenDescendantCountById.get('branchA')).toBe(1);
  });

  it('restores all descendants when collapsedIds is cleared (expanded)', () => {
    const people: Person[] = [
      makePerson('p1', 'والد', 'male'),
      makePerson('c1', 'فرزند ۱', 'male', ['p1']),
      makePerson('c2', 'فرزند ۲', 'female', ['p1']),
    ];

    const collapsed = computeVisiblePeople(people, new Set(['p1']));
    expect(collapsed.visiblePeople).toHaveLength(1);
    expect(collapsed.hiddenDescendantCountById.get('p1')).toBe(2);

    const expanded = computeVisiblePeople(people, new Set());
    expect(expanded.visiblePeople).toHaveLength(3);
    expect(expanded.hiddenIds.size).toBe(0);
  });

  it('is cycle-safe and never infinite-loops on malformed cyclic parentIds', () => {
    const people: Person[] = [
      makePerson('a', 'الف', 'male', ['c']),
      makePerson('b', 'ب', 'male', ['a']),
      makePerson('c', 'ج', 'male', ['b']),
    ];

    const res = computeVisiblePeople(people, new Set(['a']));
    const visibleIds = new Set(res.visiblePeople.map((p) => p.id));

    // 'a' itself remains visible; strict descendants 'b' and 'c' are hidden without hanging
    expect(visibleIds.has('a')).toBe(true);
    expect(visibleIds.has('b')).toBe(false);
    expect(visibleIds.has('c')).toBe(false);
    expect(res.hiddenDescendantCountById.get('a')).toBe(2);
  });

  it('expandCollapsedForTargets expands only branches hiding requested targets', () => {
    const people: Person[] = [
      makePerson('root', 'جد', 'male'),
      makePerson('a', 'شاخه الف', 'male', ['root']),
      makePerson('a1', 'فرزند الف', 'male', ['a']),
      makePerson('b', 'شاخه ب', 'male', ['root']),
      makePerson('b1', 'فرزند ب', 'female', ['b']),
    ];

    const collapsed = new Set(['a', 'b']);
    const updated = expandCollapsedForTargets(people, collapsed, ['a1']);

    expect(updated.has('a')).toBe(false);
    expect(updated.has('b')).toBe(true);
  });
});
