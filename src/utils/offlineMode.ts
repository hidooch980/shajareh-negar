export const CACHED_USER_STORAGE_KEY = 'shajareh_cached_user_v1';
export const PENDING_SYNC_STORAGE_KEY = 'shajareh_pending_sync_v1';
export const OFFLINE_LOCAL_USER_ID = 'offline-local';
export const OFFLINE_LOCAL_USER_EMAIL = 'offline@local';

export interface CachedOfflineUser {
  id: string;
  email: string;
  lastOnlineAt: string;
  isOfflineLocal?: boolean;
}

export function isOfflineLocalUser(
  user: { id?: string | null; email?: string | null } | null | undefined
): boolean {
  return Boolean(user && user.id === OFFLINE_LOCAL_USER_ID);
}

/**
 * Persists the authenticated cloud user for seamless offline resume.
 * Never overwrites a cached cloud user with the offline-local guest profile.
 */
export function saveCachedUser(
  user: { id: string; email?: string | null },
  nowIso: string = new Date().toISOString()
): CachedOfflineUser | null {
  if (!user?.id || user.id === OFFLINE_LOCAL_USER_ID) return null;
  const record: CachedOfflineUser = {
    id: user.id,
    email: (user.email ?? '').trim(),
    lastOnlineAt: nowIso,
    isOfflineLocal: false,
  };
  try {
    localStorage.setItem(CACHED_USER_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota or restricted context
  }
  return record;
}

export function loadCachedUser(): CachedOfflineUser | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedOfflineUser>;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.id.trim()) {
      return null;
    }
    return {
      id: parsed.id,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      lastOnlineAt: typeof parsed.lastOnlineAt === 'string' ? parsed.lastOnlineAt : '',
      isOfflineLocal: parsed.id === OFFLINE_LOCAL_USER_ID,
    };
  } catch {
    return null;
  }
}

export function clearCachedUser(): void {
  try {
    localStorage.removeItem(CACHED_USER_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Returns the cached cloud user if available (preserving their exact storage namespace
 * and admin email), otherwise returns the explicit offline-local profile.
 */
export function getOfflineFallbackUser(): CachedOfflineUser {
  const cached = loadCachedUser();
  if (cached) return cached;
  return {
    id: OFFLINE_LOCAL_USER_ID,
    email: OFFLINE_LOCAL_USER_EMAIL,
    lastOnlineAt: '',
    isOfflineLocal: true,
  };
}

export function getPendingSyncProjectIds(): string[] {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))];
  } catch {
    return [];
  }
}

function writePendingSyncProjectIds(ids: string[]): string[] {
  const unique = [...new Set(ids.filter((id) => typeof id === 'string' && id.trim().length > 0))];
  try {
    if (unique.length === 0) {
      localStorage.removeItem(PENDING_SYNC_STORAGE_KEY);
    } else {
      localStorage.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify(unique));
    }
  } catch {
    // Ignore storage errors
  }
  return unique;
}

export function markProjectPendingSync(projectId: string): string[] {
  if (!projectId || !projectId.trim()) return getPendingSyncProjectIds();
  const current = getPendingSyncProjectIds();
  if (current.includes(projectId)) return current;
  return writePendingSyncProjectIds([...current, projectId]);
}

export function markProjectsPendingSync(projectIds: string[]): string[] {
  const current = getPendingSyncProjectIds();
  return writePendingSyncProjectIds([...current, ...projectIds]);
}

export function clearProjectPendingSync(projectId: string): string[] {
  const current = getPendingSyncProjectIds();
  return writePendingSyncProjectIds(current.filter((id) => id !== projectId));
}

export function clearAllPendingSync(): void {
  try {
    localStorage.removeItem(PENDING_SYNC_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
