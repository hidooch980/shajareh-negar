import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  BiometricAvailability,
  disableBiometric,
  enableBiometric,
  isBiometricAvailable,
  isBiometricEnabled,
} from '../utils/biometricAuth';
import {
  clearUserPin,
  getIdleTimeoutMinutes,
  hasUserPin,
  IDLE_TIMEOUT_OPTIONS,
  IdleTimeoutMinutes,
  isValidPinFormat,
  normalizePinDigits,
  setIdleTimeoutMinutes,
  setUserPin,
} from '../utils/pinLock';
import { toPersianDigits } from '../utils/persian';

interface PinSettingsCardProps {
  userId: string | null;
  userEmail?: string | null;
  onPinConfigChange?: () => void;
}

const TIMEOUT_LABELS: Record<IdleTimeoutMinutes, string> = {
  0: 'خاموش',
  5: '۵ دقیقه',
  15: '۱۵ دقیقه',
  30: '۳۰ دقیقه',
};

export const PinSettingsCard: React.FC<PinSettingsCardProps> = ({
  userId,
  userEmail = null,
  onPinConfigChange,
}) => {
  const [pinEnabled, setPinEnabled] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioAvailability, setBioAvailability] = useState<BiometricAvailability>({
    available: false,
    kind: 'none',
  });
  const [bioWorking, setBioWorking] = useState(false);
  const [idleMinutes, setIdleMinutes] = useState<IdleTimeoutMinutes>(0);
  const [showEditor, setShowEditor] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    if (!userId) {
      setPinEnabled(false);
      setBioEnabled(false);
      setIdleMinutes(0);
      return;
    }
    setPinEnabled(hasUserPin(userId));
    setBioEnabled(isBiometricEnabled(userId));
    setIdleMinutes(getIdleTimeoutMinutes(userId));

    isBiometricAvailable()
      .then((res) => {
        if (active) setBioAvailability(res);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [userId]);

  if (!userId) return null;

  const anyQuickLockEnabled = pinEnabled || bioEnabled;

  const handleToggleBiometric = async () => {
    if (bioWorking) return;
    setNotice(null);
    setBioWorking(true);
    try {
      if (bioEnabled) {
        await disableBiometric(userId);
        setBioEnabled(false);
        if (!pinEnabled) {
          setIdleTimeoutMinutes(userId, 0);
          setIdleMinutes(0);
        }
        setNotice({ type: 'ok', text: 'ورود و قفل با اثر انگشت غیرفعال شد.' });
        onPinConfigChange?.();
      } else {
        const res = await enableBiometric(userId, userEmail);
        if (res.ok) {
          setBioEnabled(true);
          setNotice({
            type: 'ok',
            text: 'اثر انگشت با موفقیت فعال شد! از این پس می‌توانید با لمس حسگر قفل برنامه را باز کنید.',
          });
          onPinConfigChange?.();
        } else {
          setNotice({
            type: 'err',
            text: res.error || 'فعال‌سازی اثر انگشت انجام نشد.',
          });
        }
      }
    } finally {
      setBioWorking(false);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const norm1 = normalizePinDigits(newPin);
    const norm2 = normalizePinDigits(confirmPin);
    if (!isValidPinFormat(norm1)) {
      setNotice({ type: 'err', text: 'پین‌کد باید بین ۴ تا ۶ رقم عددی باشد.' });
      return;
    }
    if (norm1 !== norm2) {
      setNotice({ type: 'err', text: 'پین‌کد و تکرار آن یکسان نیستند.' });
      return;
    }
    setSaving(true);
    try {
      await setUserPin(userId, norm1);
      setPinEnabled(true);
      setNewPin('');
      setConfirmPin('');
      setShowEditor(false);
      setNotice({
        type: 'ok',
        text: 'پین‌کد با رمزنگاری PBKDF2-SHA256 ذخیره شد.',
      });
      onPinConfigChange?.();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'خطا در ذخیره پین‌کد.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePin = () => {
    clearUserPin(userId);
    setPinEnabled(false);
    if (!bioEnabled) {
      setIdleTimeoutMinutes(userId, 0);
      setIdleMinutes(0);
    }
    setShowEditor(false);
    setNotice({ type: 'ok', text: 'پین‌کد سریع حذف شد.' });
    onPinConfigChange?.();
  };

  const handleTimeoutChange = (mins: IdleTimeoutMinutes) => {
    setIdleTimeoutMinutes(userId, mins);
    setIdleMinutes(mins);
    setNotice({
      type: 'ok',
      text:
        mins === 0
          ? 'قفل خودکار پس از عدم فعالیت غیرفعال شد.'
          : `قفل خودکار روی ${toPersianDigits(mins)} دقیقه تنظیم شد.`,
    });
    onPinConfigChange?.();
  };

  return (
    <div className="p-4 rounded-2xl bg-ivory-50 dark:bg-stone-950/60 border border-ivory-300 dark:border-stone-800 space-y-4">
      {notice && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
          }`}
        >
          {notice.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Fingerprint / Biometric Section */}
      <div className="space-y-2.5 pb-3.5 border-b border-ivory-200 dark:border-stone-800">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Fingerprint className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                ورود و باز کردن قفل با اثر انگشت
              </h4>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                {bioAvailability.available
                  ? 'حسگر بیومتریک دستگاه آماده است (حتی بدون نیاز به پین‌کد).'
                  : 'این دستگاه یا مرورگر فعلی از حسگر اثر انگشت پشتیبانی نمی‌کند.'}
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
              bioEnabled
                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                : 'bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
            }`}
          >
            {bioEnabled ? 'فعال' : 'غیرفعال'}
          </span>
        </div>

        <button
          type="button"
          disabled={bioWorking || (!bioEnabled && !bioAvailability.available)}
          onClick={() => void handleToggleBiometric()}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 ${
            bioEnabled
              ? 'border border-rose-300 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
              : 'bg-emerald-800 hover:bg-emerald-900 text-white'
          }`}
        >
          {bioWorking ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Fingerprint className="w-4 h-4" />
          )}
          <span>{bioEnabled ? 'غیرفعال کردن اثر انگشت' : 'فعال‌سازی اثر انگشت'}</span>
        </button>
      </div>

      {/* PIN Section */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                تنظیم پین‌کد و قفل خودکار
              </h4>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
                پین ۴ تا ۶ رقمی برای قفل سریع صفحه (ذخیره‌شده به‌صورت هش نمک‌دار PBKDF2)
              </p>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
              pinEnabled
                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                : 'bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
            }`}
          >
            {pinEnabled ? 'فعال' : 'غیرفعال'}
          </span>
        </div>

        {!showEditor ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setShowEditor(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              {pinEnabled ? 'تغییر پین‌کد' : 'تعیین پین‌کد سریع'}
            </button>
            {pinEnabled && (
              <button
                type="button"
                onClick={handleRemovePin}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                حذف پین
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSavePin} className="space-y-2.5 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="پین جدید (۴ تا ۶ رقم)"
                className="w-full px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-center tracking-widest dir-ltr"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                placeholder="تکرار پین جدید"
                className="w-full px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm text-center tracking-widest dir-ltr"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-bold"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {saving ? 'در حال ذخیره...' : 'ذخیره پین‌کد'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEditor(false);
                  setNewPin('');
                  setConfirmPin('');
                }}
                className="px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 text-xs font-semibold text-stone-600 dark:text-stone-300"
              >
                انصراف
              </button>
            </div>
          </form>
        )}

        {/* Idle auto-lock selector (available when either PIN or Biometric is enabled) */}
        {anyQuickLockEnabled && (
          <div className="pt-2.5 border-t border-ivory-200 dark:border-stone-800 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700 dark:text-stone-300">
              <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              قفل خودکار پس از عدم فعالیت:
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {IDLE_TIMEOUT_OPTIONS.map((mins) => {
                const active = idleMinutes === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleTimeoutChange(mins)}
                    className={`py-1.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                      active
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700 hover:bg-ivory-100 dark:hover:bg-stone-800'
                    }`}
                  >
                    {TIMEOUT_LABELS[mins]}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
