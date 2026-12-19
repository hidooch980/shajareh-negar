import React from 'react';
import {
  BookOpen,
  FolderKanban,
  GitFork,
  Moon,
  Sun,
  Users,
} from 'lucide-react';
import { AppTab } from '../types/family';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  projectName: string;
  memberCount: number;
  darkMode: boolean;
  onToggleDark: () => void;
}

const TABS: { id: AppTab; label: string; shortLabel: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'tree', label: 'نمودار شجره‌نامه', shortLabel: 'نمودار', icon: GitFork },
  { id: 'directory', label: 'فهرست اعضا', shortLabel: 'اعضا', icon: Users },
  { id: 'book', label: 'استودیو کتاب و PDF', shortLabel: 'کتاب PDF', icon: BookOpen },
  { id: 'projects', label: 'پروژه‌ها و پشتیبان', shortLabel: 'پروژه‌ها', icon: FolderKanban },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onTabChange,
  projectName,
  darkMode,
  onToggleDark,
}) => {
  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-ivory-300/80 dark:border-stone-800 bg-ivory-50/90 dark:bg-stone-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-800 to-emerald-950 text-gold-400 flex items-center justify-center shadow-sm border border-gold-500/40 shrink-0">
              <GitFork className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-emerald-950 dark:text-ivory-100">
                  شجره‌نگار
                </h1>
                <span className="hidden sm:inline-block text-[11px] font-medium px-2 py-0.5 rounded-full bg-gold-500/15 text-gold-700 dark:text-gold-400 border border-gold-500/30">
                  نسخه کتاب‌ساز
                </span>
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate max-w-[180px] sm:max-w-[260px]">
                {projectName}
              </p>
            </div>
          </div>

          {/* Desktop navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-ivory-100/90 dark:bg-stone-900 p-1 rounded-2xl border border-ivory-300/70 dark:border-stone-800">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'bg-emerald-800 text-white shadow-sm'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Theme toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleDark}
              title={darkMode ? 'حالت روشن' : 'حالت تاریک'}
              className="w-10 h-10 rounded-xl flex items-center justify-center border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-700 dark:text-gold-400 hover:bg-ivory-100 dark:hover:bg-stone-800 transition-colors"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-ivory-50/95 dark:bg-stone-950/95 backdrop-blur-md border-t border-ivory-300 dark:border-stone-800 px-2 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-4 gap-1 py-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'text-emerald-800 dark:text-emerald-400 bg-emerald-800/10 dark:bg-emerald-400/10'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
