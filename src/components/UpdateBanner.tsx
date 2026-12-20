import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  APP_BUILD_NUMBER,
  APP_VERSION,
  AppUpdateInfo,
  checkForAppUpdate,
  dismissUpdateTag,
  isNativeAndroid,
  isUpdateTagDismissed,
  LATEST_APK_FALLBACK_URL,
  LATEST_RELEASE_PAGE,
  triggerPwaReload,
} from '../utils/appUpdater';
import { toPersianDigits } from '../utils/persian';

export const UpdateBanner: React.FC = () => {
  const [releaseUpdate, setReleaseUpdate] = useState<AppUpdateInfo | null>(null);
  const [pwaUpdateReady, setPwaUpdateReady] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const nativeAndroid = isNativeAndroid();

  useEffect(() => {
    let active = true;

    checkForAppUpdate({ force: false })
      .then((info) => {
        if (!active || !info || !info.hasUpdate) return;
        if (isUpdateTagDismissed(info.tagName)) return;
        setReleaseUpdate(info);
      })
      .catch(() => {
        // Ignore network/update check errors gracefully
      });

    const onSwReady = () => {
      if (active) setPwaUpdateReady(true);
    };
    window.addEventListener('shajareh:sw-update-ready', onSwReady);

    return () => {
      active = false;
      window.removeEventListener('shajareh:sw-update-ready', onSwReady);
    };
  }, []);

  if (dismissed) return null;
  if (!releaseUpdate && !pwaUpdateReady) return null;

  const handleDismiss = () => {
    if (releaseUpdate) {
      dismissUpdateTag(releaseUpdate.tagName);
    }
    setDismissed(true);
  };

  const handlePrimaryAction = () => {
    if (nativeAndroid && releaseUpdate) {
      window.open(releaseUpdate.apkUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (pwaUpdateReady) {
      triggerPwaReload();
      return;
    }
    if (releaseUpdate) {
      window.open(releaseUpdate.apkUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const shortNotes = releaseUpdate?.releaseNotes
    ? releaseUpdate.releaseNotes.replace(/\s+/g, ' ').slice(0, 140)
    : '';

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed z-50 left-3 right-3 sm:left-auto sm:right-5 sm:max-w-md bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5"
    >
      <div className="rounded-2xl border border-emerald-700/50 bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-950 text-ivory-50 shadow-2xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gold-500/20 border border-gold-400/40 text-gold-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-white">
                {releaseUpdate
                  ? `نسخه جدید ${toPersianDigits(releaseUpdate.latestVersion)} آماده است!`
                  : 'نسخه جدید وب‌اپلیکیشن آماده است!'}
              </p>
              <p className="text-xs text-emerald-100/85 mt-1 leading-relaxed">
                {shortNotes
                  ? shortNotes
                  : nativeAndroid
                  ? 'فایل نصبی امضاشده رسمی آماده دانلود و بروزرسانی بدون پاک شدن داده‌هاست.'
                  : 'برای دریافت جدیدترین امکانات و بهبودها، صفحه را بروزرسانی کنید.'}
              </p>
            </div>
          </div>

          <button
            onClick={handleDismiss}
            title="بستن"
            className="p-1.5 rounded-lg text-emerald-200/80 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={handlePrimaryAction}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gold-500 hover:bg-gold-400 text-emerald-950 text-xs font-extrabold transition-colors shadow-sm"
          >
            {pwaUpdateReady && !nativeAndroid ? (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>بروزرسانی و بارگذاری مجدد</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>دانلود و نصب نسخه جدید</span>
              </>
            )}
          </button>

          {releaseUpdate && (
            <a
              href={releaseUpdate.releasePageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-emerald-100 text-xs font-bold inline-flex items-center gap-1 transition-colors"
            >
              <span>جزئیات</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

export const AppUpdateCard: React.FC = () => {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<AppUpdateInfo | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const nativeAndroid = isNativeAndroid();

  const handleCheckNow = async () => {
    setChecking(true);
    setStatusMessage(null);
    const info = await checkForAppUpdate({ force: true });
    setChecking(false);

    if (!info) {
      setStatusMessage('امکان ارتباط با سرور بروزرسانی گیت‌هاب نبود. لطفاً اتصال اینترنت را بررسی کنید.');
      return;
    }

    setResult(info);
    if (info.hasUpdate) {
      setStatusMessage(`نسخه جدید ${toPersianDigits(info.latestVersion)} منتشر شده و آماده نصب است.`);
    } else {
      setStatusMessage(`برنامه شما روی آخرین نسخه (${toPersianDigits(APP_VERSION)}) و کاملاً به‌روز است.`);
    }
  };

  const apkUrl = result?.apkUrl || LATEST_APK_FALLBACK_URL;
  const statusBoxClass = result?.hasUpdate
    ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
    : 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200';

  return (
    <div className="bg-white dark:bg-stone-900 rounded-3xl border border-ivory-300 dark:border-stone-800 p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-800 to-emerald-950 text-gold-400 border border-gold-500/40 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-extrabold text-stone-900 dark:text-stone-100">
                نسخه اپلیکیشن و بروزرسانی خودکار
              </h3>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <ShieldCheck className="w-3.5 h-3.5" />
                نسخه {toPersianDigits(APP_VERSION)} (امضاشده رسمی)
              </span>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
              ساخت شماره {toPersianDigits(APP_BUILD_NUMBER)} • {nativeAndroid ? 'اپلیکیشن اندروید نصب‌شده' : 'وب‌اپلیکیشن PWA'} — بررسی خودکار بروزرسانی از گیت‌هاب و نصب روی نسخه قبلی بدون پاک شدن اطلاعات.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handleCheckNow}
            disabled={checking}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-xs font-bold transition-colors"
          >
            {checking ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            <span>بررسی آپدیت الان</span>
          </button>

          <a
            href={apkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-gold-500/40 bg-gold-500/10 hover:bg-gold-500/20 text-gold-800 dark:text-gold-300 text-xs font-bold transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>دانلود APK امضاشده</span>
          </a>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`mt-4 rounded-2xl px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${statusBoxClass}`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
          {result?.hasUpdate && (
            <div className="flex items-center gap-2">
              <a
                href={result.apkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white font-bold inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>دانلود نسخه جدید</span>
              </a>
              <a
                href={result.releasePageUrl || LATEST_RELEASE_PAGE}
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-bold"
              >
                صفحه انتشار
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
