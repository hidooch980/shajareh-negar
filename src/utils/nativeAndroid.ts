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
  /** When true (e.g. PIN lock screen is active), never close underlying modals or switch tabs. */
  isLocked?: () => boolean;
  /** Optional custom handler (e.g. return from Auth login form to Landing page). Returns true if handled. */
  handleCustomBack?: () => boolean;
  hasOpenModal: () => boolean;
  closeTopModal: () => void;
  getActiveTab: () => AppTab;
  navigateToTree: () => void;
  onShowExitToast: (message: string) => void;
}

/**
 * Registers Android hardware back-button navigation:
 * 0. If locked by PIN screen, never bypass or touch background modals/tabs; only allow double-press exit.
 * 1. Runs optional custom back handler (e.g. Auth form -> Landing intro).
 * 2. Closes any open modal first.
 * 3. Returns to the main Tree tab if currently on another tab.
 * 4. Exits the app only on a double-press within 2 seconds, showing a Persian toast on first press.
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
    const triggerDoubleBackExit = () => {
      const now = Date.now();
      if (now - lastBackPressMs < 2000) {
        CapacitorApp.exitApp().catch(() => {});
        return;
      }
      lastBackPressMs = now;
      options.onShowExitToast('برای خروج مجدداً دکمه بازگشت را بزنید');
    };

    if (options.isLocked?.()) {
      triggerDoubleBackExit();
      return;
    }

    if (options.handleCustomBack?.()) {
      return;
    }

    if (options.hasOpenModal()) {
      options.closeTopModal();
      return;
    }

    if (options.getActiveTab() !== 'tree') {
      options.navigateToTree();
      return;
    }

    triggerDoubleBackExit();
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
