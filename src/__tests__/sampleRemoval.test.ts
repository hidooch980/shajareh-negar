import { beforeEach, describe, expect, it } from 'vitest';
import { createSampleProject } from '../data/sampleFamily';
import { createEmptyDefaultProject, createEmptyProject, getUserStorageKey, loadProjectsFromStorage, stripSampleData } from '../utils/storage';

const uid = 'user-test';
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  get length() { return mem.size; },
  clear: () => mem.clear(),
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  key: (i: number) => Array.from(mem.keys())[i] ?? null,
  removeItem: (k: string) => { mem.delete(k); },
  setItem: (k: string, v: string) => { mem.set(k, String(v)); },
} as Storage;
describe('sample family tree removal', () => {
  beforeEach(() => localStorage.clear());
  it('fresh load has no sample members', () => {
    const list = loadProjectsFromStorage(uid, [createEmptyDefaultProject()]);
    expect(list).toHaveLength(1);
    expect(list[0].people.length).toBe(0);
    expect(list[0].id).toBe('my-family-tree');
  });
  it('strips pure sample project and keeps user project untouched', () => {
    const user = { ...createEmptyProject('خاندان من'), people: [{ ...createSampleProject().people[0], id: 'p_abc_1', parentIds: [], spouseIds: [] }] };
    localStorage.setItem(getUserStorageKey(uid), JSON.stringify([createSampleProject(), user]));
    const list = loadProjectsFromStorage(uid, []);
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(user.id);
    expect(list[0].people.map((p) => p.id)).toEqual(['p_abc_1']);
  });
  it('keeps user-added person inside the sample project', () => {
    const s = createSampleProject();
    s.people.push({ ...s.people[0], id: 'p_mine_9', fullName: 'علی', parentIds: ['p1'], spouseIds: [] });
    const out = stripSampleData([s]);
    expect(out).toHaveLength(1);
    expect(out[0].people.map((p) => p.id)).toEqual(['p_mine_9']);
    expect(out[0].people[0].parentIds).toEqual([]);
  });
});
