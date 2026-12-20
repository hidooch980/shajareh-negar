import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, Loader2, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { authenticateWithBiometric, isBiometricEnabled } from '../utils/biometricAuth';
import {
  hasUserPin,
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
] as const;

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  userId,
  userEmail,
  onUnlock,
  onForgotPinSignOut,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [bioChecking, setBioChecking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState(0);

  const pinConfigured = hasUserPin(userId);
  const biometricEnabled = isBiometricEnabled(userId);
  const autoPromptedRef = useRef(false);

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

  const handleBiometricUnlock = useCallback(async () => {
    if (bioChecking || verifying) return;
    setBioChecking(true);
    setError(null);
    try {
      const res = await authenticateWithBiometric(
        userId,
        'برای باز کردن قفل شجره‌نگار، اثر انگشت خود را لمس کنید'
      );
      if (res.ok) {
        onUnlock();
      } else if (res.error) {
        setError(res.error);
      }
    } finally {
      setBioChecking(false);
    }
  }, [bioChecking, verifying, userId, onUnlock]);

  // Auto-prompt fingerprint once when the lock screen opens
  useEffect(() => {
    if (biometricEnabled && !autoPromptedRef.current) {
      autoPromptedRef.current = true;
      const timer = window.setTimeout(() => {
        void handleBiometricUnlock();
      }, 250);
      return () => window.clearTimeout(timer);
    }
  }, [biometricEnabled, handleBiometricUnlock]);

  const handleSubmit = useCallback(
    async (candidate?: string) => {
      const code = normalizePinDigits(candidate ?? pin);
      if (verifying || isCoolingDown) return;
      if (code.length < 4) {
        setError('پین‌کد باید حداقل ۴ رقم باشد.');
        return;
      }
      setVerifying(true);
      setError(null);
      try {
        const ok = await verifyUserPin(userId, code);
        if (ok) {
          setPin('');
          setFailedAttempts(0);
          onUnlock();
          return;
        }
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
      } finally {
        setVerifying(false);
      }
    },
    [pin, verifying, isCoolingDown, userId, onUnlock, failedAttempts]
  );

  const appendDigit = useCallback(
    (d: string) => {
      if (verifying || isCoolingDown || !pinConfigured) return;
      setError(null);
      setPin((prev) => (prev.length < 6 ? prev + d : prev));
    },
    [verifying, isCoolingDown, pinConfigured]
  );

  const handleBackspace = useCallback(() => {
    if (verifying || isCoolingDown || !pinConfigured) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [verifying, isCoolingDown, pinConfigured]);

  useEffect(() => {
    if (!pinConfigured) return;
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
  }, [pinConfigured, appendDigit, handleBackspace, handleSubmit, pin.length, verifying, isCoolingDown]);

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
      className="min-h-[100dvh] w-full overflow-y-auto overflow-x-clip flex flex-col items-center px-4 py-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-gradient-to-b from-emerald-950 via-emerald-950 to-stone-950 text-ivory-50"
    >
      <div className="w-full max-w-sm my-auto rounded-3xl bg-white/10 backdrop-blur-md border border-gold-400/30 p-6 shadow-2xl space-y-5">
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
            {biometricEnabled && !pinConfigured
              ? 'برای مشاهده شجره‌نامه، اثر انگشت خود را لمس کنید'
              : biometricEnabled
                ? 'با اثر انگشت یا وارد کردن پین‌کد قفل را باز کنید'
                : 'برای مشاهده اطلاعات شجره‌نامه، پین‌کد ۴ تا ۶ رقمی خود را وارد کنید'}
          </p>
        </div>

        {/* Biometric Unlock Button */}
        {biometricEnabled && (
          <button
            type="button"
            disabled={bioChecking}
            onClick={() => void handleBiometricUnlock()}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-l from-emerald-600 to-emerald-700 hover:from-emerald-500 hover:to-emerald-600 active:scale-[0.98] text-white text-sm font-extrabold shadow-lg border border-emerald-400/30 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
          >
            {bioChecking ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Fingerprint className="w-6 h-6 text-gold-300" />
            )}
            <span>باز کردن با اثر انگشت</span>
          </button>
        )}

        {/* Error / Cooldown */}
        {error && (
          <div
            role="alert"
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold text-center"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              {error}
              {isCoolingDown && ` (${toPersianDigits(remainingSec)} ثانیه)`}
            </span>
          </div>
        )}

        {/* PIN Dot Indicators & Keypad (only if user configured a PIN) */}
        {pinConfigured && (
          <>
            <div className="flex items-center justify-center gap-2.5 py-1" aria-label="پین‌کد واردشده">
              {[0, 1, 2, 3, 4, 5].map((idx) => {
                const filled = idx < pin.length;
                const optionalSlot = idx >= 4;
                return (
                  <span
                    key={idx}
                    className={`w-3.5 h-3.5 rounded-full transition-all ${
                      filled
                        ? 'bg-gold-400 scale-110 shadow-[0_0_10px_rgba(216,179,106,0.7)]'
                        : optionalSlot
                          ? 'border border-ivory-200/25 bg-transparent'
                          : 'border-2 border-ivory-200/50 bg-transparent'
                    }`}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2.5 dir-ltr" dir="ltr">
              {KEYPAD_ROWS.flat().map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={verifying || isCoolingDown}
                  onClick={() => appendDigit(digit)}
                  className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 border border-white/15 text-xl font-extrabold text-ivory-50 transition-all disabled:opacity-40"
                >
                  {toPersianDigits(digit)}
                </button>
              ))}

              <button
                type="button"
                disabled={verifying || isCoolingDown || pin.length === 0}
                onClick={handleBackspace}
                aria-label="حذف رقم"
                className="h-14 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 border border-white/10 text-ivory-200 flex items-center justify-center transition-all disabled:opacity-30"
              >
                <Delete className="w-5 h-5" />
              </button>

              <button
                type="button"
                disabled={verifying || isCoolingDown}
                onClick={() => appendDigit('0')}
                className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 border border-white/15 text-xl font-extrabold text-ivory-50 transition-all disabled:opacity-40"
              >
                {toPersianDigits('0')}
              </button>

              <button
                type="button"
                disabled={verifying || isCoolingDown || pin.length < 4}
                onClick={() => void handleSubmit()}
                className="h-14 rounded-2xl bg-gold-500 hover:bg-gold-400 active:scale-95 text-emerald-950 text-sm font-black flex items-center justify-center transition-all disabled:opacity-40"
              >
                {verifying ? <Loader2 className="w-5 h-5 animate-spin" /> : 'ورود'}
              </button>
            </div>
          </>
        )}

        {/* Fallback Sign Out */}
        <div className="pt-2 border-t border-white/10 text-center">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleForgotSignOut()}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-ivory-200/80 hover:text-gold-300 transition-colors disabled:opacity-50"
          >
            {signingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span>خروج کامل و ورود مجدد با ایمیل</span>
          </button>
        </div>
      </div>
    </div>
  );
};
