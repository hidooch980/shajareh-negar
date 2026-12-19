import { supabase } from '../lib/supabase';
import { toPersianDigits } from './persian';

export const VOICE_BUCKET = 'voice-memories';
export const MAX_VOICE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp4',
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-m4a',
  'audio/aac',
] as const;

const ALLOWED_EXTENSIONS = new Set(['mp3', 'm4a', 'mp4', 'webm', 'ogg', 'wav', 'aac']);

export function isCloudAudioUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function validateAudioFile(file: {
  size: number;
  type?: string;
  name?: string;
}): { ok: boolean; error?: string } {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    return { ok: false, error: 'فایل صوتی خالی یا نامعتبر است.' };
  }
  if (file.size > MAX_VOICE_FILE_BYTES) {
    return { ok: false, error: 'حجم فایل صوتی نباید بیشتر از ۱۰ مگابایت باشد.' };
  }

  const baseMime = (file.type || '').split(';')[0].trim().toLowerCase();
  const ext = (file.name || '').split('.').pop()?.toLowerCase() ?? '';

  const mimeOk =
    baseMime === ''
      ? ALLOWED_EXTENSIONS.has(ext)
      : (ALLOWED_AUDIO_MIME_TYPES as readonly string[]).includes(baseMime) ||
        baseMime.startsWith('audio/');

  if (!mimeOk && !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: 'فرمت فایل صوتی پشتیبانی نمی‌شود. فرمت‌های مجاز: MP3, M4A, WAV, OGG, WebM.',
    };
  }

  return { ok: true };
}

export function formatDurationSec(durationSec?: number): string {
  if (durationSec === undefined || !Number.isFinite(durationSec) || durationSec < 0) {
    return '';
  }
  const total = Math.round(durationSec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${toPersianDigits(String(mins).padStart(2, '0'))}:${toPersianDigits(
    String(secs).padStart(2, '0')
  )}`;
}

function inferExtension(mimeType: string, fileName?: string): string {
  const fromName = fileName?.split('.').pop()?.toLowerCase();
  if (fromName && ALLOWED_EXTENSIONS.has(fromName)) return fromName;
  const base = mimeType.split(';')[0].trim().toLowerCase();
  if (base.includes('mpeg') || base.includes('mp3')) return 'mp3';
  if (base.includes('mp4') || base.includes('m4a')) return 'm4a';
  if (base.includes('ogg')) return 'ogg';
  if (base.includes('wav')) return 'wav';
  if (base.includes('aac')) return 'aac';
  return 'webm';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خطا در خواندن فایل صوتی.'));
    reader.readAsDataURL(blob);
  });
}

export interface UploadVoiceResult {
  audioUrl: string;
  isCloud: boolean;
  notice?: string;
}

export async function uploadVoiceMemoryAudio(params: {
  blob: Blob;
  fileName?: string;
  userId: string | null;
  personId: string;
}): Promise<UploadVoiceResult> {
  const { blob, fileName, userId, personId } = params;
  const check = validateAudioFile({
    size: blob.size,
    type: blob.type,
    name: fileName,
  });
  if (!check.ok) {
    throw new Error(check.error || 'فایل صوتی معتبر نیست.');
  }

  const ext = inferExtension(blob.type || 'audio/webm', fileName);
  const contentType = (blob.type || `audio/${ext === 'm4a' ? 'mp4' : ext}`).split(';')[0];

  if (userId) {
    const safePersonId = personId.replace(/[^a-zA-Z0-9_-]/g, '') || 'member';
    const path = `${userId}/${safePersonId}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from(VOICE_BUCKET).upload(path, blob, {
      contentType,
      upsert: false,
    });
    if (error) {
      throw new Error(`خطا در بارگذاری فایل صوتی روی سرور: ${error.message}`);
    }
    const { data } = supabase.storage.from(VOICE_BUCKET).getPublicUrl(path);
    return {
      audioUrl: data.publicUrl,
      isCloud: true,
    };
  }

  // Offline / guest fallback: store small audio as data URL, or blob URL for larger clips
  if (blob.size <= 1.2 * 1024 * 1024) {
    const dataUrl = await blobToDataUrl(blob);
    return {
      audioUrl: dataUrl,
      isCloud: false,
      notice:
        'فایل صوتی به‌صورت موقت روی همین دستگاه ذخیره شد. برای ساخت کد QR دائمی روی کتاب، ابتدا وارد حساب ابری شوید.',
    };
  }

  const objectUrl = URL.createObjectURL(blob);
  return {
    audioUrl: objectUrl,
    isCloud: false,
    notice:
      'فایل صوتی برای پیش‌نمایش همین نشست آماده است. برای ذخیره دائمی و تولید کد QR روی کتاب PDF، وارد حساب ابری شوید.',
  };
}

export async function deleteVoiceMemoryAudio(audioUrl: string): Promise<void> {
  if (!isCloudAudioUrl(audioUrl)) return;
  const marker = `/object/public/${VOICE_BUCKET}/`;
  const idx = audioUrl.indexOf(marker);
  if (idx === -1) return;
  const storagePath = decodeURIComponent(audioUrl.slice(idx + marker.length));
  if (!storagePath) return;
  await supabase.storage.from(VOICE_BUCKET).remove([storagePath]);
}
