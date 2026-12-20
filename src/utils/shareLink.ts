import {
  BookSettings,
  FamilyProject,
  Gender,
  MarriageRecord,
  MarriageStatus,
  Person,
} from '../types/family';

export const SHARE_HASH_PREFIX = '#share=';
export const SAFE_SHARE_URL_LIMIT = 28_000;
export const DEFAULT_SHARE_BASE_URL = 'https://hidooch980.github.io/shajareh-negar/';

export interface SharePrivacyOptions {
  hideLivingDetails: boolean;
  hideNotes: boolean;
  hidePhotos?: boolean;
}

export interface SharedTreePayload {
  v: 1;
  name: string;
  description?: string;
  familyName?: string;
  createdAt: string;
  privacy: {
    hideLivingDetails: boolean;
    hideNotes: boolean;
  };
  maskedCount: number;
  people: Person[];
}

export interface EncodedShareResult {
  hash: string;
  url: string;
  encodedLength: number;
  byteLength: number;
  compressed: boolean;
  exceedsUrlLimit: boolean;
  maskedCount: number;
  includedCount: number;
}

type CompactMarriage = [string, 'm' | 'w' | 'd', string?, string?];

interface CompactPerson {
  i: string;
  n: string;
  l?: string;
  k?: string;
  g: 'm' | 'f';
  a: 1 | 0;
  bd?: string;
  bp?: string;
  dd?: string;
  dp?: string;
  r?: string;
  c?: string;
  sb?: string;
  o?: string;
  b?: string;
  p?: string[];
  s?: string[];
  m?: CompactMarriage[];
}

interface CompactPayload {
  v: 1;
  n: string;
  d?: string;
  fn?: string;
  cr: string;
  pr: [0 | 1, 0 | 1];
  mc: number;
  pl: CompactPerson[];
}

function statusToCode(status: MarriageStatus): 'm' | 'w' | 'd' {
  if (status === 'widowed') return 'w';
  if (status === 'divorced') return 'd';
  return 'm';
}

function codeToStatus(code: string): MarriageStatus {
  if (code === 'w') return 'widowed';
  if (code === 'd') return 'divorced';
  return 'married';
}

/**
 * Applies privacy masking to a list of people prior to sharing.
 *
 * - Strips heavy media (photos & voiceMemories) when hidePhotos !== false
 *   so share links stay compact and never leak private media.
 * - When hideLivingDetails is true, living people (isAlive === true) have personal
 *   identifying details stripped (birthDate, birthPlace, residence, occupation,
 *   nickname, biography, marriage dates) while keeping name, gender, clan/subBranch,
 *   and structural family links intact.
 * - Deceased ancestors retain full heritage dates & biography (unless hideNotes is true).
 */
export function applyPrivacyMask(
  people: Person[],
  options: SharePrivacyOptions
): { people: Person[]; maskedCount: number } {
  const hidePhotos = options.hidePhotos !== false;
  let maskedCount = 0;

  const masked = people.map((p) => {
    const isLivingMasked = options.hideLivingDetails && p.isAlive;
    if (isLivingMasked) maskedCount += 1;

    const cleanMarriages: MarriageRecord[] | undefined =
      p.marriages && p.marriages.length > 0
        ? p.marriages.map((m) =>
            isLivingMasked
              ? { spouseId: m.spouseId, status: m.status }
              : {
                  spouseId: m.spouseId,
                  status: m.status,
                  ...(m.marriageDate ? { marriageDate: m.marriageDate } : {}),
                  ...(m.endDate ? { endDate: m.endDate } : {}),
                }
          )
        : undefined;

    const base: Person = {
      id: p.id,
      fullName: p.fullName,
      gender: p.gender,
      isAlive: p.isAlive,
      parentIds: [...(p.parentIds ?? [])],
      spouseIds: [...(p.spouseIds ?? [])],
      ...(p.lastName ? { lastName: p.lastName } : {}),
      ...(p.clan ? { clan: p.clan } : {}),
      ...(p.subBranch ? { subBranch: p.subBranch } : {}),
      ...(cleanMarriages ? { marriages: cleanMarriages } : {}),
    };

    if (!hidePhotos && p.photo) {
      base.photo = p.photo;
    }

    if (!isLivingMasked) {
      if (p.nickname) base.nickname = p.nickname;
      if (p.birthDate) base.birthDate = p.birthDate;
      if (p.birthPlace) base.birthPlace = p.birthPlace;
      if (p.residence) base.residence = p.residence;
      if (p.occupation) base.occupation = p.occupation;
      if (!p.isAlive) {
        if (p.deathDate) base.deathDate = p.deathDate;
        if (p.deathPlace) base.deathPlace = p.deathPlace;
      }
      if (!options.hideNotes && p.biography) {
        base.biography = p.biography;
      }
    }

    return base;
  });

  return { people: masked, maskedCount };
}

function toCompactPayload(payload: SharedTreePayload): CompactPayload {
  return {
    v: 1,
    n: payload.name,
    ...(payload.description ? { d: payload.description } : {}),
    ...(payload.familyName ? { fn: payload.familyName } : {}),
    cr: payload.createdAt,
    pr: [payload.privacy.hideLivingDetails ? 1 : 0, payload.privacy.hideNotes ? 1 : 0],
    mc: payload.maskedCount,
    pl: payload.people.map((p) => {
      const cp: CompactPerson = {
        i: p.id,
        n: p.fullName,
        g: p.gender === 'female' ? 'f' : 'm',
        a: p.isAlive ? 1 : 0,
      };
      if (p.lastName) cp.l = p.lastName;
      if (p.nickname) cp.k = p.nickname;
      if (p.birthDate) cp.bd = p.birthDate;
      if (p.birthPlace) cp.bp = p.birthPlace;
      if (p.deathDate) cp.dd = p.deathDate;
      if (p.deathPlace) cp.dp = p.deathPlace;
      if (p.residence) cp.r = p.residence;
      if (p.clan) cp.c = p.clan;
      if (p.subBranch) cp.sb = p.subBranch;
      if (p.occupation) cp.o = p.occupation;
      if (p.biography) cp.b = p.biography;
      if (p.parentIds.length > 0) cp.p = p.parentIds;
      if (p.spouseIds.length > 0) cp.s = p.spouseIds;
      if (p.marriages && p.marriages.length > 0) {
        cp.m = p.marriages.map((m) => {
          const tuple: CompactMarriage = [m.spouseId, statusToCode(m.status)];
          if (m.marriageDate || m.endDate) tuple.push(m.marriageDate ?? '');
          if (m.endDate) tuple.push(m.endDate);
          return tuple;
        });
      }
      return cp;
    }),
  };
}

function fromCompactPayload(raw: unknown): SharedTreePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.v !== 1 || typeof obj.n !== 'string' || !Array.isArray(obj.pl)) {
    return null;
  }

  const people: Person[] = [];
  for (const item of obj.pl) {
    if (!item || typeof item !== 'object') continue;
    const cp = item as Record<string, unknown>;
    if (typeof cp.i !== 'string' || typeof cp.n !== 'string') continue;

    const gender: Gender = cp.g === 'f' ? 'female' : 'male';
    const isAlive = cp.a !== 0;
    const person: Person = {
      id: cp.i,
      fullName: cp.n,
      gender,
      isAlive,
      parentIds: Array.isArray(cp.p) ? cp.p.filter((x): x is string => typeof x === 'string') : [],
      spouseIds: Array.isArray(cp.s) ? cp.s.filter((x): x is string => typeof x === 'string') : [],
    };
    if (typeof cp.l === 'string') person.lastName = cp.l;
    if (typeof cp.k === 'string') person.nickname = cp.k;
    if (typeof cp.bd === 'string') person.birthDate = cp.bd;
    if (typeof cp.bp === 'string') person.birthPlace = cp.bp;
    if (typeof cp.dd === 'string') person.deathDate = cp.dd;
    if (typeof cp.dp === 'string') person.deathPlace = cp.dp;
    if (typeof cp.r === 'string') person.residence = cp.r;
    if (typeof cp.c === 'string') person.clan = cp.c;
    if (typeof cp.sb === 'string') person.subBranch = cp.sb;
    if (typeof cp.o === 'string') person.occupation = cp.o;
    if (typeof cp.b === 'string') person.biography = cp.b;
    if (Array.isArray(cp.m)) {
      const marriages: MarriageRecord[] = [];
      for (const m of cp.m) {
        if (!Array.isArray(m) || typeof m[0] !== 'string') continue;
        const rec: MarriageRecord = {
          spouseId: m[0],
          status: codeToStatus(typeof m[1] === 'string' ? m[1] : 'm'),
        };
        if (typeof m[2] === 'string' && m[2]) rec.marriageDate = m[2];
        if (typeof m[3] === 'string' && m[3]) rec.endDate = m[3];
        marriages.push(rec);
      }
      if (marriages.length > 0) person.marriages = marriages;
    }
    people.push(person);
  }

  const pr = Array.isArray(obj.pr) ? obj.pr : [1, 0];
  return {
    v: 1,
    name: obj.n,
    description: typeof obj.d === 'string' ? obj.d : undefined,
    familyName: typeof obj.fn === 'string' ? obj.fn : undefined,
    createdAt: typeof obj.cr === 'string' ? obj.cr : new Date().toISOString(),
    privacy: {
      hideLivingDetails: pr[0] !== 0,
      hideNotes: pr[1] === 1,
    },
    maskedCount: typeof obj.mc === 'number' && Number.isFinite(obj.mc) ? obj.mc : 0,
    people,
  };
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function compressDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    await writer.write(new Uint8Array(data));
    await writer.close();
    const reader = cs.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

async function decompressDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    await writer.write(new Uint8Array(data));
    await writer.close();
    const reader = ds.readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        total += value.byteLength;
      }
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

export function extractShareToken(hashOrUrl: string): string | null {
  if (!hashOrUrl || typeof hashOrUrl !== 'string') return null;
  const trimmed = hashOrUrl.trim();
  if (!trimmed) return null;

  const idx = trimmed.indexOf(SHARE_HASH_PREFIX);
  if (idx >= 0) {
    const after = trimmed.slice(idx + SHARE_HASH_PREFIX.length);
    return after.split('&')[0]?.trim() || null;
  }
  if (trimmed.startsWith('share=')) {
    return trimmed.slice('share='.length).split('&')[0]?.trim() || null;
  }
  if (trimmed.startsWith('z.') || trimmed.startsWith('u.')) {
    return trimmed;
  }
  return null;
}

export function resolveShareBaseUrl(baseUrl?: string): string {
  if (baseUrl && baseUrl.trim()) {
    return baseUrl.split('#')[0];
  }
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, host, pathname } = window.location;
    if (protocol === 'http:' || protocol === 'https:') {
      return protocol + '//' + host + pathname;
    }
  }
  return DEFAULT_SHARE_BASE_URL;
}

export async function encodeSharePayload(
  project: FamilyProject,
  options?: Partial<SharePrivacyOptions>,
  baseUrl?: string
): Promise<EncodedShareResult> {
  const privacy: SharePrivacyOptions = {
    hideLivingDetails: options?.hideLivingDetails ?? true,
    hideNotes: options?.hideNotes ?? false,
    hidePhotos: true,
  };

  const safePeople = Array.isArray(project?.people) ? project.people : [];
  const { people: maskedPeople, maskedCount } = applyPrivacyMask(safePeople, privacy);
  const payload: SharedTreePayload = {
    v: 1,
    name: project.name,
    description: project.description,
    familyName: project.bookSettings?.familyName,
    createdAt: new Date().toISOString(),
    privacy: {
      hideLivingDetails: privacy.hideLivingDetails,
      hideNotes: privacy.hideNotes,
    },
    maskedCount,
    people: maskedPeople,
  };

  const json = JSON.stringify(toCompactPayload(payload));
  const utf8Bytes = new TextEncoder().encode(json);
  const compressedBytes = await compressDeflateRaw(utf8Bytes);

  let token: string;
  let compressed = false;
  let byteLength = utf8Bytes.byteLength;

  if (compressedBytes && compressedBytes.byteLength < utf8Bytes.byteLength) {
    token = 'z.' + bytesToBase64Url(compressedBytes);
    compressed = true;
    byteLength = compressedBytes.byteLength;
  } else {
    token = 'u.' + bytesToBase64Url(utf8Bytes);
  }

  const hash = SHARE_HASH_PREFIX + token;
  const url = resolveShareBaseUrl(baseUrl) + hash;

  return {
    hash,
    url,
    encodedLength: hash.length,
    byteLength,
    compressed,
    exceedsUrlLimit: hash.length > SAFE_SHARE_URL_LIMIT,
    maskedCount,
    includedCount: maskedPeople.length,
  };
}

export async function decodeSharePayload(hashOrUrl: string): Promise<SharedTreePayload | null> {
  const token = extractShareToken(hashOrUrl);
  if (!token || token.length < 3) return null;

  const prefix = token.slice(0, 2);
  const encodedBody = token.slice(2);
  if (!encodedBody) return null;

  try {
    const rawBytes = base64UrlToBytes(encodedBody);
    let jsonBytes: Uint8Array | null = null;

    if (prefix === 'z.') {
      jsonBytes = await decompressDeflateRaw(rawBytes);
    } else if (prefix === 'u.') {
      jsonBytes = rawBytes;
    } else {
      return null;
    }

    if (!jsonBytes) return null;
    const jsonText = new TextDecoder().decode(jsonBytes);
    const parsed: unknown = JSON.parse(jsonText);
    return fromCompactPayload(parsed);
  } catch {
    return null;
  }
}

export function buildReadOnlySnapshotJson(
  project: FamilyProject,
  options?: Partial<SharePrivacyOptions>
): string {
  const privacy: SharePrivacyOptions = {
    hideLivingDetails: options?.hideLivingDetails ?? true,
    hideNotes: options?.hideNotes ?? false,
    hidePhotos: true,
  };
  const safePeople = Array.isArray(project?.people) ? project.people : [];
  const { people: maskedPeople, maskedCount } = applyPrivacyMask(safePeople, privacy);
  const payload: SharedTreePayload = {
    v: 1,
    name: project.name,
    description: project.description,
    familyName: project.bookSettings?.familyName,
    createdAt: new Date().toISOString(),
    privacy: {
      hideLivingDetails: privacy.hideLivingDetails,
      hideNotes: privacy.hideNotes,
    },
    maskedCount,
    people: maskedPeople,
  };
  return JSON.stringify(
    {
      format: 'shajareh-negar-readonly-view',
      ...payload,
    },
    null,
    2
  );
}

export function parseReadOnlySnapshotJson(jsonText: string): SharedTreePayload | null {
  try {
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.v !== 1 || typeof parsed.name !== 'string' || !Array.isArray(parsed.people)) {
      return null;
    }
    const privacyObj = (parsed.privacy ?? {}) as Record<string, unknown>;
    return {
      v: 1,
      name: parsed.name,
      description: typeof parsed.description === 'string' ? parsed.description : undefined,
      familyName: typeof parsed.familyName === 'string' ? parsed.familyName : undefined,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
      privacy: {
        hideLivingDetails: privacyObj.hideLivingDetails !== false,
        hideNotes: privacyObj.hideNotes === true,
      },
      maskedCount: typeof parsed.maskedCount === 'number' ? parsed.maskedCount : 0,
      people: parsed.people as Person[],
    };
  } catch {
    return null;
  }
}

export function sharedPayloadToProject(payload: SharedTreePayload): FamilyProject {
  const familyName = payload.familyName || payload.name;
  const bookSettings: BookSettings = {
    title: 'شجره‌نامه خاندان ' + familyName,
    subtitle: 'نسخه اشتراک‌گذاری‌شده (فقط‌خواندنی)',
    familyName,
    author: 'شجره‌نگار',
    publicationYear: '',
    preface: payload.description || '',
    coverTheme: 'classic-gold',
    pageSize: 'A4',
    includeCover: true,
    includePreface: Boolean(payload.description),
    includeToc: true,
    includeTreeDiagram: true,
    includeChapters: true,
    includeTimeline: true,
    includeGallery: false,
    includeIndex: true,
    includeQrCode: false,
    qrCodeUrl: '',
  };

  return {
    id: 'shared-readonly-project',
    name: payload.name,
    description: payload.description,
    createdAt: payload.createdAt,
    updatedAt: payload.createdAt,
    people: payload.people,
    gallery: [],
    bookSettings,
    accessRole: 'viewer',
  };
}
