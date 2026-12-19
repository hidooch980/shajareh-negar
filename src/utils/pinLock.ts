const PIN_STORAGE_PREFIX = 'shajareh_negar_pin_v1_';
const IDLE_STORAGE_PREFIX = 'shajareh_negar_idle_v1_';

export type IdleTimeoutMinutes = 0 | 5 | 15 | 30;
export const IDLE_TIMEOUT_OPTIONS: IdleTimeoutMinutes[] = [0, 5, 15, 30];
export const PIN_PBKDF2_ITERATIONS = 100_000;
export const MAX_PIN_ATTEMPTS = 5;
export const PIN_COOLDOWN_MS = 30_000;

interface StoredPinRecord {
  version: 1;
  alg: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  hash: string;
  updatedAt: string;
}

const PERSIAN_TO_ASCII: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export function normalizePinDigits(input: string): string {
  return input
    .trim()
    .replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_TO_ASCII[ch] ?? ch);
}

export function isValidPinFormat(pin: string): boolean {
  const normalized = normalizePinDigits(pin);
  return /^[0-9]{4,6}$/.test(normalized);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivePinHash(pin: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('مرورگر از رمزنگاری Web Crypto پشتیبانی نمی‌کند.');
  }
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return new Uint8Array(derived);
}

function getPinStorageKey(userId: string): string {
  return `${PIN_STORAGE_PREFIX}${userId}`;
}

function getIdleStorageKey(userId: string): string {
  return `${IDLE_STORAGE_PREFIX}${userId}`;
}

export function hasUserPin(userId?: string | null): boolean {
  if (!userId) return false;
  try {
    const raw = localStorage.getItem(getPinStorageKey(userId));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredPinRecord>;
    return Boolean(parsed && parsed.version === 1 && parsed.salt && parsed.hash);
  } catch {
    return false;
  }
}

export async function setUserPin(userId: string, pin: string): Promise<void> {
  if (!userId) throw new Error('شناسه کاربر نامعتبر است.');
  const normalized = normalizePinDigits(pin);
  if (!isValidPinFormat(normalized)) {
    throw new Error('پین‌کد باید بین ۴ تا ۶ رقم باشد.');
  }
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const hashBytes = await derivePinHash(normalized, salt, PIN_PBKDF2_ITERATIONS);

  const record: StoredPinRecord = {
    version: 1,
    alg: 'PBKDF2-SHA256',
    iterations: PIN_PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    hash: bytesToBase64(hashBytes),
    updatedAt: new Date().toISOString(),
  };

  localStorage.setItem(getPinStorageKey(userId), JSON.stringify(record));
}

export async function verifyUserPin(userId: string, pin: string): Promise<boolean> {
  if (!userId) return false;
  const normalized = normalizePinDigits(pin);
  if (!isValidPinFormat(normalized)) return false;

  try {
    const raw = localStorage.getItem(getPinStorageKey(userId));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<StoredPinRecord>;
    if (!parsed || parsed.version !== 1 || !parsed.salt || !parsed.hash || !parsed.iterations) {
      return false;
    }
    const salt = base64ToBytes(parsed.salt);
    const expectedHash = base64ToBytes(parsed.hash);
    const actualHash = await derivePinHash(normalized, salt, parsed.iterations);
    return constantTimeEqual(actualHash, expectedHash);
  } catch {
    return false;
  }
}

export function clearUserPin(userId?: string | null): void {
  if (!userId) return;
  try {
    localStorage.removeItem(getPinStorageKey(userId));
  } catch {
    // Ignore storage errors
  }
}

export function getIdleTimeoutMinutes(userId?: string | null): IdleTimeoutMinutes {
  if (!userId) return 0;
  try {
    const raw = localStorage.getItem(getIdleStorageKey(userId));
    const parsed = Number(raw);
    if (parsed === 5 || parsed === 15 || parsed === 30) return parsed;
    return 0;
  } catch {
    return 0;
  }
}

export function setIdleTimeoutMinutes(userId: string, minutes: IdleTimeoutMinutes): void {
  if (!userId) return;
  try {
    localStorage.setItem(getIdleStorageKey(userId), String(minutes));
  } catch {
    // Ignore storage errors
  }
}
