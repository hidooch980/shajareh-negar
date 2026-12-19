import { beforeEach, describe, expect, it } from 'vitest';
import { createSampleProject } from '../data/sampleFamily';
import {
  clearUserStorage,
  createEmptyProject,
  getUserActiveKey,
  getUserStorageKey,
  LEGACY_ACTIVE_KEY,
  LEGACY_STORAGE_KEYS,
  loadActiveProjectId,
  loadProjectsFromStorage,
  loadThemePreference,
  migrateLegacyStorageForUser,
  saveActiveProjectId,
  saveProjectsToStorage,
  saveThemePreference,
} from '../utils/storage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

describe('per-user storage isolation, legacy migration & sign-out wipe', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: new MemoryStorage(),
      writable: true,
      configurable: true,
    });
  });

  it('isolates projects and active project IDs strictly per authenticated user ID', () => {
    const projA = createEmptyProject('خاندان ملازهی');
    const projB = createEmptyProject('خاندان رضایی');

    saveProjectsToStorage('user-a', [projA]);
    saveActiveProjectId('user-a', projA.id);
    saveProjectsToStorage('user-b', [projB]);
    saveActiveProjectId('user-b', projB.id);

    expect(getUserStorageKey('user-a')).toBe('shajareh_negar_v1_user_user-a');
    expect(localStorage.getItem('shajareh_negar_v1_user_user-a')).toContain('خاندان ملازهی');
    expect(localStorage.getItem('shajareh_negar_v1_user_user-a')).not.toContain('خاندان رضایی');

    const loadedA = loadProjectsFromStorage('user-a', []);
    const loadedB = loadProjectsFromStorage('user-b', []);
    const loadedC = loadProjectsFromStorage('user-c', []);

    expect(loadedA).toHaveLength(1);
    expect(loadedA[0].name).toBe('خاندان ملازهی');
    expect(loadActiveProjectId('user-a')).toBe(projA.id);

    expect(loadedB).toHaveLength(1);
    expect(loadedB[0].name).toBe('خاندان رضایی');
    expect(loadActiveProjectId('user-b')).toBe(projB.id);

    expect(loadedC).toEqual([]);
    expect(loadActiveProjectId('user-c')).toBeNull();
  });

  it('migrates legacy v7.0 global key once into user-scoped storage and removes old global keys', () => {
    const legacyProject = createSampleProject();
    legacyProject.name = 'شجره‌نامه قدیمی نسخه ۷';
    legacyProject.id = 'proj_legacy_v7';

    localStorage.setItem(LEGACY_STORAGE_KEYS[0], JSON.stringify([legacyProject]));
    localStorage.setItem(LEGACY_ACTIVE_KEY, legacyProject.id);

    const loaded = loadProjectsFromStorage('user-upgrade-1', []);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe('شجره‌نامه قدیمی نسخه ۷');
    expect(loadActiveProjectId('user-upgrade-1')).toBe(legacyProject.id);

    // Old global keys must be completely removed so unauthenticated data never lingers
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      expect(localStorage.getItem(legacyKey)).toBeNull();
    }
    expect(localStorage.getItem(LEGACY_ACTIVE_KEY)).toBeNull();

    // Another user signing in afterward must NOT see the migrated data
    expect(loadProjectsFromStorage('user-other', [])).toEqual([]);
  });

  it('also migrates shajareh_negar_v1 legacy key if present and removes it', () => {
    const legacyProject = createEmptyProject('خاندان میراث');
    localStorage.setItem('shajareh_negar_v1', JSON.stringify([legacyProject]));

    const migrated = migrateLegacyStorageForUser('user-legacy-2');
    expect(migrated).not.toBeNull();
    expect(migrated?.[0].name).toBe('خاندان میراث');
    expect(localStorage.getItem('shajareh_negar_v1')).toBeNull();
    expect(localStorage.getItem(getUserStorageKey('user-legacy-2'))).toContain('خاندان میراث');
  });

  it('wipes all user-scoped family data on sign-out while preserving theme preference', () => {
    const proj = createSampleProject();
    saveProjectsToStorage('user-signout', [proj]);
    saveActiveProjectId('user-signout', proj.id);
    saveThemePreference('dark');
    localStorage.setItem(LEGACY_STORAGE_KEYS[0], JSON.stringify([proj]));

    clearUserStorage('user-signout');

    expect(localStorage.getItem(getUserStorageKey('user-signout'))).toBeNull();
    expect(localStorage.getItem(getUserActiveKey('user-signout'))).toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS[0])).toBeNull();
    expect(loadProjectsFromStorage('user-signout', [])).toEqual([]);
    expect(loadActiveProjectId('user-signout')).toBeNull();
    // Theme preference is non-sensitive UI state and remains intact
    expect(loadThemePreference()).toBe('dark');
  });

  it('refuses to read or write storage when userId is empty', () => {
    const proj = createEmptyProject('غیرمجاز');
    saveProjectsToStorage('', [proj]);
    saveActiveProjectId('', proj.id);
    expect(localStorage.length).toBe(0);
    expect(loadProjectsFromStorage('', [])).toEqual([]);
    expect(loadActiveProjectId('')).toBeNull();
  });
});
