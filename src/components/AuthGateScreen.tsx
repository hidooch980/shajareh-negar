import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPlus,
  ArrowRight,
  BookOpen,
  GitBranch,
  Images,
  LogIn,
  Network,
  TreePine,
  Users,
} from 'lucide-react';
import { getAuthRedirectUrl, supabase } from '../lib/supabase';
import { APP_VERSION } from '../utils/appUpdater';
import { evaluatePasswordStrength, translateAuthError } from '../utils/cloudSync';
import { toPersianDigits } from '../utils/persian';

type GateTab = 'signin' | 'signup' | 'reset';

interface AuthGateScreenProps {
  darkMode: boolean;
  onToggleDark: () => void;
  hasPendingInvite: boolean;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  darkMode,
  onToggleDark,
  hasPendingInvite,
}) => {
  const [tab, setTab] = useState<GateTab>('signin');
  const [screenView, setScreenView] = useState<'landing' | 'auth'>('landing');

  // Android hardware back / browser back returns from auth to landing
  useEffect(() => {
    const onPop = () => setScreenView('landing');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openAuth = (nextTab: GateTab) => {
    setTab(nextTab);
    setFeedback(null);
    setScreenView('auth');
    try {
      window.history.pushState({ shajarehAuth: true }, '');
    } catch {
      /* ignore */
    }
    window.scrollTo?.(0, 0);
  };

  const backToLanding = () => {
    if (window.history.state?.shajarehAuth) {
      window.history.back();
    } else {
      setScreenView('landing');
    }
  };
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [magicLoading, setMagicLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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
        text: 'ورود موفق! در حال بازیابی امن شجره‌نامه‌های شما...',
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
      setFeedback({
        type: 'err',
        text: 'ابتدا آدرس ایمیل خود را وارد کنید تا لینک ورود ارسال شود.',
      });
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
        text: 'لینک ورود امن به ایمیل شما ارسال شد. صندوق ورودی (و پوشه Spam) را بررسی و روی لینک کلیک کنید.',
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
          text: 'حساب کاربری شما ساخته شد! در حال ورود به فضای امن شجره‌نگار...',
        });
      } else {
        setFeedback({
          type: 'ok',
          text: 'ثبت‌نام انجام شد! لطفاً ایمیل خود را بررسی کرده و روی لینک تأیید کلیک کنید، سپس از تب ورود وارد شوید.',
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

  if (screenView === 'landing') {
    const features = [
      { icon: TreePine, title: 'رسم شجره‌نامه تعاملی و نمودار دایره‌ای', text: 'نمایش نسل‌به‌نسل با جستجوی هوشمند' },
      { icon: BookOpen, title: 'استودیو کتاب و خروجی چاپ و EPUB', text: 'طراحی جلد، صفحه‌بندی چاپی و کتاب الکترونیکی' },
      { icon: Network, title: 'نسبت‌یاب هوشمند فامیلی', text: 'پیدا کردن دقیق نسبت خویشاوندی بین اعضای خانواده' },
      { icon: Images, title: 'گالری خاطرات و صدای ماندگار', text: 'ثبت عکس‌ها و خاطرات صوتی با کد QR داخل کتاب' },
      { icon: Users, title: 'همکاری خانوادگی با تعیین نقش', text: 'دعوت از راویان و ویرایشگران با سطح دسترسی مشخص' },
      { icon: ShieldCheck, title: 'امنیت و پشتیبان‌گیری رمزنگاری‌شده', text: 'حساب ابری اختصاصی، قفل پین‌کد و پشتیبان AES-256' },
    ];
    const steps = ['ورود یا ساخت حساب کاربری', 'ثبت اعضای خانواده و خاطرات', 'مشاهده درخت، چاپ کتاب یا ذخیره پشتیبان امن'];
    return (
      <div dir="rtl" className="min-h-[100dvh] w-full overflow-x-hidden bg-ivory-50 dark:bg-stone-950 text-stone-800 dark:text-stone-100 pb-[env(safe-area-inset-bottom)]">
        <header className="sticky top-0 z-20 bg-emerald-950/95 backdrop-blur-md border-b border-gold-400/30 pt-[env(safe-area-inset-top)]">
          <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center text-gold-300">
                <GitBranch className="w-5 h-5" />
              </div>
              <span className="font-extrabold text-lg text-ivory-50">شجره‌نگار</span>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={onToggleDark} title={darkMode ? 'حالت روشن' : 'حالت تاریک'} className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/10 text-gold-300 border border-gold-400/30">
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button type="button" onClick={() => openAuth('signin')} className="h-9 px-4 rounded-xl bg-gold-500 hover:bg-gold-400 text-emerald-950 font-bold text-sm flex items-center gap-1.5">
                <LogIn className="w-4 h-4" /> ورود
              </button>
            </div>
          </div>
        </header>

        {hasPendingInvite && (
          <div className="max-w-5xl mx-auto px-4 mt-4">
            <div className="rounded-2xl border border-gold-400/60 bg-gold-500/15 px-4 py-3 flex items-start gap-3 text-sm">
              <Mail className="w-5 h-5 text-gold-600 dark:text-gold-300 shrink-0 mt-0.5" />
              <p className="leading-relaxed font-bold">شما برای همکاری در ثبت یک شجره‌نامه دعوت شده‌اید — برای مشاهده و همکاری وارد حساب خود شوید</p>
            </div>
          </div>
        )}

        <section className="max-w-5xl mx-auto px-4 pt-10 pb-8 text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-900 border border-gold-400/50 flex items-center justify-center text-gold-300 shadow-lg mb-5">
            <TreePine className="w-8 h-8" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-emerald-900 dark:text-gold-300 mb-3">شجره‌نگار</h1>
          <p className="text-base sm:text-lg leading-loose text-stone-700 dark:text-stone-300 max-w-2xl mx-auto">
            سامانه اختصاصی ثبت شجره‌نامه، نگهداری میراث خانوادگی و تبدیل آن به کتاب یادگاری
          </p>
          <div className="mt-6 max-w-2xl mx-auto rounded-2xl border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 flex items-start gap-3 text-right text-sm">
            <Lock className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed"><b>حریم خصوصی:</b> اطلاعات شجره‌نامه هر خاندان کاملاً محرمانه است و صرفاً پس از ورود به حساب کاربری نمایش داده می‌شود.</p>
          </div>
          <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
            <button type="button" onClick={() => openAuth('signin')} className="h-12 px-6 rounded-2xl bg-emerald-800 hover:bg-emerald-700 text-ivory-50 font-bold flex items-center justify-center gap-2 shadow-lg">
              <LogIn className="w-5 h-5" /> ورود به حساب کاربری
            </button>
            <button type="button" onClick={() => openAuth('signup')} className="h-12 px-6 rounded-2xl border-2 border-gold-500 text-gold-700 dark:text-gold-300 hover:bg-gold-500/10 font-bold flex items-center justify-center gap-2">
              <UserPlus className="w-5 h-5" /> ساخت حساب جدید
            </button>
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 pb-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-white dark:bg-stone-900 border border-ivory-200 dark:border-stone-800 p-5 shadow-sm">
                <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-gold-300 flex items-center justify-center mb-3">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-extrabold text-emerald-900 dark:text-ivory-50 mb-1">{title}</h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="max-w-5xl mx-auto px-4 pb-10">
          <h2 className="text-2xl font-extrabold text-center text-emerald-900 dark:text-gold-300 mb-6">چگونه کار می‌کند؟</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {steps.map((st, i) => (
              <div key={st} className="rounded-2xl bg-white dark:bg-stone-900 border border-ivory-200 dark:border-stone-800 p-5 flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-gold-500 text-emerald-950 font-extrabold flex items-center justify-center shrink-0">{toPersianDigits(String(i + 1))}</span>
                <span className="font-bold text-sm leading-relaxed">{st}</span>
              </div>
            ))}
          </div>
        </section>

        <footer className="bg-emerald-950 text-ivory-50 px-4 py-8 text-center">
          <p className="font-bold mb-4">میراث خانوادگی خود را همین امروز ثبت کنید</p>
          <button type="button" onClick={() => openAuth('signin')} className="h-11 px-6 rounded-2xl bg-gold-500 hover:bg-gold-400 text-emerald-950 font-bold inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> شروع کنید
          </button>
          <div className="mt-5">
            <span className="text-xs font-bold px-3 py-1 rounded-full border border-gold-400/40 text-gold-300">نسخه ۸.۳</span>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] w-full relative overflow-x-hidden flex flex-col justify-center items-center px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-gradient-to-b from-emerald-950 via-emerald-950 to-stone-950 dark:from-stone-950 dark:via-emerald-950/90 dark:to-stone-950 text-stone-800 dark:text-stone-100"
    >
      {/* Subtle heritage radial glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-gold-500/15 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-emerald-500/15 blur-3xl" />
      </div>

      {/* Top-left theme toggle */}
      <button
        type="button"
        onClick={onToggleDark}
        title={darkMode ? 'حالت روشن' : 'حالت تاریک'}
        className="fixed top-[max(1rem,env(safe-area-inset-top))] left-4 z-20 w-10 h-10 rounded-xl flex items-center justify-center bg-white/10 hover:bg-white/20 text-gold-300 border border-gold-400/30 backdrop-blur-md transition-colors"
      >
        {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
      </button>

      <div className="relative z-10 w-full max-w-md space-y-4">
        <button
          type="button"
          onClick={backToLanding}
          className="flex items-center gap-1.5 text-sm font-bold text-gold-300 hover:text-gold-200"
        >
          <ArrowRight className="w-4 h-4" /> بازگشت به صفحه توضیحات
        </button>
        {/* Pending narrator invitation banner */}
        {hasPendingInvite && (
          <div className="rounded-2xl border border-gold-400/50 bg-gold-500/15 backdrop-blur-md px-4 py-3 text-ivory-50 flex items-start gap-3 shadow-lg">
            <div className="w-9 h-9 rounded-xl bg-gold-500/25 border border-gold-400/40 flex items-center justify-center shrink-0 text-gold-300">
              <Mail className="w-4 h-4" />
            </div>
            <div className="text-xs leading-relaxed">
              <p className="font-extrabold text-gold-300 mb-0.5">
                دعوت‌نامه شجره‌نامه خانوادگی
              </p>
              <p className="text-ivory-100/90">
                دعوت‌نامه شجره‌نامه خانوادگی — برای مشاهده یا همکاری وارد حساب خود شوید یا ثبت‌نام کنید
              </p>
            </div>
          </div>
        )}

        {/* Brand Crest */}
        <div className="text-center space-y-2.5">
          <div className="mx-auto w-20 h-20 rounded-3xl p-1 bg-gradient-to-br from-gold-400 via-gold-500 to-emerald-700 shadow-2xl shadow-black/40">
            <div className="w-full h-full rounded-[20px] overflow-hidden bg-emerald-950 flex items-center justify-center">
              <img src="./icon.svg" alt="نشان شجره‌نگار" className="w-full h-full object-cover" />
            </div>
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-ivory-50">
              شجره‌نگار
            </h1>
            <p className="text-xs sm:text-sm text-emerald-200/85 mt-1">
              آرشیو امن شجره‌نامه، خاطرات و کتاب نفیس خاندان
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-900/70 border border-gold-400/35 text-[11px] font-bold text-gold-300 shadow-sm">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>محافظت‌شده با احراز هویت ایمیل و امنیت RLS</span>
          </div>
        </div>

        {/* Main Auth Card */}
        <div className="rounded-3xl bg-ivory-50 dark:bg-stone-900 border border-gold-500/30 dark:border-stone-800 shadow-2xl overflow-hidden">
          {/* 3-Tab Switcher */}
          <div className="p-2 bg-ivory-100/90 dark:bg-stone-950/70 border-b border-ivory-200 dark:border-stone-800">
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => switchTab('signin')}
                className={`py-2.5 px-2 rounded-2xl text-xs font-extrabold transition-all flex items-center justify-center gap-1 ${
                  tab === 'signin'
                    ? 'bg-emerald-800 text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
                }`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>ورود با ایمیل</span>
              </button>
              <button
                type="button"
                onClick={() => switchTab('signup')}
                className={`py-2.5 px-2 rounded-2xl text-xs font-extrabold transition-all flex items-center justify-center gap-1 ${
                  tab === 'signup'
                    ? 'bg-emerald-800 text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span>ثبت‌نام جدید</span>
              </button>
              <button
                type="button"
                onClick={() => switchTab('reset')}
                className={`py-2.5 px-2 rounded-2xl text-xs font-extrabold transition-all flex items-center justify-center gap-1 ${
                  tab === 'reset'
                    ? 'bg-emerald-800 text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>بازیابی رمز</span>
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {feedback && (
              <div
                role="alert"
                className={`rounded-2xl px-3.5 py-3 text-xs font-semibold flex items-start gap-2.5 border ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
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

            {/* SIGN IN TAB */}
            {tab === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="gate-signin-email"
                    className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5"
                  >
                    آدرس ایمیل
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-signin-email"
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pr-10 pl-3.5 py-3 rounded-2xl text-sm bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-700 text-stone-900 dark:text-ivory-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gate-signin-password"
                    className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5"
                  >
                    رمز عبور
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-signin-password"
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pr-10 pl-10 py-3 rounded-2xl text-sm bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-700 text-stone-900 dark:text-ivory-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'مخفی کردن رمز' : 'نمایش رمز'}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || magicLoading}
                  className="w-full py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:scale-[0.99] text-white text-sm font-extrabold shadow-md shadow-emerald-950/20 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-gold-300" />
                  )}
                  <span>ورود امن به شجره‌نگار</span>
                </button>

                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t border-ivory-300 dark:border-stone-800" />
                  <span className="px-3 text-[11px] font-semibold text-stone-400">یا</span>
                  <div className="flex-1 border-t border-ivory-300 dark:border-stone-800" />
                </div>

                <button
                  type="button"
                  onClick={handleMagicLink}
                  disabled={loading || magicLoading}
                  className="w-full py-2.5 rounded-2xl border border-gold-500/40 bg-gold-500/10 hover:bg-gold-500/20 text-emerald-950 dark:text-gold-300 text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {magicLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-gold-600 dark:text-gold-400" />
                  )}
                  <span>ارسال لینک ورود به ایمیل (Magic Link)</span>
                </button>
              </form>
            )}

            {/* SIGN UP TAB */}
            {tab === 'signup' && (
              <form onSubmit={handleSignUp} className="space-y-3.5">
                <div>
                  <label
                    htmlFor="gate-signup-email"
                    className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5"
                  >
                    آدرس ایمیل
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-signup-email"
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pr-10 pl-3.5 py-3 rounded-2xl text-sm bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-700 text-stone-900 dark:text-ivory-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gate-signup-password"
                    className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5"
                  >
                    رمز عبور جدید
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-signup-password"
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="حداقل ۸ کاراکتر (حروف و عدد)"
                      className="w-full pr-10 pl-10 py-3 rounded-2xl text-sm bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-700 text-stone-900 dark:text-ivory-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'مخفی کردن رمز' : 'نمایش رمز'}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-1"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Live Persian Password Strength Meter */}
                  {password.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-stone-500 dark:text-stone-400">قدرت رمز عبور:</span>
                        <span
                          className={`font-bold ${
                            strength.score <= 1
                              ? 'text-rose-600 dark:text-rose-400'
                              : strength.score === 2
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {strength.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1 h-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`rounded-full transition-colors ${
                              strength.score >= step
                                ? strengthColor
                                : 'bg-ivory-200 dark:bg-stone-800'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="gate-signup-confirm"
                    className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5"
                  >
                    تکرار رمز عبور
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-signup-confirm"
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="تکرار رمز عبور"
                      className="w-full pr-10 pl-3.5 py-3 rounded-2xl text-sm bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-700 text-stone-900 dark:text-ivory-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-700"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:scale-[0.99] text-white text-sm font-extrabold shadow-md shadow-emerald-950/20 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4 text-gold-300" />
                  )}
                  <span>ساخت حساب امن</span>
                </button>
              </form>
            )}

            {/* RESET PASSWORD TAB */}
            {tab === 'reset' && (
              <form onSubmit={handleResetPassword} className="space-y-3.5">
                <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                  آدرس ایمیل حساب خود را وارد کنید تا لینک امن تنظیم رمز عبور جدید برای شما ارسال شود.
                </p>

                <div>
                  <label
                    htmlFor="gate-reset-email"
                    className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5"
                  >
                    آدرس ایمیل
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="gate-reset-email"
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full pr-10 pl-3.5 py-3 rounded-2xl text-sm bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-700 text-stone-900 dark:text-ivory-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40 focus:border-emerald-700"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-2xl bg-emerald-800 hover:bg-emerald-900 active:scale-[0.99] text-white text-sm font-extrabold shadow-md shadow-emerald-950/20 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4 text-gold-300" />
                  )}
                  <span>ارسال لینک بازیابی رمز عبور</span>
                </button>
              </form>
            )}
          </div>

          {/* Security Footer */}
          <div className="px-5 py-3 bg-ivory-100/80 dark:bg-stone-950/70 border-t border-ivory-200 dark:border-stone-800 flex items-center justify-between text-[11px] text-stone-500 dark:text-stone-400">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>حریم خصوصی کامل؛ بدون ورود هیچ داده‌ای بارگذاری نمی‌شود</span>
            </span>
            <span className="font-bold text-gold-700 dark:text-gold-400 shrink-0 mr-2">
              v{toPersianDigits(APP_VERSION)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
