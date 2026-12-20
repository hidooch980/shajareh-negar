import { FamilyProject } from '../types/family';
import { createEmptyDefaultProject, createEmptyProject } from './storage';

/** Creates a fresh, empty project with an optional family surname. */
export function createNamedProject(name: string, familyName = ''): FamilyProject {
  const surname = familyName.trim();
  const trimmed = name.trim() || (surname ? `شجره‌نامه خاندان ${surname}` : 'شجره‌نامه خاندان من');
  const project = createEmptyProject(trimmed);
  return {
    ...project,
    bookSettings: { ...project.bookSettings, title: trimmed, familyName: surname || project.bookSettings.familyName },
  };
}

/** Renames a project (name + book title) and bumps updatedAt. Empty names are ignored. */
export function renameProjectInList(
  projects: FamilyProject[],
  id: string,
  newName: string,
  now: string = new Date().toISOString()
): FamilyProject[] {
  const trimmed = newName.trim();
  if (!trimmed) return projects;
  return projects.map((p) =>
    p.id === id
      ? { ...p, name: trimmed, bookSettings: { ...p.bookSettings, title: trimmed }, updatedAt: now }
      : p
  );
}

/** Returns the project with all members and memories removed. */
export function clearProjectData(project: FamilyProject, now: string = new Date().toISOString()): FamilyProject {
  return { ...project, people: [], gallery: [], updatedAt: now };
}

export interface DeleteProjectResult {
  projects: FamilyProject[];
  activeProjectId: string;
  removed: FamilyProject | null;
}

/**
 * Removes a project. If it was the last one, a brand-new empty default project
 * replaces it so the app stays usable and blank.
 */
export function deleteProjectFromList(
  projects: FamilyProject[],
  id: string,
  activeProjectId: string
): DeleteProjectResult {
  const removed = projects.find((p) => p.id === id) ?? null;
  if (!removed) return { projects, activeProjectId, removed: null };
  const next = projects.filter((p) => p.id !== id);
  if (next.length === 0) {
    const fresh = createEmptyDefaultProject();
    const safe = fresh.id === id ? { ...fresh, id: 'my-family-tree-' + Date.now().toString(36) } : fresh;
    return { projects: [safe], activeProjectId: safe.id, removed };
  }
  const active = activeProjectId === id || !next.some((p) => p.id === activeProjectId) ? next[0].id : activeProjectId;
  return { projects: next, activeProjectId: active, removed };
}
