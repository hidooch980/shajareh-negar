import React, { useCallback, useEffect, useState } from 'react';
import { Delete, KeyRound, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import {
  MAX_PIN_ATTEMPTS,
  normalizePinDigits,
  PIN_COOLDOWN_MS,
  verifyUserPin,
} from '../utils/pinLock';
import { toPersianDigits } from '../utils/persian';

interface PinLockScreenProps {
  userId: string;
  userEmail: string | null;
  onUnlock: () => void;
  onForgotPinSignOut: () => Promise<void>;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  userId,
  userEmail,
  onUnlock,
  onForgotPinSignOut,
}) => {
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    if (!cooldownUntil) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setRemainingSec(diff);
      if (diff <= 0) {
        setCooldownUntil(0);
        setFailedAttempts(0);
        setError(null);
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const isCoolingDown = remainingSec > 0;

  const handleSubmit = useCallback(async () => {
    if (verifying || isCoolingDown) return;
    if (pin.length < 4) {
      setError('پین‌کد باید حداقل ۴ رقم باشد.');
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      const ok = await verifyUserPin(userId, pin);
      if (ok) {
        setPin('');
        setFailedAttempts(0);
        onUnlock();
      } else {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        setPin('');
        if (nextAttempts >= MAX_PIN_ATTEMPTS) {
          setCooldownUntil(Date.now() + PIN_COOLDOWN_MS);
          setError('تعداد تلاش‌های ناموفق بیش از حد مجاز است. لطفاً ۳۰ ثانیه صبر کنید.');
        } else {
          const left = MAX_PIN_ATTEMPTS - nextAttempts;
          setError(`پین‌کد نادرست است (${toPersianDigits(left)} تلاش باقی‌مانده).`);
        }
      }
    } finally {
      setVerifying(false);
    }
  }, [verifying, isCoolingDown, pin, userId, onUnlock, failedAttempts]);

  const appendDigit = useCallback(
    (d: string) => {
      if (verifying || isCoolingDown) return;
      setError(null);
      setPin((prev) => (prev.length < 6 ? prev + d : prev));
    },
    [verifying, isCoolingDown]
  );

  const handleBackspace = useCallback(() => {
    if (verifying || isCoolingDown) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [verifying, isCoolingDown]);

  // Physical keyboard support (0-9, Persian digits, Backspace, Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (verifying || isCoolingDown) return;
      const norm = normalizePinDigits(e.key);
      if (/^[0-9]$/.test(norm)) {
        e.preventDefault();
        appendDigit(norm);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter' && pin.length >= 4) {
        e.preventDefault();
        void handleSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, handleBackspace, handleSubmit, pin.length, verifying, isCoolingDown]);

  const handleForgotSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await onForgotPinSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] w-full flex flex-col items-center justify-center px-4 py-8 bg-gradient-to-b from-emerald-950 via-emerald-950 to-stone-950 text-ivory-50"
    >
      <div className="w-full max-w-sm rounded-3xl bg-white/10 backdrop-blur-md border border-gold-400/30 p-6 shadow-2xl space-y-5">
        {/* Heritage Emblem & Email */}
        <div className="text-center space-y-2">
          <div className="w-16 h-16 mx-auto rounded-2xl p-1 bg-gradient-to-br from-gold-400 via-gold-500 to-emerald-700 shadow-lg">
            <div className="w-full h-full rounded-[13px] overflow-hidden bg-emerald-950">
              <img src="./icon.svg" alt="شجره‌نگار" className="w-full h-full object-cover" />
            </div>
          </div>
          <h1 className="text-lg font-black text-ivory-50 flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-5 h-5 text-gold-400" />
            صفحه قفل امن شجره‌نگار
          </h1>
          {userEmail && (
            <p className="text-xs text-emerald-100/80 font-mono dir-ltr truncate">{userEmail}</p>
          )}
          <p className="text-xs text-ivory-200/75">
            برای مشاهده اطلاعات شجره‌نامه، پین‌کد ۴ تا ۶ رقمی خود را وارد کنید
          </p>
        </div>

        {/* PIN Dot Indicators */}
        <div className="flex items-center justify-center gap-2.5 py-2" aria-label="پین‌کد واردشده">
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const filled = idx < pin.length;
            const optionalSlot = idx >= 4;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full transition-all border ${
                  filled
                    ? 'bg-gold-400 border-gold-300 scale-110 shadow-sm'
                    : optionalSlot
                      ? 'bg-white/5 border-white/20 border-dashed'
                      : 'bg-white/10 border-white/35'
                }`}
              />
            );
          })}
        </div>

        {/* Error / Cooldown feedback */}
        {error && (
          <div className="px-3.5 py-2.5 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-semibold text-center leading-relaxed">
            {error}
            {isCoolingDown && (
              <div className="mt-1 font-extrabold text-gold-300">
                زمان باقی‌مانده: {toPersianDigits(remainingSec)} ثانیه
              </div>
            )}
          </div>
        )}

        {/* Thumb-friendly Persian Numeric Keypad */}
        <div className="space-y-2.5 select-none" dir="ltr">
          {KEYPAD_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="grid grid-cols-3 gap-2.5">
              {row.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={verifying || isCoolingDown}
                  onClick={() => appendDigit(digit)}
                  className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 disabled:opacity-40 border border-white/15 text-xl font-extrabold text-ivory-50 transition-all"
                >
                  {toPersianDigits(digit)}
                </button>
              ))}
            </div>
          ))}

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={verifying || isCoolingDown || pin.length === 0}
              onClick={() => {
                setPin('');
                setError(null);
              }}
              className="h-14 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 disabled:opacity-35 border border-white/10 text-xs font-bold text-ivory-200 transition-all"
            >
              پاک کردن
            </button>
            <button
              type="button"
              disabled={verifying || isCoolingDown}
              onClick={() => appendDigit('0')}
              className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 disabled:opacity-40 border border-white/15 text-xl font-extrabold text-ivory-50 transition-all"
            >
              {toPersianDigits('0')}
            </button>
            <button
              type="button"
              disabled={verifying || isCoolingDown || pin.length === 0}
              onClick={handleBackspace}
              aria-label="حذف رقم آخر"
              className="h-14 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 disabled:opacity-35 border border-white/10 flex items-center justify-center text-ivory-100 transition-all"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Unlock Button */}
        <button
          type="button"
          disabled={verifying || isCoolingDown || pin.length < 4}
          onClick={() => void handleSubmit()}
          className="w-full py-3.5 rounded-2xl bg-gold-500 hover:bg-gold-400 disabled:opacity-45 text-emerald-950 text-sm font-extrabold shadow-md flex items-center justify-center gap-2 transition-colors"
        >
          {verifying ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              در حال بررسی پین‌کد...
            </>
          ) : (
            <>
              <KeyRound className="w-4 h-4" />
              باز کردن قفل
            </>
          )}
        </button>

        {/* Escape hatch: full sign out & cache wipe */}
        <div className="pt-2 border-t border-white/10 text-center">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleForgotSignOut()}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-ivory-200/80 hover:text-gold-300 transition-colors"
          >
            {signingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            فراموشی پین؟ خروج کامل و ورود با ایمیل
          </button>
        </div>
      </div>
    </div>
  );
};
