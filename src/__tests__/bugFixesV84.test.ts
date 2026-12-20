import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  runOneTimeV84FreshReset,
  V84_FRESH_RESET_KEY,
  validateProjectPayload,
} from '../utils/storage';
import { saveBlobFile } from '../utils/fileDownload';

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

describe('v8.4.0 bug fixes & one-time clean-slate reset', () => {
  const storage = new MemoryStorage();

  beforeEach(() => {
    storage.clear();
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: storage,
        setTimeout: globalThis.setTimeout.bind(globalThis),
      },
      writable: true,
      configurable: true,
    });
  });

  it('validateProjectPayload deduplicates person IDs and strips self/dangling references', () => {
    const payload = {
      id: 'proj_1',
      name: 'خاندان تست',
      people: [
        {
          id: 'p1',
          fullName: 'علی',
          gender: 'male',
          parentIds: ['p1', 'nonexistent'],
          spouseIds: ['p1', 'p2', 'ghost'],
        },
        {
          id: 'p1',
          fullName: 'علی تکراری',
          gender: 'male',
          parentIds: [],
          spouseIds: [],
        },
        {
          id: 'p2',
          fullName: 'زهرا',
          gender: 'female',
          parentIds: ['missing'],
          spouseIds: ['p1'],
        },
      ],
      gallery: [
        {
          id: 'g1',
          title: 'عکس',
          imageDataUrl: 'data:image/png;base64,AA==',
          taggedMemberIds: ['p1', 'ghost', 'p1'],
        },
      ],
    };

    const validated = validateProjectPayload(payload);
    expect(validated).not.toBeNull();
    expect(validated!.people).toHaveLength(2);
    expect(validated!.people[0].parentIds).toEqual([]);
    expect(validated!.people[0].spouseIds).toEqual(['p2']);
    expect(validated!.people[1].parentIds).toEqual([]);
    expect(validated!.gallery[0].taggedMemberIds).toEqual(['p1']);
  });

  it('runOneTimeV84FreshReset wipes legacy project keys once, keeps auth/theme/PIN, and does not wipe later data', () => {
    storage.setItem('shajareh_negar_v1_user_abc', '[{"id":"old"}]');
    storage.setItem('shajareh_negar_active_v1_user_abc', 'old');
    storage.setItem('shajareh_negar_v1', '[{"id":"legacy"}]');
    storage.setItem('shajareh_negar_auth_v1', '{"access_token":"keep-me"}');
    storage.setItem('sb-yonnpxrijajcittwlwtf-auth-token', '{"token":"keep-me"}');
    storage.setItem('shajareh_negar_theme_v1', 'dark');

    // First run wipes project keys and sets flag
    const ranFirst = runOneTimeV84FreshReset();
    expect(ranFirst).toBe(true);
    expect(storage.getItem(V84_FRESH_RESET_KEY)).toBe('1');
    expect(storage.getItem('shajareh_negar_v1_user_abc')).toBeNull();
    expect(storage.getItem('shajareh_negar_active_v1_user_abc')).toBeNull();
    expect(storage.getItem('shajareh_negar_v1')).toBeNull();

    // Auth and theme keys are preserved
    expect(storage.getItem('shajareh_negar_auth_v1')).toBe('{"access_token":"keep-me"}');
    expect(storage.getItem('sb-yonnpxrijajcittwlwtf-auth-token')).toBe('{"token":"keep-me"}');
    expect(storage.getItem('shajareh_negar_theme_v1')).toBe('dark');

    // User saves new project data after v8.4 reset
    storage.setItem('shajareh_negar_v1_user_abc', '[{"id":"new-project"}]');

    // Subsequent runs do NOT wipe the new data
    const ranSecond = runOneTimeV84FreshReset();
    expect(ranSecond).toBe(false);
    expect(storage.getItem('shajareh_negar_v1_user_abc')).toBe('[{"id":"new-project"}]');
  });

  it('saveBlobFile triggers anchor download and delays URL.revokeObjectURL (never synchronous)', async () => {
    const clicked = vi.fn();
    const appended: unknown[] = [];
    const removed: unknown[] = [];
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    const scheduledTimeouts: Array<{ fn: () => void; ms: number }> = [];

    Object.defineProperty(globalThis, 'URL', {
      value: { createObjectURL, revokeObjectURL },
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'document', {
      value: {
        createElement: () => ({
          href: '',
          download: '',
          rel: '',
          style: {},
          click: clicked,
        }),
        body: {
          appendChild: (el: unknown) => appended.push(el),
          removeChild: (el: unknown) => removed.push(el),
        },
      },
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: storage,
        setTimeout: (fn: () => void, ms: number) => {
          scheduledTimeouts.push({ fn, ms });
          return 1;
        },
      },
      writable: true,
      configurable: true,
    });

    const blob = new Blob(['test'], { type: 'text/plain' });
    const res = await saveBlobFile(blob, 'test.txt');

    expect(res.method).toBe('download');
    expect(res.filename).toBe('test.txt');
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(appended).toHaveLength(1);
    expect(removed).toHaveLength(1);
    // Critical: URL must NOT be revoked synchronously
    expect(revokeObjectURL).not.toHaveBeenCalled();
    expect(scheduledTimeouts).toHaveLength(1);
    expect(scheduledTimeouts[0].ms).toBeGreaterThanOrEqual(10_000);

    // When timeout fires, object URL is freed
    scheduledTimeouts[0].fn();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
  });
});
