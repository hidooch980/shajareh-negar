import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FamilyProject } from '../types/family';
import { createEmptyProject, normalizeProject } from '../utils/storage';
import { buildReadOnlySnapshotJson, encodeSharePayload } from '../utils/shareLink';

describe('invite flow & empty/undefined activeProject safety (v9.6.2 regression)', () => {
  it('App.tsx never accesses activeProject.people inside the unauthenticated AuthGateScreen return block', () => {
    const appPath = resolve(__dirname, '../App.tsx');
    const source = readFileSync(appPath, 'utf8');

    const authGateStart = source.indexOf('if (!isSharedReadOnly && !user)');
    const activeProjectGuard = source.indexOf('if (!activeProject)');
    expect(authGateStart).toBeGreaterThan(-1);
    expect(activeProjectGuard).toBeGreaterThan(authGateStart);

    const beforeActiveProjectGuard = source.slice(authGateStart, activeProjectGuard);
    expect(beforeActiveProjectGuard).not.toMatch(/\bactiveProject\.people\b/);
    expect(beforeActiveProjectGuard).not.toContain('<PosterModal');
    expect(beforeActiveProjectGuard).not.toContain('<ShareLinkModal');
  });

  it('App.tsx renders ShareLinkModal and PosterModal only after the if (!activeProject) guard', () => {
    const appPath = resolve(__dirname, '../App.tsx');
    const source = readFileSync(appPath, 'utf8');

    const activeProjectGuard = source.indexOf('if (!activeProject)');
    expect(activeProjectGuard).toBeGreaterThan(-1);

    const afterGuard = source.slice(activeProjectGuard);
    expect(afterGuard).toContain('<ShareLinkModal');
    expect(afterGuard).toContain('<PosterModal');
  });

  it('normalizeProject guarantees people and gallery are always arrays even on malformed input', () => {
    const base = createEmptyProject('خاندان تست');
    const malformed = {
      ...base,
      people: undefined as unknown as FamilyProject['people'],
      gallery: undefined as unknown as FamilyProject['gallery'],
    };

    const normalized = normalizeProject(malformed);
    expect(Array.isArray(normalized.people)).toBe(true);
    expect(normalized.people).toEqual([]);
    expect(Array.isArray(normalized.gallery)).toBe(true);
    expect(normalized.gallery).toEqual([]);
  });

  it('shareLink utilities handle a project with missing people array without throwing', async () => {
    const base = createEmptyProject('خاندان تست');
    const malformed = {
      ...base,
      people: undefined as unknown as FamilyProject['people'],
    };

    const encoded = await encodeSharePayload(malformed);
    expect(encoded.includedCount).toBe(0);

    const snapshot = buildReadOnlySnapshotJson(malformed);
    expect(JSON.parse(snapshot).people).toEqual([]);
  });
});
