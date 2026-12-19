import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearUserPin,
  getIdleTimeoutMinutes,
  hasUserPin,
  isValidPinFormat,
  normalizePinDigits,
  setIdleTimeoutMinutes,
  setUserPin,
  verifyUserPin,
} from '../utils/pinLock';

function installMockLocalStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => void store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      },
    },
    configurable: true,
  });
  return store;
}

describe('pinLock (v8.0 PBKDF2-SHA256 PIN & Idle Auto-Lock)', () => {
  let store: Map<string, string>;

  beforeEach(() => {
    store = installMockLocalStorage();
  });

  it('validates 4-6 digit PINs and normalizes Persian digits', () => {
    expect(normalizePinDigits('۱۲۳۴')).toBe('1234');
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('۱۲۳۴۵۶')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('1234567')).toBe(false);
    expect(isValidPinFormat('12ab')).toBe(false);
  });

  it('stores salted PBKDF2-SHA256 hash (never plaintext) and verifies correctly', async () => {
    expect(hasUserPin('user-a')).toBe(false);
    await setUserPin('user-a', '4829');
    expect(hasUserPin('user-a')).toBe(true);

    // Ensure plaintext PIN is never stored anywhere in localStorage
    const serializedAll = [...store.values()].join(' ');
    expect(serializedAll).not.toContain('4829');
    expect(serializedAll).toContain('PBKDF2-SHA256');

    expect(await verifyUserPin('user-a', '4829')).toBe(true);
    expect(await verifyUserPin('user-a', '۴۸۲۹')).toBe(true);
    expect(await verifyUserPin('user-a', '0000')).toBe(false);
    expect(await verifyUserPin('user-b', '4829')).toBe(false);

    clearUserPin('user-a');
    expect(hasUserPin('user-a')).toBe(false);
  });

  it('persists configurable idle auto-lock timeout per user', () => {
    expect(getIdleTimeoutMinutes('user-a')).toBe(0);
    setIdleTimeoutMinutes('user-a', 15);
    expect(getIdleTimeoutMinutes('user-a')).toBe(15);
    expect(getIdleTimeoutMinutes('user-b')).toBe(0);
    setIdleTimeoutMinutes('user-a', 30);
    expect(getIdleTimeoutMinutes('user-a')).toBe(30);
  });
});
