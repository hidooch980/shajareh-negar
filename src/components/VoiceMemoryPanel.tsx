import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Loader2,
  Mic,
  QrCode,
  Square,
  Trash2,
  Upload,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import { VoiceMemory } from '../types/family';
import {
  deleteVoiceMemoryAudio,
  formatDurationSec,
  isCloudAudioUrl,
  uploadVoiceMemoryAudio,
} from '../utils/voiceMemories';
import { toPersianDigits } from '../utils/persian';

interface VoiceMemoryPanelProps {
  personId: string;
  personName: string;
  memories: VoiceMemory[];
  onChange: (next: VoiceMemory[]) => void;
  userId: string | null;
  userEmail: string | null;
  readOnly?: boolean;
}

export const VoiceMemoryPanel: React.FC<VoiceMemoryPanelProps> = ({
  personId,
  personName,
  memories,
  onChange,
  userId,
  userEmail,
  readOnly = false,
}) => {
  const [title, setTitle] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordedDurationRef = useRef(0);
  const isUnmountedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.ondataavailable = null;
        if (mediaRecorderRef.current.state !== 'inactive') {
          try {
            mediaRecorderRef.current.stop();
          } catch {
            // Ignore cleanup errors
          }
        }
        mediaRecorderRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const persistAudioBlob = async (blob: Blob, fileName?: string, durationSec?: number) => {
    setIsUploading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const uploaded = await uploadVoiceMemoryAudio({
        blob,
        fileName,
        userId,
        personId: personId || 'new-member',
      });

      const cleanTitle =
        title.trim() ||
        `خاطره صوتی ${personName ? personName : 'خانوادگی'} (${toPersianDigits(
          memories.length + 1
        )})`;

      const entry: VoiceMemory = {
        id: 'vm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        title: cleanTitle,
        audioUrl: uploaded.audioUrl,
        recordedAt: new Date().toISOString(),
        durationSec: durationSec && durationSec > 0 ? durationSec : undefined,
        recordedBy: userEmail ?? undefined,
      };

      onChange([entry, ...memories]);
      setTitle('');
      if (uploaded.isCloud) {
        setInfoMsg('خاطره صوتی روی فضای ابری ذخیره شد و کد QR آن به‌صورت خودکار در کتاب PDF چاپ می‌شود.');
      } else if (uploaded.notice) {
        setInfoMsg(uploaded.notice);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ذخیره فایل صوتی.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setInfoMsg(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(
        'مرورگر شما از ضبط مستقیم صدا پشتیبانی نمی‌کند. می‌توانید فایل صوتی ضبط‌شده را با دکمه «آپلود فایل صوتی» بارگذاری کنید.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (isUnmountedRef.current) {
          chunksRef.current = [];
          return;
        }
        setIsRecording(false);

        const finalType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        chunksRef.current = [];
        const dur = recordedDurationRef.current;
        if (blob.size > 0) {
          void persistAudioBlob(blob, undefined, dur);
        }
      };

      recorder.start();
      recordedDurationRef.current = 0;
      setRecordingSec(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        recordedDurationRef.current += 1;
        setRecordingSec(recordedDurationRef.current);
      }, 1000);
    } catch {
      setErrorMsg(
        'دسترسی به میکروفون رد شد یا میکروفون در دسترس نیست. لطفاً اجازه میکروفون را فعال کنید یا فایل صوتی را آپلود نمایید.'
      );
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await persistAudioBlob(file, file.name);
  };

  const handleRemove = (item: VoiceMemory) => {
    onChange(memories.filter((m) => m.id !== item.id));
    if (isCloudAudioUrl(item.audioUrl)) {
      void deleteVoiceMemoryAudio(item.audioUrl).catch(() => {
        // Ignore storage deletion failure gracefully
      });
    }
  };

  return (
    <div className="rounded-2xl border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/40 dark:bg-teal-950/25 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-teal-700/15 dark:bg-teal-500/20 text-teal-800 dark:text-teal-300 flex items-center justify-center">
            <Volume2 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-teal-950 dark:text-teal-200">
              خاطرات صوتی و صدای بزرگ‌ترها
            </h4>
            <p className="text-[11px] text-teal-800/80 dark:text-teal-300/80">
              صداهای ذخیره‌شده در ابر با کد QR اختصاصی کنار زندگی‌نامه در کتاب چاپ می‌شوند
            </p>
          </div>
        </div>
        {memories.length > 0 && (
          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-700 text-white">
            {toPersianDigits(memories.length)} فایل
          </span>
        )}
      </div>

      {!readOnly && (
        <div className="space-y-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان خاطره صوتی (مثلاً: قصه شب یلدا یا خاطره جوانی)"
            className="w-full px-3 py-2 text-xs rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950"
          />

          <div className="flex flex-wrap items-center gap-2">
            {!isRecording ? (
              <button
                type="button"
                disabled={isUploading}
                onClick={() => void handleStartRecording()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold transition-colors"
              >
                <Mic className="w-3.5 h-3.5" />
                ضبط مستقیم با میکروفون
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold animate-pulse"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                توقف ضبط ({formatDurationSec(recordingSec)})
              </button>
            )}

            <button
              type="button"
              disabled={isUploading || isRecording}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-stone-900 text-teal-900 dark:text-teal-200 hover:bg-teal-50 dark:hover:bg-teal-950/50 disabled:opacity-50 text-xs font-bold transition-colors"
            >
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              آپلود فایل صوتی (حداکثر ۱۰ مگابایت)
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/mpeg,audio/mp4,audio/webm,audio/ogg,audio/wav,audio/x-m4a,audio/aac,.mp3,.m4a,.wav,.ogg,.webm"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
          </div>

          {!userId && (
            <p className="text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 shrink-0" />
              <span>
                برای بارگذاری دائمی روی سرور و ساخت کد QR قابل اسکن در کتاب چاپی، وارد حساب ابری خود شوید.
              </span>
            </p>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{infoMsg}</span>
        </div>
      )}

      {memories.length > 0 && (
        <div className="space-y-2 pt-1">
          {memories.map((item) => {
            const cloudReady = isCloudAudioUrl(item.audioUrl);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                      {item.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">
                      {item.durationSec !== undefined && (
                        <span>مدت: {formatDurationSec(item.durationSec)}</span>
                      )}
                      {cloudReady ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                          <QrCode className="w-3 h-3" />
                          آماده کد QR روی کتاب
                        </span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400">
                          ذخیره محلی (بدون QR ابری)
                        </span>
                      )}
                    </div>
                  </div>

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => handleRemove(item)}
                      title="حذف خاطره صوتی"
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <audio controls preload="metadata" src={item.audioUrl} className="w-full h-9" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
