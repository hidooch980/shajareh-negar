import { describe, expect, it } from 'vitest';
import { clearProjectData, createNamedProject, deleteProjectFromList, renameProjectInList } from '../utils/projectOps';
import { createEmptyProject } from '../utils/storage';

const withPeople = (name: string) => {
  const p = createEmptyProject(name);
  return { ...p, people: [{ id: 'x1', fullName: 'علی' } as never], gallery: [{ id: 'g1' } as never], cloudId: 'c-' + name };
};

describe('projectOps', () => {
  it('createNamedProject builds an empty project with surname', () => {
    const p = createNamedProject('  درخت ما ', 'ملازهی');
    expect(p.name).toBe('درخت ما');
    expect(p.bookSettings.title).toBe('درخت ما');
    expect(p.bookSettings.familyName).toBe('ملازهی');
    expect(p.people).toEqual([]);
    expect(p.gallery).toEqual([]);
  });

  it('createNamedProject falls back to surname-based name', () => {
    expect(createNamedProject('', 'رضایی').name).toBe('شجره‌نامه خاندان رضایی');
    expect(createNamedProject('   ').name).toBe('شجره‌نامه خاندان من');
  });

  it('renameProjectInList updates name, title and updatedAt', () => {
    const a = createEmptyProject('الف');
    const b = createEmptyProject('ب');
    const out = renameProjectInList([a, b], a.id, ' جدید ', '2030-01-01T00:00:00.000Z');
    expect(out[0].name).toBe('جدید');
    expect(out[0].bookSettings.title).toBe('جدید');
    expect(out[0].updatedAt).toBe('2030-01-01T00:00:00.000Z');
    expect(out[1]).toBe(b);
    expect(renameProjectInList([a], a.id, '   ')[0]).toBe(a);
  });

  it('clearProjectData empties people and gallery but keeps cloud id', () => {
    const p = withPeople('پ');
    const c = clearProjectData(p);
    expect(c.people).toEqual([]);
    expect(c.gallery).toEqual([]);
    expect(c.cloudId).toBe(p.cloudId);
    expect(c.id).toBe(p.id);
  });

  it('deleteProjectFromList removes a non-last project and picks a new active one', () => {
    const a = withPeople('a');
    const b = withPeople('b');
    const r = deleteProjectFromList([a, b], a.id, a.id);
    expect(r.projects.map((p) => p.id)).toEqual([b.id]);
    expect(r.activeProjectId).toBe(b.id);
    expect(r.removed?.cloudId).toBe(a.cloudId);
    const r2 = deleteProjectFromList([a, b], b.id, a.id);
    expect(r2.activeProjectId).toBe(a.id);
  });

  it('deleteProjectFromList replaces the LAST project with a blank one', () => {
    const a = withPeople('a');
    const r = deleteProjectFromList([a], a.id, a.id);
    expect(r.projects).toHaveLength(1);
    expect(r.projects[0].id).not.toBe(a.id);
    expect(r.projects[0].people).toEqual([]);
    expect(r.projects[0].gallery).toEqual([]);
    expect(r.projects[0].cloudId).toBeUndefined();
    expect(r.activeProjectId).toBe(r.projects[0].id);
  });

  it('deleting the blank default project again still yields a fresh id', () => {
    const a = withPeople('a');
    const def = deleteProjectFromList([a], a.id, a.id);
    const again = deleteProjectFromList(def.projects, def.projects[0].id, def.activeProjectId);
    expect(again.projects[0].id).not.toBe(def.projects[0].id);
    expect(deleteProjectFromList([a], 'missing', a.id).removed).toBeNull();
  });
});
