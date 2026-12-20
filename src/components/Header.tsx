import React from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  Cloud,
  FolderKanban,
  GitFork,
  History,
  Loader2,
  Lock,
  Moon,
  Share2,
  ShieldCheck,
  Sun,
  UserPlus,
  Users,
  WifiOff,
} from 'lucide-react';
import { AppTab, ProjectAccessRole } from '../types/family';
import { ROLE_META } from '../utils/permissions';
import { CloudSyncStatus } from '../utils/cloudSync';
import { toPersianDigits } from '../utils/persian';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  projectName: string;
  memberCount: number;
  darkMode: boolean;
  onToggleDark: () => void;
  userEmail: string | null;
  syncStatus: CloudSyncStatus;
  onOpenAuth: () => void;
  onOpenCollaborators: () => void;
  onOpenActivityLog: () => void;
  onQuickLock: () => void;
  isLocking?: boolean;
  accessRole?: ProjectAccessRole;
  pendingInviteCount?: number;
  isOnline?: boolean;
  isOfflineMode?: boolean;
  pendingSyncCount?: number;
  issueCount?: number;
  todayReminderCount?: number;
  upcomingReminderCount?: number;
  onOpenReminders?: () => void;
  onOpenShareLink?: () => void;
  isReadOnlyShared?: boolean;
}

const TABS: { id: AppTab; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'tree', label: 'نمودار شجره‌نامه', shortLabel: 'شجره‌نامه', icon: GitFork },
  { id: 'directory', label: 'فهرست اعضا', shortLabel: 'اعضا', icon: Users },
  { id: 'insights', label: 'آمار و سلامت', shortLabel: 'آمار', icon: BarChart3 },
  { id: 'memories', label: 'خاطرات و خط زمانی', shortLabel: 'خاطرات', icon: Clock },
  { id: 'book', label: 'کتاب و گزارش‌ها', shortLabel: 'کتاب و گزارش', icon: BookOpen },
  { id: 'projects', label: 'پروژه‌ها و پشتیبان', shortLabel: 'پروژه‌ها', icon: FolderKanban },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  projectName,
  darkMode,
  onToggleDark,
  userEmail,
  syncStatus,
  onOpenAuth,
  onOpenCollaborators,
  onOpenActivityLog,
  onQuickLock,
  isLocking = false,
  accessRole = 'owner',
  pendingInviteCount = 0,
  isOnline = true,
  isOfflineMode = false,
  pendingSyncCount = 0,
  issueCount = 0,
  todayReminderCount = 0,
  upcomingReminderCount = 0,
  onOpenReminders,
  onOpenShareLink,
  isReadOnlyShared = false,
}) => {
  const visibleTabs = isReadOnlyShared ? TABS.filter((t) => t.id !== 'projects') : TABS;
  return (
    <>
      <header className="no-print sticky top-0 z-30 pt-[env(safe-area-inset-top)] border-b border-ivory-300/80 dark:border-stone-800 bg-ivory-50/95 dark:bg-stone-950/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden shadow-sm border border-gold-500/40 shrink-0 bg-emerald-950">
              <img src="./icon.svg" alt="شجره‌نگار" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-emerald-950 dark:text-ivory-100">
                  شجره‌نگار
                </h1>
                <span className="hidden sm:inline-block text-[11px] font-medium px-2 py-0.5 rounded-full bg-gold-500/15 text-gold-700 dark:text-gold-400 border border-gold-500/30">
                  نسخه ۹.۶
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-stone-500 dark:text-stone-400 truncate max-w-[125px] sm:max-w-[220px]">
                {projectName}
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 bg-ivory-100/90 dark:bg-stone-900 p-1 rounded-2xl border border-ivory-300/70 dark:border-stone-800">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs lg:text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.id === 'insights' && issueCount > 0 && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${isActive ? 'bg-white/20 text-white' : 'bg-amber-500 text-white'}`}>
                      {toPersianDigits(issueCount)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {(todayReminderCount > 0 || upcomingReminderCount > 0) && onOpenReminders && (
              <button
                type="button"
                onClick={onOpenReminders}
                title={
                  todayReminderCount > 0
                    ? `${toPersianDigits(todayReminderCount)} مناسبت شمسی امروز`
                    : `${toPersianDigits(upcomingReminderCount)} مناسبت شمسی در ۷ روز آینده`
                }
                className={`h-9 sm:h-10 px-2.5 rounded-xl flex items-center gap-1 text-[11px] font-extrabold border transition-colors ${
                  todayReminderCount > 0
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-400/80 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100'
                    : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                }`}
              >
                <span>🎂</span>
                <span className="hidden sm:inline">
                  {todayReminderCount > 0
                    ? `امروز (${toPersianDigits(todayReminderCount)})`
                    : `${toPersianDigits(upcomingReminderCount)} رویداد`}
                </span>
                <span className="sm:hidden">
                  {toPersianDigits(todayReminderCount > 0 ? todayReminderCount : upcomingReminderCount)}
                </span>
              </button>
            )}
            {(!isOnline || isOfflineMode) && (
              <div
                title={
                  pendingSyncCount > 0
                    ? `حالت آفلاین — ${toPersianDigits(pendingSyncCount)} تغییر در انتظار همگام‌سازی`
                    : 'حالت آفلاین — تغییرات روی دستگاه ذخیره می‌شوند'
                }
                className="h-9 sm:h-10 px-2.5 rounded-xl flex items-center gap-1.5 text-[11px] font-extrabold border border-amber-400/70 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200"
              >
                <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>آفلاین</span>
                {pendingSyncCount > 0 && (
                  <span className="hidden sm:inline text-[10px] font-bold text-amber-800 dark:text-amber-300">
                    • {toPersianDigits(pendingSyncCount)} تغییر در انتظار همگام‌سازی
                  </span>
                )}
              </div>
            )}
            {!isReadOnlyShared && onOpenShareLink && (
              <button
                type="button"
                onClick={onOpenShareLink}
                title="ساخت لینک اشتراک‌گذاری فقط‌خواندنی با حفظ حریم خصوصی"
                className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold border border-gold-500/45 bg-gold-500/15 text-emerald-950 dark:text-gold-300 hover:bg-gold-500/25 transition-colors"
              >
                <Share2 className="w-4 h-4 text-gold-700 dark:text-gold-400" />
                <span className="hidden lg:inline">لینک اشتراک‌گذاری</span>
              </button>
            )}
            {!isReadOnlyShared && (
            <>
            <button
              onClick={onOpenActivityLog}
              title="تاریخچه تغییرات و گزارش راوی‌ها"
              className="h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-bold border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-ivory-100 dark:hover:bg-stone-800 transition-colors"
            >
              <History className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span className="hidden xl:inline">تاریخچه</span>
            </button>
            <button
              onClick={onOpenCollaborators}
              title={accessRole === 'owner' ? 'دعوت راوی‌ها و مدیریت دسترسی' : `نقش شما: ${ROLE_META[accessRole].label}`}
              className="relative h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 hover:bg-ivory-100 dark:hover:bg-stone-800 transition-colors"
            >
              <UserPlus className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span className="hidden lg:inline">
                {accessRole === 'owner' ? 'دعوت راوی' : ROLE_META[accessRole].shortLabel}
              </span>
              {pendingInviteCount > 0 && (
                <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-extrabold flex items-center justify-center">
                  {pendingInviteCount}
                </span>
              )}
            </button>

            <button
              onClick={onOpenAuth}
              title={userEmail ? `حساب ابری: ${userEmail}` : 'ورود با ایمیل و همگام‌سازی ابری'}
              className={`h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold border transition-colors ${
                userEmail
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                  : 'bg-white dark:bg-stone-900 border-ivory-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-ivory-100 dark:hover:bg-stone-800'
              }`}
            >
              {userEmail ? (
                <>
                  {syncStatus === 'syncing' ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-600 dark:text-amber-400" />
                  ) : (
                    <Cloud className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  )}
                  <span className="hidden sm:inline max-w-[110px] truncate" dir="ltr">
                    {userEmail.split('@')[0]}
                  </span>
                  <span className="sm:hidden">حساب ابری</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>ورود / ابری</span>
                </>
              )}
            </button>

            <button
              onClick={onQuickLock}
              disabled={isLocking}
              title="قفل فوری و خروج امن (پاک‌سازی کش دستگاه)"
              className="h-9 sm:h-10 px-2 sm:px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-bold border border-rose-200 dark:border-rose-900/60 bg-rose-50/80 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors disabled:opacity-60"
            >
              {isLocking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span className="hidden xl:inline">قفل فوری</span>
            </button>
            </>
            )}

            <button
              onClick={onToggleDark}
              title={darkMode ? 'حالت روشن' : 'حالت تاریک'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-gold-400 hover:bg-ivory-100 dark:hover:bg-stone-800 transition-colors"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Android/Mobile thumb-friendly 6-item bottom bar */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-ivory-50/95 dark:bg-stone-950/95 backdrop-blur-md border-t border-ivory-300 dark:border-stone-800 px-1 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <div className={isReadOnlyShared ? "grid grid-cols-5 gap-0.5" : "grid grid-cols-6 gap-0.5"}>
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`relative min-h-[52px] flex flex-col items-center justify-center gap-1 py-1.5 rounded-2xl text-[10px] font-bold transition-all active:scale-95 ${
                  isActive
                    ? 'text-emerald-900 dark:text-emerald-300 bg-emerald-800/12 dark:bg-emerald-400/15'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'stroke-[2.4]' : ''}`} />
                <span className="truncate max-w-full">{tab.shortLabel}</span>
                {tab.id === 'insights' && issueCount > 0 && (
                  <span className="absolute top-1 left-1.5 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
