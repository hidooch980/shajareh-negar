import { Capacitor } from '@capacitor/core';

export const APP_VERSION = '8.2.0';
export const APP_BUILD_NUMBER = 11;
export const GITHUB_REPO = 'hidooch980/shajareh-negar';
export const LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const LATEST_RELEASE_PAGE = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const LATEST_APK_FALLBACK_URL = `https://github.com/${GITHUB_REPO}/releases/latest/download/shajareh-negar-android.apk`;

const LAST_CHECK_STORAGE_KEY = 'shajareh_last_update_check_ms';
const DISMISSED_TAG_STORAGE_KEY = 'shajareh_dismissed_update_tag';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface AppUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  releaseName: string;
  releaseNotes: string;
  apkUrl: string;
  releasePageUrl: string;
  publishedAt: string | null;
  hasUpdate: boolean;
}

export interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

export interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Extracts a [major, minor, patch] tuple from tags like "v7.0-android", "v7.1.2", "7.0.0", "v8".
 * Returns null if the tag does not start with a valid version number.
 */
export function parseSemver(version: string): [number, number, number] | null {
  if (!version || typeof version !== 'string') return null;
  const cleaned = version.trim().replace(/^v/i, '');
  const match = cleaned.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/);
  if (!match) return null;

  const major = Number.parseInt(match[1], 10);
  const minor = match[2] !== undefined ? Number.parseInt(match[2], 10) : 0;
  const patch = match[3] !== undefined ? Number.parseInt(match[3], 10) : 0;

  if (Number.isNaN(major) || Number.isNaN(minor) || Number.isNaN(patch)) {
    return null;
  }
  return [major, minor, patch];
}

/**
 * Compares two semantic version strings.
 * Returns -1 if current < latest, 0 if equal (or invalid), 1 if current > latest.
 */
export function compareSemver(current: string, latest: string): -1 | 0 | 1 {
  const a = parseSemver(current);
  const b = parseSemver(latest);
  if (!a || !b) return 0;

  for (let i = 0; i < 3; i += 1) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

export function normalizeVersionLabel(tag: string): string {
  const parsed = parseSemver(tag);
  if (!parsed) return tag.replace(/^v/i, '').trim() || APP_VERSION;
  return `${parsed[0]}.${parsed[1]}.${parsed[2]}`;
}

export function parseGitHubReleasePayload(
  payload: GitHubReleasePayload,
  currentVersion: string = APP_VERSION
): AppUpdateInfo | null {
  const tagName = (payload.tag_name ?? '').trim();
  if (!tagName) return null;

  const parsedLatest = parseSemver(tagName);
  if (!parsedLatest) return null;

  const latestVersion = `${parsedLatest[0]}.${parsedLatest[1]}.${parsedLatest[2]}`;
  const apkAsset = (payload.assets ?? []).find(
    (asset) =>
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.apk') &&
      typeof asset.browser_download_url === 'string'
  );

  return {
    currentVersion,
    latestVersion,
    tagName,
    releaseName: (payload.name ?? '').trim() || `نسخه ${latestVersion}`,
    releaseNotes: (payload.body ?? '').trim(),
    apkUrl: apkAsset?.browser_download_url || LATEST_APK_FALLBACK_URL,
    releasePageUrl: payload.html_url || LATEST_RELEASE_PAGE,
    publishedAt: payload.published_at ?? null,
    hasUpdate: compareSemver(currentVersion, tagName) === -1,
  };
}

export function shouldAutoCheckUpdate(nowMs: number = Date.now()): boolean {
  try {
    const raw = localStorage.getItem(LAST_CHECK_STORAGE_KEY);
    if (!raw) return true;
    const last = Number.parseInt(raw, 10);
    if (Number.isNaN(last)) return true;
    return nowMs - last >= CHECK_INTERVAL_MS;
  } catch {
    return true;
  }
}

export function markUpdateChecked(nowMs: number = Date.now()): void {
  try {
    localStorage.setItem(LAST_CHECK_STORAGE_KEY, String(nowMs));
  } catch {
    // Ignore storage errors
  }
}

export function isUpdateTagDismissed(tagName: string): boolean {
  try {
    return localStorage.getItem(DISMISSED_TAG_STORAGE_KEY) === tagName;
  } catch {
    return false;
  }
}

export function dismissUpdateTag(tagName: string): void {
  try {
    localStorage.setItem(DISMISSED_TAG_STORAGE_KEY, tagName);
  } catch {
    // Ignore storage errors
  }
}

export async function checkForAppUpdate(options?: {
  force?: boolean;
  currentVersion?: string;
  timeoutMs?: number;
}): Promise<AppUpdateInfo | null> {
  const force = options?.force ?? false;
  const currentVersion = options?.currentVersion ?? APP_VERSION;
  const timeoutMs = options?.timeoutMs ?? 8000;

  if (!force && !shouldAutoCheckUpdate()) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(LATEST_RELEASE_API, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as GitHubReleasePayload;
    markUpdateChecked();
    return parseGitHubReleasePayload(data, currentVersion);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function triggerPwaReload(): void {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        } else {
          window.location.reload();
        }
      })
      .catch(() => window.location.reload());
  } else {
    window.location.reload();
  }
}
