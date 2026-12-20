import { beforeEach, describe, expect, it } from 'vitest';
import {
  disableBiometric,
  hasStoredBiometricLogin,
  isBiometricAvailable,
  isBiometricEnabled,
} from '../utils/biometricAuth';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

describe('biometricAuth', () => {
  const storage = new MemoryStorage();

  beforeEach(() => {
    storage.clear();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      writable: true,
      configurable: true,
    });
  });

  it('reports unavailable gracefully in Node/test environment without biometric hardware', async () => {
    const res = await isBiometricAvailable();
    expect(res.available).toBe(false);
    expect(res.kind).toBe('none');
  });

  it('tracks per-user biometric preference and clears it cleanly on disableBiometric', async () => {
    expect(isBiometricEnabled('user-1')).toBe(false);
    storage.setItem('shajareh_biometric_enabled_user-1', '1');
    expect(isBiometricEnabled('user-1')).toBe(true);
    expect(isBiometricEnabled('user-2')).toBe(false);

    await disableBiometric('user-1');
    expect(isBiometricEnabled('user-1')).toBe(false);
  });

  it('returns false for hasStoredBiometricLogin on non-native web environment', () => {
    storage.setItem('shajareh_biometric_native_login_saved', '1');
    expect(hasStoredBiometricLogin()).toBe(false);
  });
});
