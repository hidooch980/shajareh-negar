import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { getAuthRedirectUrl, supabase } from '../lib/supabase';
import { APP_VERSION } from '../utils/appUpdater';
import {
  hasStoredBiometricLogin,
  isBiometricAvailable,
  loginWithBiometricCredentials,
  saveNativeBiometricLoginCredentials,
} from '../utils/biometricAuth';
import { evaluatePasswordStrength, translateAuthError } from '../utils/cloudSync';
import { isNativePlatform } from '../utils/nativeAndroid';
import { toPersianDigits } from '../utils/persian';

type GateTab = 'signin' | 'signup' | 'reset';

interface AuthGateScreenProps {
  darkMode: boolean;
  onToggleDark: () => void;
  hasPendingInvite: boolean;
  isOnline?: boolean;
  onContinueOffline?: () => void;
  onRegisterBackHandler?: (handler: (() => boolean) | null) => void;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  darkMode,
  onToggleDark,
  hasPendingInvite,
  isOnline = true,
  onContinueOffline,
  onRegisterBackHandler,
}) => {
  const [tab, setTab] = useState<GateTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [nativeBiometricReady, setNativeBiometricReady] = useState(false);
  const [hasSavedBioLogin, setHasSavedBioLogin] = useState(false);
  const [rememberForBiometric, setRememberForBiometric] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    const saved = hasStoredBiometricLogin();
    setHasSavedBioLogin(saved);
    if (isNativePlatform()) {
      isBiometricAvailable()
        .then((res) => {
          if (active && res.available && res.kind === 'native') {
            setNativeBiometricReady(true);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  // Hardware Android Back returns from signup/reset back to signin
  useEffect(() => {
    if (!onRegisterBackHandler) return;
    onRegisterBackHandler(() => {
      if (tab !== 'signin') {
        setTab('signin');
        setFeedback(null);
        return true;
      }
      return false;
    });
    return () => onRegisterBackHandler(null);
  }, [onRegisterBackHandler, tab]);

  const strength = evaluatePasswordStrength(password);
  const strengthColor =
    strength.score <= 1
      ? 'bg-rose-500'
      : strength.score === 2
        ? 'bg-amber-500'
        : strength.score === 3
          ? 'bg-emerald-500'
          : 'bg-emerald-600';

  const switchTab = (next: GateTab) => {
    setTab(next);
    setFeedback(null);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setFeedback({ type: 'err', text: 'لطفاً نام کاربری (ایمیل) و رمز عبور را وارد کنید.' });
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) {
        setFeedback({ type: 'err', text: translateAuthError(error.message) });
        return;
      }
      if (nativeBiometricReady && rememberForBiometric) {
        await saveNativeBiometricLoginCredentials(trimmedEmail, password).catch(() => {});
      }
      setPassword('');
      setFeedback({
        type: 'ok',
        text: 'ورود موفق! در حال ورود به برنامه...',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: translateAuthError(err instanceof Error ? err.message : ''),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricSignIn = async () => {
    if (biometricLoading || loading) return;
    setFeedback(null);
    setBiometricLoading(true);
    try {
      const creds = await loginWithBiometricCredentials();
      if (!creds) {
        setFeedback({
          type: 'err',
          text: 'اطلاعات ورود با اثر انگشت روی دستگاه یافت نشد. یک بار با ایمیل و رمز عبور وارد شوید.',
        });
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: creds.email,
        password: creds.password,
      });
      if (error) {
        setFeedback({ type: 'err', text: translateAuthError(error.message) });
        return;
      }
      setFeedback({
        type: 'ok',
        text: 'ورود با اثر انگشت تأیید شد! در حال ورود به برنامه...',
      });
    } catch {
      setFeedback({
        type: 'err',
        text: 'احراز هویت با اثر انگشت لغو شد یا ناموفق بود.',
      });
    } finally {
      setBiometricLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFeedback({ type: 'err', text: 'لطفاً آدرس ایمیل معتبر وارد کنید.' });
      return;
    }
    if (!strength.isValid) {
      setFeedback({
        type: 'err',
        text: 'رمز عبور باید حداقل ۸ کاراکتر و شامل حروف و عدد باشد.',
      });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ type: 'err', text: 'رمز عبور و تکرار آن یکسان نیستند.' });
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          emailRedirectTo: getAuthRedirectUrl(),
        },
      });
      if (error) {
        setFeedback({ type: 'err', text: translateAuthError(error.message) });
        return;
      }
      if (data.session && nativeBiometricReady && rememberForBiometric) {
        await saveNativeBiometricLoginCredentials(trimmedEmail, password).catch(() => {});
      }
      setPassword('');
      setConfirmPassword('');
      if (data.session) {
        setFeedback({
          type: 'ok',
          text: 'حساب کاربری شما ساخته شد! در حال ورود به برنامه...',
        });
      } else {
        setFeedback({
          type: 'ok',
          text: 'ثبت‌نام انجام شد! لطفاً ایمیل خود را بررسی کرده و روی لینک تأیید کلیک کنید، سپس وارد شوید.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: translateAuthError(err instanceof Error ? err.message : ''),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFeedback({ type: 'err', text: 'لطفاً ایمیل حساب کاربری خود را وارد کنید.' });
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: getAuthRedirectUrl(),
      });
      if (error) {
        setFeedback({ type: 'err', text: translateAuthError(error.message) });
        return;
      }
      setFeedback({
        type: 'ok',
        text: 'لینک بازیابی رمز عبور به ایمیل شما ارسال شد.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: translateAuthError(err instanceof Error ? err.message : ''),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] w-full relative overflow-y-auto overflow-x-clip flex flex-col items-center px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.75rem,env(safe-area-inset-bottom))] bg-gradient-to-b from-emerald-950 via-emerald-950 to-stone-950 text-stone-800 dark:text-stone-100"
    >
      {/* Subtle heritage radial glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-gold-500/12 blur-3xl" />
        <div className="absolute -bottom-36 -left-24 w-[380px] h-[380px] rounded-full bg-emerald-600/15 blur-3xl" />
      </div>

      {/* Top bar: dark mode toggle */}
      <div className="relative z-10 w-full max-w-md flex items-center justify-end mb-2">
        <button
          type="button"
          onClick={onToggleDark}
          title={darkMode ? 'حالت روشن' : 'حالت تاریک'}
          className="w-10 h-10 rounded-2xl flex items-center justify-center bg-white/10 hover:bg-white/15 border border-white/15 text-ivory-100 backdrop-blur-md transition-colors"
        >
          {darkMode ? <Sun className="w-4 h-4 text-gold-300" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Centered minimalist login card */}
      <div className="relative z-10 w-full max-w-md my-auto py-2">
        <div className="flex flex-col items-center text-center mb-5">
          <div className="w-16 h-16 rounded-2xl p-1 bg-gradient-to-br from-gold-400 via-gold-500 to-emerald-700 shadow-2xl mb-3">
            <div className="w-full h-full rounded-[13px] overflow-hidden bg-emerald-950 flex items-center justify-center">
              <img src="./icon.svg" alt="شجره‌نگار" className="w-full h-full object-cover" />
            </div>
          </div>
          <h1 className="text-2xl font-black text-ivory-50 tracking-tight">شجره‌نگار</h1>
          <p className="text-xs text-ivory-200/75 mt-1">
            {tab === 'signin'
              ? 'ورود به حساب کاربری'
              : tab === 'signup'
                ? 'ساخت حساب کاربری جدید'
                : 'بازیابی رمز عبور'}
          </p>
        </div>

        <div className="rounded-3xl bg-ivory-50 dark:bg-stone-900 border border-gold-500/30 dark:border-stone-800 shadow-2xl overflow-hidden">
          {hasPendingInvite && (
            <div className="px-5 py-3 bg-emerald-900/95 text-ivory-50 text-xs font-semibold flex items-center gap-2 border-b border-gold-500/25">
              <ShieldCheck className="w-4 h-4 text-gold-400 shrink-0" />
              <span>دعوت‌نامه همکاری آماده است؛ برای پیوستن وارد شوید.</span>
            </div>
          )}

          <div className="p-5 sm:p-6 space-y-4">
            {tab !== 'signin' && (
              <button
                type="button"
                onClick={() => switchTab('signin')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-400 hover:underline"
              >
                <ArrowRight className="w-3.5 h-3.5" />
                بازگشت به صفحه ورود
              </button>
            )}

            {feedback && (
              <div
                role="alert"
                className={`p-3 rounded-2xl text-xs font-semibold flex items-start gap-2 border ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
                }`}
              >
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                )}
                <span className="leading-relaxed">{feedback.text}</span>
              </div>
            )}

            {tab === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    نام کاربری (ایمیل)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      dir="ltr"
                      autoComplete="username email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pr-10 pl-3.5 py-3 rounded-2xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    رمز عبور
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pr-10 pl-11 py-3 rounded-2xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'مخفی کردن رمز' : 'نمایش رمز'}
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {nativeBiometricReady && (
                  <label className="flex items-center gap-2 text-xs text-stone-600 dark:text-stone-300 cursor-pointer select-none pt-0.5">
                    <input
                      type="checkbox"
                      checked={rememberForBiometric}
                      onChange={(e) => setRememberForBiometric(e.target.checked)}
                      className="w-4 h-4 rounded accent-emerald-700"
                    />
                    <span>فعال‌سازی ورود سریع با اثر انگشت برای دفعات بعد</span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={loading || biometricLoading}
                  className="w-full py-3.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:scale-[0.99] text-white text-sm font-extrabold shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  <span>ورود به برنامه</span>
                </button>

                {hasSavedBioLogin && nativeBiometricReady && (
                  <button
                    type="button"
                    onClick={() => void handleBiometricSignIn()}
                    disabled={loading || biometricLoading}
                    className="w-full py-3 rounded-2xl border-2 border-emerald-700/40 dark:border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-950/50 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 text-sm font-extrabold flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                  >
                    {biometricLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Fingerprint className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                    )}
                    <span>ورود با اثر انگشت</span>
                  </button>
                )}

                <div className="pt-2 border-t border-ivory-200 dark:border-stone-800 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => switchTab('signup')}
                    className="font-bold text-emerald-800 dark:text-emerald-400 hover:underline"
                  >
                    ساخت حساب جدید
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('reset')}
                    className="font-semibold text-stone-500 dark:text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                  >
                    فراموشی رمز عبور
                  </button>
                </div>
              </form>
            )}

            {tab === 'signup' && (
              <form onSubmit={handleSignUp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    ایمیل
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pr-10 pl-3.5 py-3 rounded-2xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    رمز عبور (حداقل ۸ کاراکتر، حروف و عدد)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pr-10 pl-11 py-3 rounded-2xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {password.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-ivory-200 dark:bg-stone-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${strengthColor}`}
                          style={{ width: `${Math.max(15, (strength.score / 4) * 100)}%` }}
                        />
                      </div>
                      <p className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                        قدرت رمز عبور: {strength.label}
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    تکرار رمز عبور
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pr-10 pl-3.5 py-3 rounded-2xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-extrabold shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>ساخت حساب و ورود</span>
                </button>
              </form>
            )}

            {tab === 'reset' && (
              <form onSubmit={handleResetPassword} className="space-y-3.5">
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                  ایمیل حساب کاربری خود را وارد کنید تا لینک تغییر رمز عبور برایتان ارسال شود.
                </p>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full pr-10 pl-3.5 py-3 rounded-2xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3.5 rounded-2xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-extrabold shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>ارسال لینک بازیابی رمز</span>
                </button>
              </form>
            )}
            {onContinueOffline && (
              <div className="mt-4 pt-4 border-t border-ivory-200 dark:border-stone-800 space-y-2">
                <button
                  type="button"
                  onClick={onContinueOffline}
                  className={`w-full py-3 px-4 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all border ${
                    !isOnline
                      ? 'bg-amber-500 hover:bg-amber-600 text-stone-950 border-amber-400 shadow-lg'
                      : 'bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-emerald-950 dark:text-ivory-100 border-ivory-300 dark:border-stone-700'
                  }`}
                >
                  <WifiOff className="w-4 h-4 shrink-0" />
                  <span>ادامه در حالت آفلاین (بدون اینترنت)</span>
                </button>
                <p className="text-[11px] text-center text-stone-500 dark:text-stone-400 leading-relaxed">
                  {!isOnline
                    ? 'اتصال اینترنت برقرار نیست — اطلاعات شما روی دستگاه ذخیره می‌شود و پس از اتصال خودکار همگام‌سازی می‌گردد.'
                    : 'اطلاعات به‌صورت امن روی دستگاه شما ذخیره می‌شود و پس از ورود و اتصال اینترنت همگام‌سازی خواهد شد.'}
                </p>
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-[11px] text-ivory-200/50 mt-4">
          نسخه {toPersianDigits(APP_VERSION)}
        </p>
      </div>
    </div>
  );
};
