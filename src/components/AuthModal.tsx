import React, { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { getAuthRedirectUrl, supabase } from '../lib/supabase';
import {
  CloudSyncStatus,
  evaluatePasswordStrength,
  translateAuthError,
} from '../utils/cloudSync';
import { toPersianDigits } from '../utils/persian';
import { PinSettingsCard } from './PinSettingsCard';

export type AuthModalMode = 'signin' | 'signup' | 'reset' | 'account';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  initialMode?: AuthModalMode;
  forcePasswordChange?: boolean;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  projectCount: number;
  onSyncNow: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onPinConfigChange?: () => void;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'هنوز همگام‌سازی نشده';
  try {
    const d = new Date(iso);
    const formatted = d.toLocaleTimeString('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    return toPersianDigits(formatted);
  } catch {
    return 'لحظاتی پیش';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  user,
  initialMode = 'signin',
  forcePasswordChange = false,
  syncStatus,
  lastSyncedAt,
  syncError,
  projectCount,
  onSyncNow,
  onSignOut,
  onPinConfigChange,
}) => {
  const [mode, setMode] = useState<AuthModalMode>(user ? 'account' : initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [showChangePassword, setShowChangePassword] = useState(forcePasswordChange);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [magicLoading, setMagicLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    if (user) {
      setMode('account');
      if (forcePasswordChange) {
        setShowChangePassword(true);
      }
    } else {
      setMode(initialMode === 'account' ? 'signin' : initialMode);
    }
  }, [isOpen, user, initialMode, forcePasswordChange]);

  if (!isOpen) return null;

  const strength = evaluatePasswordStrength(mode === 'account' ? newPassword : password);

  const strengthColor =
    strength.score <= 1
      ? 'bg-rose-500'
      : strength.score === 2
        ? 'bg-amber-500'
        : strength.score === 3
          ? 'bg-emerald-500'
          : 'bg-emerald-600';

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setFeedback({ type: 'err', text: 'لطفاً ایمیل و رمز عبور را وارد کنید.' });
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
      setPassword('');
      setFeedback({
        type: 'ok',
        text: 'با موفقیت وارد شدید! همگام‌سازی ابری شجره‌نامه‌ها آغاز شد.',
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

  const handleMagicLink = async () => {
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFeedback({ type: 'err', text: 'ابتدا آدرس ایمیل خود را وارد کنید تا لینک ورود ارسال شود.' });
      return;
    }

    setMagicLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
        options: {
          emailRedirectTo: getAuthRedirectUrl(),
        },
      });
      if (error) {
        setFeedback({ type: 'err', text: translateAuthError(error.message) });
        return;
      }
      setFeedback({
        type: 'ok',
        text: 'لینک ورود امن به ایمیل شما ارسال شد. ایمیل (و پوشه Spam) را بررسی و روی لینک کلیک کنید.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: translateAuthError(err instanceof Error ? err.message : ''),
      });
    } finally {
      setMagicLoading(false);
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
      setPassword('');
      setConfirmPassword('');
      if (data.session) {
        setFeedback({
          type: 'ok',
          text: 'حساب کاربری شما ساخته شد و همگام‌سازی ابری فعال گردید.',
        });
      } else {
        setFeedback({
          type: 'ok',
          text: 'ثبت‌نام انجام شد! لطفاً ایمیل خود را بررسی کرده و روی لینک تأیید کلیک کنید تا وارد حساب شوید.',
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
        text: 'لینک بازیابی رمز عبور به ایمیل شما ارسال شد. پس از کلیک روی لینک، رمز جدید را تنظیم کنید.',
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

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!strength.isValid) {
      setFeedback({
        type: 'err',
        text: 'رمز عبور جدید باید حداقل ۸ کاراکتر و شامل حروف و عدد باشد.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setFeedback({ type: 'err', text: 'رمز عبور جدید و تکرار آن یکسان نیستند.' });
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setFeedback({ type: 'err', text: translateAuthError(error.message) });
        return;
      }
      setNewPassword('');
      setConfirmNewPassword('');
      setShowChangePassword(false);
      setFeedback({ type: 'ok', text: 'رمز عبور شما با موفقیت تغییر یافت.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: translateAuthError(err instanceof Error ? err.message : ''),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      if (onSignOut) {
        await onSignOut();
      } else {
        await supabase.auth.signOut();
      }
      setShowChangePassword(false);
      setMode('signin');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const isEmailConfirmed = Boolean(user?.email_confirmed_at);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain touch-pan-y bg-ivory-50 dark:bg-stone-950 border border-ivory-300 dark:border-stone-800 rounded-t-3xl sm:rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-ivory-200 dark:border-stone-800 bg-ivory-50/95 dark:bg-stone-950/95 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-800 text-gold-400 flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-emerald-950 dark:text-ivory-100">
                {user ? 'امنیت و حساب ابری' : 'ورود با ایمیل و ذخیره ابری'}
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                حفاظت‌شده با Row Level Security در Supabase
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-500 hover:bg-ivory-200 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {feedback && (
            <div
              className={`flex items-start gap-2.5 p-3.5 rounded-2xl text-xs font-semibold leading-relaxed border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {user ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-stone-500 dark:text-stone-400">حساب متصل</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      isEmailConfirmed
                        ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isEmailConfirmed ? 'ایمیل تأیید شده' : 'در انتظار تأیید'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm font-bold text-stone-900 dark:text-stone-100 break-all">
                  <Mail className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                  <span dir="ltr">{user.email}</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-emerald-950 dark:text-emerald-200">
                    <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span>وضعیت همگام‌سازی ابری</span>
                  </div>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      syncStatus === 'syncing'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200'
                        : syncStatus === 'error'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                    }`}
                  >
                    {syncStatus === 'syncing'
                      ? 'در حال همگام‌سازی...'
                      : syncStatus === 'error'
                        ? 'خطا در همگام‌سازی'
                        : 'همگام‌سازی خودکار فعال'}
                  </span>
                </div>

                <div className="text-xs text-stone-600 dark:text-stone-300 space-y-1">
                  <p>تعداد شجره‌نامه‌های همگام‌شده: {toPersianDigits(projectCount)} پروژه</p>
                  <p>آخرین ذخیره ابری: {formatSyncTime(lastSyncedAt)}</p>
                  {syncError && (
                    <p className="text-rose-600 dark:text-rose-400 font-semibold">{syncError}</p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void onSyncNow()}
                  disabled={syncStatus === 'syncing'}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-xs font-bold transition-colors"
                >
                  <RefreshCw className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  همگام‌سازی الان
                </button>
              </div>

              <div className="rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowChangePassword((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-xs font-bold text-stone-800 dark:text-stone-100 hover:bg-ivory-100/70 dark:hover:bg-stone-800/60 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-gold-600 dark:text-gold-400" />
                    تغییر رمز عبور حساب
                  </span>
                  <span className="text-stone-400">{showChangePassword ? 'بستن' : 'تغییر'}</span>
                </button>

                {showChangePassword && (
                  <form
                    onSubmit={handleUpdatePassword}
                    className="p-4 pt-3 space-y-3 border-t border-ivory-200 dark:border-stone-800"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                        رمز عبور جدید
                      </label>
                      <input
                        type="password"
                        dir="ltr"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="حداقل ۸ کاراکتر (حرف + عدد)"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    {newPassword.length > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-stone-500">قدرت رمز عبور:</span>
                          <span className="font-bold text-stone-700 dark:text-stone-200">
                            {strength.label}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-ivory-200 dark:bg-stone-800 overflow-hidden">
                          <div
                            className={`h-full transition-all ${strengthColor}`}
                            style={{ width: `${(strength.score / 4) * 100}%` }}
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                        تکرار رمز عبور جدید
                      </label>
                      <input
                        type="password"
                        dir="ltr"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="تکرار رمز جدید"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gold-600 hover:bg-gold-700 disabled:opacity-60 text-white text-xs font-bold"
                    >
                      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                      ذخیره رمز عبور جدید
                    </button>
                  </form>
                )}
              </div>

              <PinSettingsCard userId={user.id} userEmail={user.email ?? null} onPinConfigChange={onPinConfigChange} />

              <button
                type="button"
                onClick={handleSignOut}
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold transition-colors"
              >
                <LogOut className="w-4 h-4" />
                خروج امن از حساب
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-ivory-200/70 dark:bg-stone-900 border border-ivory-300/80 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setFeedback(null);
                  }}
                  className={`py-2 rounded-xl text-xs font-bold transition-all ${
                    mode === 'signin'
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  ورود با ایمیل
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setFeedback(null);
                  }}
                  className={`py-2 rounded-xl text-xs font-bold transition-all ${
                    mode === 'signup'
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  ثبت‌نام جدید
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('reset');
                    setFeedback(null);
                  }}
                  className={`py-2 rounded-xl text-xs font-bold transition-all ${
                    mode === 'reset'
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  بازیابی رمز
                </button>
              </div>

              {mode === 'signin' && (
                <form onSubmit={handleSignIn} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      آدرس ایمیل
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        dir="ltr"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full pr-10 pl-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      رمز عبور
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pr-10 pl-10 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    ورود به حساب ابری
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-ivory-300 dark:border-stone-800" />
                    <span className="mx-3 text-[11px] text-stone-400">یا بدون رمز عبور</span>
                    <div className="flex-grow border-t border-ivory-300 dark:border-stone-800" />
                  </div>

                  <button
                    type="button"
                    onClick={handleMagicLink}
                    disabled={magicLoading}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-gold-500/50 bg-gold-500/10 hover:bg-gold-500/20 text-gold-800 dark:text-gold-300 text-xs font-bold transition-colors"
                  >
                    {magicLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    ارسال لینک ورود سریع به ایمیل (Magic Link)
                  </button>
                </form>
              )}

              {mode === 'signup' && (
                <form onSubmit={handleSignUp} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      آدرس ایمیل
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        dir="ltr"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full pr-10 pl-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      رمز عبور
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        required
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="حداقل ۸ کاراکتر (حروف و اعداد)"
                        className="w-full pr-10 pl-10 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    {password.length > 0 && (
                      <div className="mt-2 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-stone-500">قدرت رمز عبور:</span>
                          <span className="font-bold text-stone-700 dark:text-stone-200">
                            {strength.label}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-ivory-200 dark:bg-stone-800 overflow-hidden">
                          <div
                            className={`h-full transition-all ${strengthColor}`}
                            style={{ width: `${(strength.score / 4) * 100}%` }}
                          />
                        </div>
                        {strength.hints.length > 0 && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            نیازمندی‌ها: {strength.hints.join(' • ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      تکرار رمز عبور
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="تکرار رمز عبور"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors"
                  >
                    {loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    ساخت حساب و ذخیره ابری
                  </button>
                </form>
              )}

              {mode === 'reset' && (
                <form onSubmit={handleResetPassword} className="space-y-3.5">
                  <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                    ایمیل خود را وارد کنید تا لینک امن تنظیم مجدد رمز عبور برای شما ارسال شود.
                  </p>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      آدرس ایمیل
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        dir="ltr"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full pr-10 pl-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-colors"
                  >
                    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                    ارسال لینک بازیابی رمز عبور
                  </button>
                </form>
              )}

              <div className="p-3 rounded-2xl bg-ivory-100/90 dark:bg-stone-900/80 border border-ivory-300/70 dark:border-stone-800 text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                <strong className="text-emerald-900 dark:text-emerald-300">امنیت داده‌های خاندان: </strong>
                با ورود به حساب ابری، شجره‌نامه‌های شما بین گوشی اندروید و کامپیوتر همگام می‌شوند و فقط با کلید نشست اختصاصی حساب شما قابل مشاهده و ویرایش هستند. استفاده آفلاین بدون حساب نیز همیشه رایگان و فعال است.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
