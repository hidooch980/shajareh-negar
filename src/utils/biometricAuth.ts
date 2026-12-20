import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { isNativePlatform } from './nativeAndroid';

export const BIOMETRIC_SERVER = 'ir.shajarehnegar.app';
const BIOMETRIC_ENABLED_PREFIX = 'shajareh_biometric_enabled_';
const BIOMETRIC_WEBAUTHN_ID_PREFIX = 'shajareh_biometric_webauthn_id_';
const BIOMETRIC_NATIVE_LOGIN_FLAG = 'shajareh_biometric_native_login_saved';

export interface BiometricAvailability {
  available: boolean;
  kind: 'native' | 'webauthn' | 'none';
}

export interface BiometricResult {
  ok: boolean;
  error?: string;
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const buf = new ArrayBuffer(bin.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(length);
  const arr = new Uint8Array(buf);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return arr;
}

/**
 * Checks whether biometric authentication (Android BiometricPrompt or WebAuthn platform
 * authenticator) is available on this device.
 */
export async function isBiometricAvailable(): Promise<BiometricAvailability> {
  if (isNativePlatform()) {
    try {
      const res = await NativeBiometric.isAvailable({ useFallback: true });
      return {
        available: Boolean(res?.isAvailable),
        kind: res?.isAvailable ? 'native' : 'none',
      };
    } catch {
      return { available: false, kind: 'none' };
    }
  }

  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.PublicKeyCredential !== 'undefined' &&
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      const available =
        await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      return {
        available,
        kind: available ? 'webauthn' : 'none',
      };
    }
  } catch {
    // Ignore unsupported WebAuthn checks
  }

  return { available: false, kind: 'none' };
}

export function isBiometricEnabled(userId: string | null | undefined): boolean {
  if (!userId) return false;
  const st = getStorage();
  return st?.getItem(`${BIOMETRIC_ENABLED_PREFIX}${userId}`) === '1';
}

export function hasStoredBiometricLogin(): boolean {
  if (!isNativePlatform()) return false;
  const st = getStorage();
  return st?.getItem(BIOMETRIC_NATIVE_LOGIN_FLAG) === '1';
}

/**
 * Saves credentials securely in the native Android Keystore (NEVER in localStorage)
 * so the user can sign in from AuthGateScreen with fingerprint.
 */
export async function saveNativeBiometricLoginCredentials(
  email: string,
  password: string
): Promise<boolean> {
  if (!isNativePlatform()) return false;
  try {
    const avail = await isBiometricAvailable();
    if (!avail.available || avail.kind !== 'native') return false;
    await NativeBiometric.setCredentials({
      username: email.trim(),
      password,
      server: BIOMETRIC_SERVER,
    });
    getStorage()?.setItem(BIOMETRIC_NATIVE_LOGIN_FLAG, '1');
    return true;
  } catch {
    return false;
  }
}

export async function clearNativeBiometricLoginCredentials(): Promise<void> {
  getStorage()?.removeItem(BIOMETRIC_NATIVE_LOGIN_FLAG);
  if (!isNativePlatform()) return;
  try {
    await NativeBiometric.deleteCredentials({ server: BIOMETRIC_SERVER });
  } catch {
    // Ignore if no credentials were stored
  }
}

/**
 * Prompts native biometric authentication and retrieves encrypted credentials
 * from Android Keystore for one-tap fingerprint login on AuthGateScreen.
 */
export async function loginWithBiometricCredentials(): Promise<{
  email: string;
  password: string;
} | null> {
  if (!isNativePlatform()) return null;
  await NativeBiometric.verifyIdentity({
    title: 'ورود با اثر انگشت',
    subtitle: 'شجره‌نگار',
    description: 'برای ورود امن به حساب کاربری، اثر انگشت خود را لمس کنید',
    reason: 'ورود به حساب شجره‌نگار با اثر انگشت',
    negativeButtonText: 'انصراف',
    useFallback: true,
    maxAttempts: 3,
  });

  const creds = await NativeBiometric.getCredentials({ server: BIOMETRIC_SERVER });
  if (!creds?.username || !creds?.password) {
    return null;
  }
  return { email: creds.username, password: creds.password };
}

/**
 * Enables fingerprint / biometric unlock for the given user.
 */
export async function enableBiometric(
  userId: string,
  email?: string | null,
  credentials?: { email: string; password: string }
): Promise<BiometricResult> {
  const avail = await isBiometricAvailable();
  if (!avail.available || avail.kind === 'none') {
    return {
      ok: false,
      error: 'این دستگاه از حسگر اثر انگشت یا احراز هویت بیومتریک پشتیبانی نمی‌کند.',
    };
  }

  const st = getStorage();

  if (avail.kind === 'native') {
    try {
      await NativeBiometric.verifyIdentity({
        title: 'فعال‌سازی اثر انگشت',
        subtitle: 'شجره‌نگار',
        description: 'برای فعال‌سازی قفل و ورود با اثر انگشت، حسگر را لمس کنید',
        reason: 'تأیید اثر انگشت برای فعال‌سازی',
        negativeButtonText: 'انصراف',
        useFallback: true,
        maxAttempts: 3,
      });
      if (credentials?.email && credentials?.password) {
        await saveNativeBiometricLoginCredentials(credentials.email, credentials.password);
      }
      st?.setItem(`${BIOMETRIC_ENABLED_PREFIX}${userId}`, '1');
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'تأیید اثر انگشت لغو شد یا ناموفق بود.',
      };
    }
  }

  // WebAuthn platform authenticator fallback for mobile Chrome / Safari / PWA
  try {
    if (!navigator.credentials?.create) {
      return { ok: false, error: 'مرورگر فعلی از WebAuthn پشتیبانی نمی‌کند.' };
    }
    const userIdBytes = new TextEncoder().encode(userId.slice(0, 64));
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: 'شجره‌نگار' },
        user: {
          id: userIdBytes,
          name: email || userId,
          displayName: email || 'کاربر شجره‌نگار',
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!cred?.rawId) {
      return { ok: false, error: 'ثبت کلید بیومتریک مرورگر انجام نشد.' };
    }

    st?.setItem(`${BIOMETRIC_WEBAUTHN_ID_PREFIX}${userId}`, toBase64(new Uint8Array(cred.rawId)));
    st?.setItem(`${BIOMETRIC_ENABLED_PREFIX}${userId}`, '1');
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'فعال‌سازی اثر انگشت لغو شد یا در این مرورگر در دسترس نیست.',
    };
  }
}

export async function disableBiometric(userId: string): Promise<void> {
  const st = getStorage();
  st?.removeItem(`${BIOMETRIC_ENABLED_PREFIX}${userId}`);
  st?.removeItem(`${BIOMETRIC_WEBAUTHN_ID_PREFIX}${userId}`);
  await clearNativeBiometricLoginCredentials();
}

/**
 * Prompts the user to unlock the app using fingerprint / platform biometrics.
 */
export async function authenticateWithBiometric(
  userId: string,
  reason = 'برای باز کردن قفل شجره‌نگار، اثر انگشت خود را لمس کنید'
): Promise<BiometricResult> {
  if (isNativePlatform()) {
    try {
      await NativeBiometric.verifyIdentity({
        title: 'باز کردن قفل شجره‌نگار',
        subtitle: 'احراز هویت امن',
        description: reason,
        reason,
        negativeButtonText: 'انصراف',
        useFallback: true,
        maxAttempts: 3,
      });
      return { ok: true };
    } catch {
      return { ok: false, error: 'احراز هویت با اثر انگشت انجام نشد.' };
    }
  }

  // WebAuthn verification
  try {
    const st = getStorage();
    const savedId = st?.getItem(`${BIOMETRIC_WEBAUTHN_ID_PREFIX}${userId}`);
    if (!savedId || !navigator.credentials?.get) {
      return { ok: false, error: 'اثر انگشت برای این مرورگر تنظیم نشده است.' };
    }
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [
          {
            id: fromBase64(savedId),
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    });
    return assertion ? { ok: true } : { ok: false, error: 'احراز هویت بیومتریک ناموفق بود.' };
  } catch {
    return { ok: false, error: 'احراز هویت با اثر انگشت لغو شد یا ناموفق بود.' };
  }
}
