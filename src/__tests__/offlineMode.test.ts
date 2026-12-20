import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearAllPendingSync,
  clearCachedUser,
  clearProjectPendingSync,
  getOfflineFallbackUser,
  getPendingSyncProjectIds,
  isOfflineLocalUser,
  loadCachedUser,
  markProjectPendingSync,
  markProjectsPendingSync,
  OFFLINE_LOCAL_USER_EMAIL,
  OFFLINE_LOCAL_USER_ID,
  saveCachedUser,
} from '../utils/offlineMode';

// Minimal localStorage mock for Node/Vitest environment
const memoryStore = new Map<string, string>();
const localStorageMock = {
  getItem: (key: string) => memoryStore.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memoryStore.set(key, String(value));
  },
  removeItem: (key: string) => {
    memoryStore.delete(key);
  },
  clear: () => {
    memoryStore.clear();
  },
};

Object.defineProperty(globalThis, 'localStorage', {
  value: localStorageMock,
  writable: true,
});

describe('offlineMode utilities', () => {
  beforeEach(() => {
    memoryStore.clear();
  });

  it('saves, loads, and clears cached authenticated user', () => {
    expect(loadCachedUser()).toBeNull();

    const saved = saveCachedUser(
      { id: 'uid-admin-1', email: 'hidooch980@gmail.com' },
      '2026-12-20T08:00:00.000Z'
    );
    expect(saved?.id).toBe('uid-admin-1');

    const loaded = loadCachedUser();
    expect(loaded).toEqual({
      id: 'uid-admin-1',
      email: 'hidooch980@gmail.com',
      lastOnlineAt: '2026-12-20T08:00:00.000Z',
      isOfflineLocal: false,
    });

    // Must not overwrite real cached user with offline-local guest profile
    expect(saveCachedUser({ id: OFFLINE_LOCAL_USER_ID, email: OFFLINE_LOCAL_USER_EMAIL })).toBeNull();
    expect(loadCachedUser()?.email).toBe('hidooch980@gmail.com');

    clearCachedUser();
    expect(loadCachedUser()).toBeNull();
  });

  it('returns cached cloud user on offline fallback when available, else offline-local profile', () => {
    const fallbackNoCache = getOfflineFallbackUser();
    expect(fallbackNoCache.id).toBe(OFFLINE_LOCAL_USER_ID);
    expect(fallbackNoCache.email).toBe(OFFLINE_LOCAL_USER_EMAIL);
    expect(isOfflineLocalUser(fallbackNoCache)).toBe(true);

    saveCachedUser({ id: 'uid-123', email: 'hidooch980@gmail.com' });
    const fallbackWithCache = getOfflineFallbackUser();
    expect(fallbackWithCache.id).toBe('uid-123');
    expect(fallbackWithCache.email).toBe('hidooch980@gmail.com');
    expect(isOfflineLocalUser(fallbackWithCache)).toBe(false);
  });

  it('manages pending sync project queue with deduplication and clearing', () => {
    expect(getPendingSyncProjectIds()).toEqual([]);

    markProjectPendingSync('proj-1');
    markProjectPendingSync('proj-1');
    markProjectPendingSync('proj-2');
    expect(getPendingSyncProjectIds()).toEqual(['proj-1', 'proj-2']);

    markProjectsPendingSync(['proj-2', 'proj-3']);
    expect(getPendingSyncProjectIds()).toEqual(['proj-1', 'proj-2', 'proj-3']);

    clearProjectPendingSync('proj-2');
    expect(getPendingSyncProjectIds()).toEqual(['proj-1', 'proj-3']);

    clearAllPendingSync();
    expect(getPendingSyncProjectIds()).toEqual([]);
  });
});
