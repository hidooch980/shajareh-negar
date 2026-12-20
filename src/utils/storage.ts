import { BookSettings, FamilyProject, GalleryItem, MarriageRecord, Person, VoiceMemory } from '../types/family';
import { isValidMarriageStatus, sanitizeMarriages } from './marriages';

export const LEGACY_STORAGE_KEYS = ['shajareh_negar_projects_v1', 'shajareh_negar_v1'] as const;
export const LEGACY_ACTIVE_KEY = 'shajareh_negar_active_v1';
const USER_STORAGE_PREFIX = 'shajareh_negar_v1_user_';
const USER_ACTIVE_PREFIX = 'shajareh_negar_active_v1_user_';
const THEME_KEY = 'shajareh_negar_theme_v1';
export const V84_FRESH_RESET_KEY = 'shajareh_v84_fresh_reset_done';

/**
 * One-time clean-slate reset for v8.4.0: removes any cached project keys from
 * localStorage so deleted pre-v8.4 trees are never resurrected and re-uploaded.
 * Preserves Supabase auth tokens, theme, PIN, and biometric settings.
 */
export function runOneTimeV84FreshReset(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    if (window.localStorage.getItem(V84_FRESH_RESET_KEY) === '1') return false;

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith(USER_STORAGE_PREFIX) ||
        k.startsWith(USER_ACTIVE_PREFIX) ||
        k === 'shajareh_negar_v1' ||
        k === 'shajareh_negar_projects_v1' ||
        k === LEGACY_ACTIVE_KEY
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
    window.localStorage.setItem(V84_FRESH_RESET_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

export function getUserStorageKey(userId: string): string {
  return `${USER_STORAGE_PREFIX}${userId}`;
}

export function getUserActiveKey(userId: string): string {
  return `${USER_ACTIVE_PREFIX}${userId}`;
}

export const DEFAULT_OPENING_PHRASE = 'به‌نام خداوند جان و خرد';
export const DEFAULT_OPENING_POEM =
  'درختِ دوستی بنشان که کامِ دل به بار آرد\nنهالِ مهرِ اجداد است که این خاندان به پا دارد';

export function defaultBookSettings(familyName = 'خاندان ما'): BookSettings {
  return {
    title: `شجره‌نامه ${familyName}`,
    subtitle: 'یادنامه ریشه‌ها، نسل‌ها و خاطرات ماندگار',
    familyName,
    author: 'تدوین و گردآوری خانوادگی',
    publicationYear: '۱۴۰۵',
    preface:
      'این کتاب برای پاسداشت نام و یاد نیاکان، ثبت پیوندهای خویشاوندی و انتقال خاطرات و ریشه‌های خانوادگی به نسل‌های آینده گردآوری شده است.',
    coverTheme: 'classic-gold',
    pageSize: 'A4',
    includeCover: true,
    includeOpeningPage: true,
    openingPhrase: DEFAULT_OPENING_PHRASE,
    openingPoem: DEFAULT_OPENING_POEM,
    headingFont: 'vazirmatn',
    fontSize: 'md',
    bioLayout: 'single',
    duplexGutter: true,
    includePreface: true,
    includeToc: true,
    includeTreeDiagram: true,
    includeStatsPage: true,
    includeChapters: true,
    includeMemorialPage: true,
    includeTimeline: true,
    includeGallery: true,
    includeIndex: true,
    keepsakePagesCount: 2,
    includeQrCode: true,
    qrCodeUrl: 'https://hidooch980.github.io/shajareh-negar/',
  };
}

export function normalizeProject(project: FamilyProject): FamilyProject {
  return {
    ...project,
    people: Array.isArray(project.people) ? project.people : [],
    gallery: Array.isArray(project.gallery) ? project.gallery : [],
    bookSettings: project.bookSettings ?? defaultBookSettings(project.name || 'خاندان ما'),
  };
}

export function createEmptyProject(name = 'شجره‌نامه جدید'): FamilyProject {
  const now = new Date().toISOString();
  return {
    id: 'proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    name,
    description: 'پروژه شجره‌نامه خانوادگی',
    createdAt: now,
    updatedAt: now,
    people: [],
    gallery: [],
    bookSettings: defaultBookSettings(name),
  };
}


function parseMarriages(raw: unknown): MarriageRecord[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const list: MarriageRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    if (typeof m.spouseId !== 'string' || !m.spouseId.trim()) continue;
    const status = isValidMarriageStatus(m.status) ? m.status : 'married';
    const marriageDate = typeof m.marriageDate === 'string' && m.marriageDate.trim() ? m.marriageDate.trim() : undefined;
    const endDate = status !== 'married' && typeof m.endDate === 'string' && m.endDate.trim() ? m.endDate.trim() : undefined;
    list.push({
      spouseId: m.spouseId.trim(),
      status,
      ...(marriageDate ? { marriageDate } : {}),
      ...(endDate ? { endDate } : {}),
    });
  }
  return list.length > 0 ? list : undefined;
}

function parseVoiceMemories(raw: unknown): VoiceMemory[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const list: VoiceMemory[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const v = item as Record<string, unknown>;
    if (typeof v.id === 'string' && typeof v.title === 'string' && typeof v.audioUrl === 'string') {
      list.push({
        id: v.id,
        title: v.title,
        audioUrl: v.audioUrl,
        recordedAt: typeof v.recordedAt === 'string' ? v.recordedAt : new Date().toISOString(),
        durationSec:
          typeof v.durationSec === 'number' && Number.isFinite(v.durationSec)
            ? v.durationSec
            : undefined,
        recordedBy: typeof v.recordedBy === 'string' ? v.recordedBy : undefined,
      });
    }
  }
  return list.length > 0 ? list : undefined;
}

export function validateProjectPayload(raw: unknown): FamilyProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== 'string' || !Array.isArray(obj.people)) return null;

  const seenIds = new Set<string>();
  const rawPeople: Person[] = [];
  for (const item of obj.people) {
    if (!item || typeof item !== 'object') return null;
    const p = item as Record<string, unknown>;
    if (typeof p.id !== 'string' || !p.id.trim() || typeof p.fullName !== 'string') return null;
    if (p.gender !== 'male' && p.gender !== 'female') return null;
    if (seenIds.has(p.id)) continue;
    seenIds.add(p.id);

    rawPeople.push({
      id: p.id,
      fullName: p.fullName,
      nickname: typeof p.nickname === 'string' ? p.nickname : undefined,
      gender: p.gender,
      birthDate: typeof p.birthDate === 'string' ? p.birthDate : undefined,
      birthPlace: typeof p.birthPlace === 'string' ? p.birthPlace : undefined,
      residence: typeof p.residence === 'string' ? p.residence : undefined,
      lastName: typeof p.lastName === 'string' ? p.lastName : undefined,
      isAlive: typeof p.isAlive === 'boolean' ? p.isAlive : true,
      deathDate: typeof p.deathDate === 'string' ? p.deathDate : undefined,
      deathPlace: typeof p.deathPlace === 'string' ? p.deathPlace : undefined,
      occupation: typeof p.occupation === 'string' ? p.occupation : undefined,
      photo: typeof p.photo === 'string' ? p.photo : undefined,
      biography: typeof p.biography === 'string' ? p.biography : undefined,
      voiceMemories: parseVoiceMemories(p.voiceMemories),
      parentIds: Array.isArray(p.parentIds)
        ? p.parentIds.filter((x): x is string => typeof x === 'string')
        : [],
      spouseIds: Array.isArray(p.spouseIds)
        ? p.spouseIds.filter((x): x is string => typeof x === 'string')
        : [],
      marriages: parseMarriages(p.marriages),
    });
  }

  // Strip self-references, duplicate links, and dangling member IDs for graph integrity
  const people: Person[] = rawPeople.map((p) => {
    const cleanSpouseIds = [...new Set(p.spouseIds)].filter((id) => id !== p.id && seenIds.has(id));
    return {
      ...p,
      parentIds: [...new Set(p.parentIds)].filter((id) => id !== p.id && seenIds.has(id)).slice(0, 2),
      spouseIds: cleanSpouseIds,
      marriages: sanitizeMarriages(p.marriages, cleanSpouseIds),
    };
  });

  const gallery: GalleryItem[] = [];
  if (Array.isArray(obj.gallery)) {
    const seenGalleryIds = new Set<string>();
    for (const g of obj.gallery) {
      if (!g || typeof g !== 'object') continue;
      const gi = g as Record<string, unknown>;
      if (
        typeof gi.id === 'string' &&
        !seenGalleryIds.has(gi.id) &&
        typeof gi.title === 'string' &&
        typeof gi.imageDataUrl === 'string'
      ) {
        seenGalleryIds.add(gi.id);
        gallery.push({
          id: gi.id,
          title: gi.title,
          date: typeof gi.date === 'string' ? gi.date : undefined,
          description: typeof gi.description === 'string' ? gi.description : undefined,
          imageDataUrl: gi.imageDataUrl,
          taggedMemberIds: Array.isArray(gi.taggedMemberIds)
            ? [...new Set(gi.taggedMemberIds.filter((x): x is string => typeof x === 'string' && seenIds.has(x)))]
            : [],
        });
      }
    }
  }

  const bs = (obj.bookSettings && typeof obj.bookSettings === 'object'
    ? obj.bookSettings
    : {}) as Partial<BookSettings>;

  const defaults = defaultBookSettings(obj.name);
  const now = new Date().toISOString();

  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id
        : 'proj_' + Date.now().toString(36),
    name: obj.name.trim() || 'شجره‌نامه واردشده',
    description: typeof obj.description === 'string' ? obj.description : undefined,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : now,
    people,
    gallery,
    bookSettings: {
      ...defaults,
      ...bs,
    },
  };
}

export function serializeProjectJson(project: FamilyProject): string {
  return JSON.stringify(project, null, 2);
}

export function parseProjectJson(jsonText: string): { project?: FamilyProject; error?: string } {
  try {
    const parsed: unknown = JSON.parse(jsonText);
    const project = validateProjectPayload(parsed);
    if (!project) {
      return { error: 'ساختار فایل JSON با فرمت شجره‌نگار سازگار نیست.' };
    }
    return { project };
  } catch {
    return { error: 'فایل انتخاب‌شده یک JSON معتبر نیست.' };
  }
}

function parseProjectArray(raw: string | null): FamilyProject[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    return parsed
      .map((item) => validateProjectPayload(item))
      .filter((p): p is FamilyProject => Boolean(p));
  } catch {
    return [];
  }
}

function removeLegacyGlobalKeys(): void {
  try {
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(legacyKey);
    }
    localStorage.removeItem(LEGACY_ACTIVE_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Safely migrates any v7.0 legacy global storage into the authenticated user's
 * isolated storage key once, then removes the old shared global keys.
 */
export function migrateLegacyStorageForUser(userId: string): FamilyProject[] | null {
  if (!userId) return null;
  try {
    const userKey = getUserStorageKey(userId);
    const existingUserData = localStorage.getItem(userKey);

    let migrated: FamilyProject[] | null = null;
    if (!existingUserData) {
      for (const legacyKey of LEGACY_STORAGE_KEYS) {
        const legacyRaw = localStorage.getItem(legacyKey);
        const valid = parseProjectArray(legacyRaw);
        if (valid.length > 0) {
          localStorage.setItem(userKey, JSON.stringify(valid));
          migrated = valid;
          break;
        }
      }

      const legacyActive = localStorage.getItem(LEGACY_ACTIVE_KEY);
      if (legacyActive && !localStorage.getItem(getUserActiveKey(userId))) {
        localStorage.setItem(getUserActiveKey(userId), legacyActive);
      }
    }

    // Always clean up old global keys so unauthenticated data never lingers
    removeLegacyGlobalKeys();
    return migrated;
  } catch {
    return null;
  }
}

export const SAMPLE_PROJECT_ID = 'sample_sepehri_family';
const SAMPLE_PERSON_ID_RE = /^p([1-9]|1[0-4])$/;

export function isSampleProject(project: FamilyProject): boolean {
  return (
    project.id === SAMPLE_PROJECT_ID ||
    /^sample_/.test(project.id) ||
    project.name.includes('(نمونه)')
  );
}

export function createEmptyDefaultProject(): FamilyProject {
  const p = createEmptyProject('شجره‌نامه خانوادگی من');
  return { ...p, id: 'my-family-tree' };
}

/**
 * Removes the old built-in sample family tree. A pure sample project is dropped
 * entirely; if the user added their own people inside it, only the sample people
 * are removed and every user-added person is preserved.
 */
export function stripSampleData(projects: FamilyProject[]): FamilyProject[] {
  const out: FamilyProject[] = [];
  for (const project of projects) {
    if (!isSampleProject(project)) {
      out.push(project);
      continue;
    }
    const userPeople = project.people.filter((p) => !SAMPLE_PERSON_ID_RE.test(p.id));
    if (userPeople.length === 0) continue;
    const keep = new Set(userPeople.map((p) => p.id));
    const isSampleName = project.name.includes('(نمونه)');
    out.push({
      ...project,
      name: isSampleName ? 'شجره‌نامه خانوادگی من' : project.name,
      people: userPeople.map((p) => ({
        ...p,
        parentIds: (p.parentIds || []).filter((id) => keep.has(id)),
        spouseIds: (p.spouseIds || []).filter((id) => keep.has(id)),
      })),
      gallery: (project.gallery || []).map((g) => ({
        ...g,
        taggedMemberIds: (g.taggedMemberIds || []).filter((id) => keep.has(id)),
      })),
      bookSettings: isSampleName ? defaultBookSettings('خاندان ما') : project.bookSettings,
    });
  }
  return out;
}

export function loadProjectsFromStorage(
  userId: string,
  fallback: FamilyProject[] = []
): FamilyProject[] {
  if (!userId) return fallback;
  try {
    migrateLegacyStorageForUser(userId);
    const raw = localStorage.getItem(getUserStorageKey(userId));
    const valid = stripSampleData(parseProjectArray(raw));
    return valid.length > 0 ? valid : fallback;
  } catch {
    return fallback;
  }
}

export function saveProjectsToStorage(
  userId: string,
  projects: FamilyProject[]
): { ok: boolean; quotaExceeded?: boolean } {
  if (!userId) return { ok: false };
  try {
    localStorage.setItem(getUserStorageKey(userId), JSON.stringify(projects));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return { ok: false, quotaExceeded: isQuota };
  }
}

export function loadActiveProjectId(userId: string): string | null {
  if (!userId) return null;
  try {
    return localStorage.getItem(getUserActiveKey(userId));
  } catch {
    return null;
  }
}

export function saveActiveProjectId(userId: string, id: string): void {
  if (!userId || !id) return;
  try {
    localStorage.setItem(getUserActiveKey(userId), id);
  } catch {
    // Ignore
  }
}

/**
 * Completely wipes the authenticated user's local family-tree cache (and any
 * legacy global keys) on sign-out / quick lock so zero personal data remains
 * readable on the device.
 */
export function clearUserStorage(userId?: string | null): void {
  try {
    if (userId) {
      localStorage.removeItem(getUserStorageKey(userId));
      localStorage.removeItem(getUserActiveKey(userId));
    }
    removeLegacyGlobalKeys();
  } catch {
    // Ignore storage errors gracefully
  }
}

export function loadThemePreference(): 'light' | 'dark' {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'dark' || v === 'light') return v;
  } catch {
    // Ignore
  }
  return 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}
