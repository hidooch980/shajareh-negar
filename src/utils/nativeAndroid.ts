import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { AppTab } from '../types/family';

export function isNativePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isNativeAndroidPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

/**
 * Syncs Android native StatusBar color and icon style with the app's light/dark theme.
 */
export async function syncNativeStatusBar(darkMode: boolean): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: Style.Dark });
    if (isNativeAndroidPlatform()) {
      await StatusBar.setBackgroundColor({
        color: darkMode ? '#091914' : '#0F3D2E',
      });
    }
  } catch {
    // Ignore when StatusBar plugin is unavailable in web preview
  }
}

/**
 * Safely hides the native SplashScreen once React finishes mounting.
 */
export async function hideNativeSplashScreen(): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 280 });
  } catch {
    // Ignore on non-native environments
  }
}

export interface AndroidBackHandlerOptions {
  hasOpenModal: () => boolean;
  closeTopModal: () => void;
  getActiveTab: () => AppTab;
  navigateToTree: () => void;
  onShowExitToast: (message: string) => void;
}

/**
 * Registers Android hardware back-button navigation:
 * 1. Closes any open modal first.
 * 2. Returns to the main Tree tab if currently on another tab.
 * 3. Exits the app only on a double-press within 2 seconds, showing a Persian toast on first press.
 */
export function registerAndroidBackHandler(
  options: AndroidBackHandlerOptions
): () => void {
  if (!isNativeAndroidPlatform()) {
    return () => {};
  }

  let lastBackPressMs = 0;
  let removed = false;
  let cleanupHandle: { remove: () => Promise<void> } | null = null;

  CapacitorApp.addListener('backButton', () => {
    if (options.hasOpenModal()) {
      options.closeTopModal();
      return;
    }

    if (options.getActiveTab() !== 'tree') {
      options.navigateToTree();
      return;
    }

    const now = Date.now();
    if (now - lastBackPressMs < 2000) {
      CapacitorApp.exitApp().catch(() => {});
      return;
    }

    lastBackPressMs = now;
    options.onShowExitToast('برای خروج مجدداً دکمه بازگشت را بزنید');
  })
    .then((handle) => {
      if (removed) {
        handle.remove().catch(() => {});
      } else {
        cleanupHandle = handle;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    cleanupHandle?.remove().catch(() => {});
  };
}
