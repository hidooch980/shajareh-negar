import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  Link2,
  QrCode,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { FamilyProject } from '../types/family';
import {
  buildReadOnlySnapshotJson,
  EncodedShareResult,
  encodeSharePayload,
} from '../utils/shareLink';
import { saveBlobFile } from '../utils/fileDownload';
import { generateQrSvgString } from '../utils/qrCode';
import { toPersianDigits } from '../utils/persian';

interface ShareLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: FamilyProject | null | undefined;
}

const MAX_QR_URL_LENGTH = 2200;

export const ShareLinkModal: React.FC<ShareLinkModalProps> = ({
  isOpen,
  onClose,
  project,
}) => {
  const [hideLivingDetails, setHideLivingDetails] = useState(true);
  const [hideNotes, setHideNotes] = useState(false);
  const [encoded, setEncoded] = useState<EncodedShareResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !project) return;
    let cancelled = false;
    setCopied(false);
    setNotice(null);

    void encodeSharePayload(project, {
      hideLivingDetails,
      hideNotes,
      hidePhotos: true,
    }).then((result) => {
      if (!cancelled) setEncoded(result);
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, project, hideLivingDetails, hideNotes]);

  const qrSvg = useMemo(() => {
    if (!encoded || encoded.exceedsUrlLimit || encoded.url.length > MAX_QR_URL_LENGTH) {
      return null;
    }
    try {
      return generateQrSvgString(encoded.url, '#042A22', '#FFFFFF');
    } catch {
      return null;
    }
  }, [encoded]);

  if (!isOpen || !project) return null;

  const copyText = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopy = async () => {
    if (!encoded) return;
    const ok = await copyText(encoded.url);
    if (ok) {
      setCopied(true);
      setNotice('لینک اشتراک‌گذاری فقط‌خواندنی در حافظه کپی شد.');
      window.setTimeout(() => setCopied(false), 2500);
    } else {
      setNotice('کپی خودکار انجام نشد؛ لطفاً لینک را از کادر زیر انتخاب و کپی کنید.');
    }
  };

  const handleQuickShare = async () => {
    if (!encoded) return;
    const shareTitle = 'شجره‌نامه خاندان ' + project.name;
    const shareText =
      'شجره‌نامه فقط‌خواندنی «' +
      project.name +
      '» را در شجره‌نگار ببینید (بدون نیاز به ثبت‌نام):';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: encoded.url,
        });
        setNotice('پنجره اشتراک‌گذاری باز شد.');
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    await handleCopy();
  };

  const handleDownloadReadOnlyFile = async () => {
    const json = buildReadOnlySnapshotJson(project, {
      hideLivingDetails,
      hideNotes,
      hidePhotos: true,
    });
    const safeName = (project.name || 'shajareh').replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '-');
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    await saveBlobFile(blob, safeName + '.shajareh-view.json', {
      title: 'فایل فقط‌خواندنی شجره‌نامه',
    });
    setNotice('فایل فقط‌خواندنی (.shajareh-view.json) آماده و ذخیره شد.');
  };

  const sizeKb = encoded ? (encoded.encodedLength / 1024).toFixed(1) : '0.0';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-3xl bg-ivory-50 dark:bg-stone-900 border border-ivory-300 dark:border-stone-700 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-l from-emerald-900 to-emerald-950 text-white rounded-t-3xl">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center">
              <Link2 className="w-5 h-5 text-gold-300" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">لینک اشتراک‌گذاری فقط‌خواندنی</h2>
              <p className="text-[11px] text-emerald-100/80">
                نمایش فوری بدون نیاز به سرور یا ثبت‌نام • {project.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-stone-800/80 border border-ivory-300 dark:border-stone-700 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>تنظیمات حفظ حریم خصوصی پیش از اشتراک</span>
            </div>

            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideLivingDetails}
                onChange={(e) => setHideLivingDetails(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-emerald-700"
              />
              <div className="text-xs leading-relaxed">
                <span className="font-bold text-stone-800 dark:text-stone-100 block">
                  مخفی‌سازی اطلاعات افراد در قید حیات (توصیه‌شده)
                </span>
                <span className="text-stone-500 dark:text-stone-400">
                  تاریخ تولد، محل سکونت، شغل و زندگینامه افراد زنده حذف می‌شود؛ نام، طایفه و پیوندهای خانوادگی و اطلاعات اجداد درگذشته حفظ می‌شود.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer select-none pt-1 border-t border-ivory-200 dark:border-stone-700/70">
              <input
                type="checkbox"
                checked={hideNotes}
                onChange={(e) => setHideNotes(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-emerald-700"
              />
              <div className="text-xs leading-relaxed">
                <span className="font-bold text-stone-800 dark:text-stone-100 block">
                  مخفی‌سازی یادداشت‌ها و زندگینامه
                </span>
                <span className="text-stone-500 dark:text-stone-400">
                  متن زندگینامه همه اعضا (حتی درگذشتگان) برای کوتاه‌تر شدن لینک و حفظ حریم خصوصی حذف می‌شود.
                </span>
              </div>
            </label>
          </div>

          {encoded && (
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-white dark:bg-stone-800/80 border border-ivory-300 dark:border-stone-700 p-3">
                <div className="text-[11px] text-stone-500 dark:text-stone-400">اعضای شامل‌شده</div>
                <div className="text-base font-black text-emerald-900 dark:text-emerald-300 mt-0.5">
                  {toPersianDigits(encoded.includedCount)} نفر
                </div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-stone-800/80 border border-ivory-300 dark:border-stone-700 p-3">
                <div className="text-[11px] text-stone-500 dark:text-stone-400">افراد محافظت‌شده</div>
                <div className="text-base font-black text-amber-700 dark:text-amber-300 mt-0.5">
                  {toPersianDigits(encoded.maskedCount)} نفر
                </div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-stone-800/80 border border-ivory-300 dark:border-stone-700 p-3">
                <div className="text-[11px] text-stone-500 dark:text-stone-400">حجم لینک</div>
                <div
                  className={
                    'text-base font-black mt-0.5 ' +
                    (encoded.exceedsUrlLimit
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-800 dark:text-emerald-300')
                  }
                >
                  {toPersianDigits(sizeKb)} KB
                </div>
              </div>
            </div>
          )}

          {encoded?.exceedsUrlLimit && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">این شجره‌نامه بسیار بزرگ است (بیش از ۲۸ کیلوبایت)</p>
                <p>
                  برخی پیام‌رسان‌ها ممکن است لینک‌های خیلی طولانی را کوتاه کنند. می‌توانید «مخفی‌سازی زندگینامه» را فعال کنید یا فایل فقط‌خواندنی را دانلود و ارسال نمایید.
                </p>
              </div>
            </div>
          )}

          {encoded && (
            <div className="space-y-2">
              <label className="text-xs font-bold text-stone-600 dark:text-stone-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>نشانی اشتراک‌گذاری (فقط‌خواندنی):</span>
              </label>
              <input
                type="text"
                readOnly
                dir="ltr"
                value={encoded.url}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full px-3 py-2.5 rounded-xl bg-ivory-100 dark:bg-stone-800 border border-ivory-300 dark:border-stone-700 text-[11px] font-mono text-stone-700 dark:text-stone-200"
              />
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={!encoded}
              className="flex-1 min-w-[160px] flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'کپی شد!' : 'کپی لینک اشتراک‌گذاری'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleQuickShare()}
              disabled={!encoded}
              className="flex-1 min-w-[160px] flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-emerald-950 text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>اشتراک‌گذاری سریع (واتساپ / تلگرام)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadReadOnlyFile()}
            className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-ivory-100 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 border border-ivory-300 dark:border-stone-700 text-xs font-bold transition-colors"
          >
            <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <span>دانلود فایل فقط‌خواندنی (.shajareh-view.json)</span>
          </button>

          {notice && (
            <div className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 text-center">
              {notice}
            </div>
          )}

          <div className="rounded-2xl bg-white dark:bg-stone-800/80 border border-ivory-300 dark:border-stone-700 p-4 flex flex-col sm:flex-row items-center gap-4">
            <div className="w-32 h-32 shrink-0 rounded-2xl bg-white border border-ivory-300 p-2 flex items-center justify-center overflow-hidden">
              {qrSvg ? (
                <div
                  className="w-full h-full [&>svg]:w-full [&>svg]:h-full"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-stone-400 text-[10px] text-center gap-1 p-1">
                  <QrCode className="w-7 h-7 opacity-60" />
                  <span>لینک برای کد QR طولانی است</span>
                </div>
              )}
            </div>
            <div className="text-xs text-stone-600 dark:text-stone-300 space-y-1.5 text-center sm:text-right">
              <div className="font-extrabold text-stone-800 dark:text-stone-100">
                اسکن سریع با دوربین گوشی
              </div>
              <p className="leading-relaxed">
                بستگان با اسکن این کد یا باز کردن لینک، شجره‌نامه را بلافاصله در حالت <strong>فقط‌خواندنی</strong> مشاهده می‌کنند؛ بدون اینکه بتوانند تغییری در اطلاعات بدهند.
              </p>
              <p className="text-[11px] text-stone-400">
                عکس‌ها و فایل‌های صوتی برای سرعت و حفظ حریم خصوصی در لینک قرار نمی‌گیرند.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
