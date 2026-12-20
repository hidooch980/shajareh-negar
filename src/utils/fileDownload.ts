import { isNativePlatform } from './nativeAndroid';

export interface SaveBlobResult {
  method: 'share' | 'download' | 'cancelled';
  filename: string;
}

const REVOKE_DELAY_MS = 15_000;

/**
 * Safely downloads or shares a Blob file across desktop browsers, mobile browsers,
 * and Capacitor Android WebView.
 *
 * - On native mobile platforms where Web Share with files is available, opens the
 *   native Share sheet so users can save to Files/Telegram/Drive reliably.
 * - Otherwise triggers an <a download> click and delays URL.revokeObjectURL so
 *   mobile WebViews and Safari finish reading the blob before it is freed.
 */
export async function saveBlobFile(
  blob: Blob,
  filename: string,
  options?: { title?: string; preferShareOnNative?: boolean }
): Promise<SaveBlobResult> {
  const preferShare = options?.preferShareOnNative ?? true;

  if (
    preferShare &&
    isNativePlatform() &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    try {
      const file = new File([blob], filename, {
        type: blob.type || 'application/octet-stream',
      });
      const canShareFiles =
        typeof navigator.canShare !== 'function' || navigator.canShare({ files: [file] });
      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: options?.title || filename,
        });
        return { method: 'share', filename };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { method: 'cancelled', filename };
      }
      // Fall through to standard anchor download if native share is unavailable or fails
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  // Delay revoking the object URL so mobile browsers / WebViews have time to start the download
  if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    }, REVOKE_DELAY_MS);
  }

  return { method: 'download', filename };
}
