import { FamilyProject } from '../types/family';
import { parseProjectJson, serializeProjectJson } from './storage';

export const ENCRYPTED_BACKUP_FORMAT = 'shajareh-negar-encrypted-v1';
export const ENCRYPTED_BACKUP_ITERATIONS = 250_000;

export interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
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

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
  usage: KeyUsage[]
): Promise<CryptoKey> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('مرورگر از رمزنگاری Web Crypto پشتیبانی نمی‌کند.');
  }
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage
  );
}

export async function encryptProjectBackup(
  project: FamilyProject,
  password: string
): Promise<string> {
  if (!password || password.length < 6) {
    throw new Error('رمز فایل پشتیبان باید حداقل ۶ کاراکتر باشد.');
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('مرورگر از رمزنگاری AES-256 پشتیبانی نمی‌کند.');
  }

  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(password, salt, ENCRYPTED_BACKUP_ITERATIONS, ['encrypt']);
  const plaintext = new TextEncoder().encode(serializeProjectJson(project));
  const encryptedBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintext
  );

  const envelope: EncryptedBackupEnvelope = {
    format: ENCRYPTED_BACKUP_FORMAT,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: ENCRYPTED_BACKUP_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };

  return JSON.stringify(envelope, null, 2);
}

export async function decryptProjectBackup(
  rawEnvelopeJson: string,
  password: string
): Promise<{ project: FamilyProject | null; error?: string }> {
  if (!password) {
    return { project: null, error: 'لطفاً رمز عبور فایل پشتیبان را وارد کنید.' };
  }

  let parsed: Partial<EncryptedBackupEnvelope>;
  try {
    parsed = JSON.parse(rawEnvelopeJson) as Partial<EncryptedBackupEnvelope>;
  } catch {
    return { project: null, error: 'ساختار فایل پشتیبان رمزنگاری‌شده معتبر نیست.' };
  }

  if (
    !parsed ||
    parsed.format !== ENCRYPTED_BACKUP_FORMAT ||
    parsed.alg !== 'AES-256-GCM' ||
    parsed.kdf !== 'PBKDF2-SHA256' ||
    typeof parsed.iterations !== 'number' ||
    parsed.iterations < 10_000 ||
    typeof parsed.salt !== 'string' ||
    typeof parsed.iv !== 'string' ||
    typeof parsed.ciphertext !== 'string'
  ) {
    return {
      project: null,
      error: 'این فایل یک پشتیبان رمزنگاری‌شده معتبر شجره‌نگار (.shajareh.enc) نیست.',
    };
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    return { project: null, error: 'مرورگر از رمزگشایی AES-256 پشتیبانی نمی‌کند.' };
  }

  try {
    const salt = base64ToBytes(parsed.salt);
    const iv = base64ToBytes(parsed.iv);
    const ciphertext = base64ToBytes(parsed.ciphertext);

    const key = await deriveAesKey(password, salt, parsed.iterations, ['decrypt']);
    const decryptedBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    const jsonText = new TextDecoder().decode(decryptedBuf);
    const res = parseProjectJson(jsonText);
    return { project: res.project ?? null, error: res.error };
  } catch {
    return {
      project: null,
      error: 'رمز عبور اشتباه است یا فایل پشتیبان دستکاری/خراب شده است.',
    };
  }
}
