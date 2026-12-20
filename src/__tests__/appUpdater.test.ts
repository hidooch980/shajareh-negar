import { describe, expect, it } from 'vitest';
import {
  APP_BUILD_NUMBER,
  APP_VERSION,
  compareSemver,
  normalizeVersionLabel,
  parseGitHubReleasePayload,
  parseSemver,
} from '../utils/appUpdater';

describe('appUpdater — semantic versioning & GitHub release parsing', () => {
  it('exports v9.6.1 and build number 27', () => {
    expect(APP_VERSION).toBe('9.6.1');
    expect(APP_BUILD_NUMBER).toBe(27);
  });

  it('parses standard semver and -android suffixed tags cleanly', () => {
    expect(parseSemver('v7.0-android')).toEqual([7, 0, 0]);
    expect(parseSemver('v7.1.0')).toEqual([7, 1, 0]);
    expect(parseSemver('8.2.3-beta')).toEqual([8, 2, 3]);
    expect(parseSemver('v9')).toEqual([9, 0, 0]);
    expect(parseSemver('not-a-version')).toBeNull();
    expect(parseSemver('')).toBeNull();
  });

  it('compares versions accurately across formats', () => {
    expect(compareSemver('7.0.0', 'v7.0-android')).toBe(0);
    expect(compareSemver('7.0.0', 'v7.0.0')).toBe(0);
    expect(compareSemver('7.0.0', 'v7.1.0')).toBe(-1);
    expect(compareSemver('7.0.0', 'v7.0.1-android')).toBe(-1);
    expect(compareSemver('7.0.0', 'v8.0-android')).toBe(-1);
    expect(compareSemver('7.1.0', 'v7.0-android')).toBe(1);
    expect(compareSemver('7.0.0', 'malformed-tag')).toBe(0);
  });

  it('normalizes tag labels into clean semver strings', () => {
    expect(normalizeVersionLabel('v7.0-android')).toBe('7.0.0');
    expect(normalizeVersionLabel('v7.2.4')).toBe('7.2.4');
  });

  it('parses GitHub latest release payload and detects newer updates', () => {
    const newer = parseGitHubReleasePayload(
      {
        tag_name: 'v7.1-android',
        name: 'شجره‌نگار نسخه ۷.۱',
        body: 'بهبود سرعت نمودار و قابلیت‌های جدید',
        html_url: 'https://github.com/hidooch980/shajareh-negar/releases/tag/v7.1-android',
        published_at: '2026-12-25T10:00:00Z',
        assets: [
          {
            name: 'shajareh-negar-android.apk',
            browser_download_url:
              'https://github.com/hidooch980/shajareh-negar/releases/download/v7.1-android/shajareh-negar-android.apk',
          },
        ],
      },
      '7.0.0'
    );

    expect(newer).not.toBeNull();
    expect(newer?.hasUpdate).toBe(true);
    expect(newer?.latestVersion).toBe('7.1.0');
    expect(newer?.apkUrl).toContain('v7.1-android/shajareh-negar-android.apk');
  });

  it('reports hasUpdate=false when current version matches latest release', () => {
    const same = parseGitHubReleasePayload(
      {
        tag_name: 'v7.0-android',
        name: 'شجره‌نگار نسخه ۷',
        body: 'امضای رسمی و آپدیت خودکار',
      },
      '7.0.0'
    );

    expect(same).not.toBeNull();
    expect(same?.hasUpdate).toBe(false);
    expect(same?.latestVersion).toBe('7.0.0');
  });

  it('returns null for malformed GitHub release payloads', () => {
    expect(parseGitHubReleasePayload({ tag_name: 'invalid' }, '7.0.0')).toBeNull();
    expect(parseGitHubReleasePayload({}, '7.0.0')).toBeNull();
  });
});
