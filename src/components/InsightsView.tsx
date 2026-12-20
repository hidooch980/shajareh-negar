import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Crown,
  Edit3,
  GitFork,
  Heart,
  Home,
  Info,
  Layers,
  Map as MapIcon,
  MapPin,
  ShieldAlert,
  Sparkles,
  Calendar,
  Tag,
  Users,
} from 'lucide-react';
import { Person } from '../types/family';
import {
  ConsistencyIssue,
  IssueSeverity,
  analyzeTreeConsistency,
} from '../utils/consistencyChecker';
import { computeFamilyStats } from '../utils/familyStats';
import { generationLabel, getInitials, persianCompare, toPersianDigits } from '../utils/persian';
import {
  buildSolarReminders,
  formatJalaliDatePersian,
  SolarReminderEvent,
} from '../utils/solarReminders';
import { normalizePersianText } from '../utils/smartSearch';
import { MigrationMapView } from './MigrationMapView';

export type InsightsSubTab = 'stats' | 'health' | 'reminders' | 'clans' | 'map';

interface InsightsViewProps {
  people: Person[];
  onEditPerson: (person: Person) => void;
  onJumpToTree: (personId: string) => void;
  onFilterClanInTree?: (clanKey: string) => void;
  canEditPerson?: (personId: string) => boolean;
  initialSubTab?: InsightsSubTab;
}
type IssueFilter = 'all' | 'error' | 'warning' | 'duplicate' | 'orphan';

function formatPercent(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

function healthColorClasses(score: number): {
  bg: string;
  border: string;
  text: string;
  bar: string;
  label: string;
} {
  if (score >= 85) {
    return {
      bg: 'bg-emerald-50/90 dark:bg-emerald-950/50',
      border: 'border-emerald-300/80 dark:border-emerald-800',
      text: 'text-emerald-800 dark:text-emerald-300',
      bar: 'bg-emerald-600 dark:bg-emerald-500',
      label: 'عالی و منظم',
    };
  }
  if (score >= 60) {
    return {
      bg: 'bg-amber-50/90 dark:bg-amber-950/50',
      border: 'border-amber-300/80 dark:border-amber-800',
      text: 'text-amber-800 dark:text-amber-300',
      bar: 'bg-amber-500 dark:bg-amber-400',
      label: 'نیازمند بازبینی جزئی',
    };
  }
  return {
    bg: 'bg-rose-50/90 dark:bg-rose-950/50',
    border: 'border-rose-300/80 dark:border-rose-800',
    text: 'text-rose-800 dark:text-rose-300',
    bar: 'bg-rose-600 dark:bg-rose-500',
    label: 'نیازمند اصلاح',
  };
}

function severityMeta(severity: IssueSeverity): {
  badge: string;
  border: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
} {
  switch (severity) {
    case 'error':
      return {
        badge: 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800',
        border: 'border-rose-200/90 dark:border-rose-900/60',
        label: 'خطا',
        Icon: AlertCircle,
      };
    case 'warning':
      return {
        badge: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
        border: 'border-amber-200/90 dark:border-amber-900/60',
        label: 'هشدار',
        Icon: AlertTriangle,
      };
    case 'info':
      return {
        badge: 'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800',
        border: 'border-sky-200/90 dark:border-sky-900/60',
        label: 'اطلاع',
        Icon: Info,
      };
  }
}

export const InsightsView: React.FC<InsightsViewProps> = ({
  people,
  onEditPerson,
  onJumpToTree,
  onFilterClanInTree,
  canEditPerson,
  initialSubTab,
}) => {
  const [subTab, setSubTab] = useState<InsightsSubTab>(initialSubTab ?? 'stats');
  const [issueFilter, setIssueFilter] = useState<IssueFilter>('all');
  const [selectedReminderMonth, setSelectedReminderMonth] = useState<number | 'all'>('all');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const stats = useMemo(() => computeFamilyStats(people), [people]);
  const report = useMemo(() => analyzeTreeConsistency(people), [people]);
  const reminders = useMemo(() => buildSolarReminders(people), [people]);

  const clanGroups = useMemo(() => {
    interface SubGroup {
      name: string;
      count: number;
    }
    interface ClanGroup {
      clan: string;
      total: number;
      living: number;
      deceased: number;
      subBranches: SubGroup[];
    }
    const map = new Map<string, { clan: string; people: Person[] }>();
    for (const p of people) {
      const c = p.clan?.trim();
      if (!c) continue;
      const key = normalizePersianText(c);
      if (!map.has(key)) map.set(key, { clan: c, people: [] });
      map.get(key)!.people.push(p);
    }
    const list: ClanGroup[] = [];
    for (const entry of map.values()) {
      const subMap = new Map<string, { name: string; count: number }>();
      let living = 0;
      let deceased = 0;
      for (const p of entry.people) {
        if (p.isAlive) living += 1;
        else deceased += 1;
        const sb = p.subBranch?.trim();
        if (sb) {
          const sk = normalizePersianText(sb);
          const existing = subMap.get(sk);
          if (existing) existing.count += 1;
          else subMap.set(sk, { name: sb, count: 1 });
        }
      }
      const subBranches = [...subMap.values()].sort((a, b) =>
        b.count !== a.count ? b.count - a.count : persianCompare(a.name, b.name)
      );
      list.push({
        clan: entry.clan,
        total: entry.people.length,
        living,
        deceased,
        subBranches,
      });
    }
    return list.sort((a, b) =>
      b.total !== a.total ? b.total - a.total : persianCompare(a.clan, b.clan)
    );
  }, [people]);

  const totalTaggedWithClan = useMemo(
    () => people.filter((p) => Boolean(p.clan?.trim())).length,
    [people]
  );
  const totalUniqueSubBranches = useMemo(
    () => clanGroups.reduce((acc, g) => acc + g.subBranches.length, 0),
    [clanGroups]
  );

  const peopleMap = useMemo(() => {
    const m = new Map<string, Person>();
    for (const p of people) m.set(p.id, p);
    return m;
  }, [people]);

  const filteredIssues = useMemo((): ConsistencyIssue[] => {
    switch (issueFilter) {
      case 'all':
        return report.issues;
      case 'error':
        return report.issues.filter((i) => i.severity === 'error');
      case 'warning':
        return report.issues.filter((i) => i.severity === 'warning');
      case 'duplicate':
        return report.issues.filter((i) => i.category === 'duplicate');
      case 'orphan':
        return report.issues.filter((i) => i.category === 'orphan');
    }
  }, [report.issues, issueFilter]);

  const maxGenCount = useMemo(
    () => Math.max(1, ...stats.generationBreakdown.map((g) => g.count)),
    [stats.generationBreakdown]
  );

  const malePct = formatPercent(stats.maleCount, stats.total);
  const femalePct = stats.total > 0 ? 100 - malePct : 0;
  const livingPct = formatPercent(stats.livingCount, stats.total);
  const deceasedPct = stats.total > 0 ? 100 - livingPct : 0;

  const healthStyle = healthColorClasses(report.healthScore);

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:pb-10 space-y-5">
      {/* Top header & 2-sub-tab switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-emerald-950 dark:text-ivory-100 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            آمار و سلامت شجره‌نامه
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            نمای تحلیلی خاندان و بررسی هوشمند خطاها، تاریخ‌ها و اعضای تکراری
          </p>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex flex-wrap gap-1 bg-ivory-100 dark:bg-stone-900 p-1 rounded-2xl border border-ivory-300 dark:border-stone-800">
          <button
            type="button"
            onClick={() => setSubTab('stats')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              subTab === 'stats'
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'text-stone-600 dark:text-stone-300 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>آمار خاندان</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('health')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              subTab === 'health'
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'text-stone-600 dark:text-stone-300 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>سلامت شجره</span>
            {report.counts.total > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  subTab === 'health'
                    ? 'bg-white/20 text-white'
                    : report.counts.errors > 0
                      ? 'bg-rose-500 text-white'
                      : 'bg-amber-500 text-white'
                }`}
              >
                {toPersianDigits(report.counts.total)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('reminders')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              subTab === 'reminders'
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'text-stone-600 dark:text-stone-300 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>تقویم یادآور شمسی</span>
            {reminders.upcoming7.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  subTab === 'reminders'
                    ? 'bg-white/20 text-white'
                    : reminders.today.length > 0
                      ? 'bg-rose-500 text-white'
                      : 'bg-emerald-600 text-white'
                }`}
              >
                {toPersianDigits(reminders.upcoming7.length)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('clans')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              subTab === 'clans'
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'text-stone-600 dark:text-stone-300 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>طایفه‌ها و تیره‌ها</span>
            {clanGroups.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  subTab === 'clans'
                    ? 'bg-white/20 text-white'
                    : 'bg-teal-600 text-white'
                }`}
              >
                {toPersianDigits(clanGroups.length)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubTab('map')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
              subTab === 'map'
                ? 'bg-emerald-800 text-white shadow-sm'
                : 'text-stone-600 dark:text-stone-300 hover:bg-ivory-200/70 dark:hover:bg-stone-800'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>نقشه مهاجرت</span>
          </button>
        </div>
      </div>

      {people.length === 0 ? (
        <div className="rounded-3xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center space-y-2">
          <Sparkles className="w-9 h-9 text-gold-500 mx-auto" />
          <h3 className="text-base font-extrabold text-emerald-950 dark:text-ivory-100">
            هنوز عضوی در این شجره‌نامه ثبت نشده است
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            پس از افزودن اعضای خانواده در بخش شجره‌نامه یا فهرست اعضا، آمار خاندان و بررسی سلامت به‌طور خودکار اینجا نمایش داده می‌شود.
          </p>
        </div>
      ) : subTab === 'map' ? (
        /* ================= TAB 5: GEOGRAPHIC MIGRATION MAP ================= */
        <MigrationMapView
          people={people}
          onJumpToTree={onJumpToTree}
          onEditPerson={onEditPerson}
          canEditPerson={canEditPerson}
        />
      ) : subTab === 'stats' ? (
        /* ================= TAB 1: FAMILY STATS ================= */
        <div className="space-y-4">
          {/* 4 compact KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
                <span>کل اعضا</span>
                <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-950 dark:text-ivory-100">
                {toPersianDigits(stats.total)}
              </div>
              <div className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                {toPersianDigits(stats.couplesCount)} زوج ثبت‌شده
              </div>
            </div>

            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
                <span>زنده / مرحوم</span>
                <Heart className="w-4 h-4 text-rose-500" />
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-950 dark:text-ivory-100">
                {toPersianDigits(stats.livingCount)}
                <span className="text-sm font-bold text-stone-400 mx-1">/</span>
                <span className="text-lg font-extrabold text-stone-600 dark:text-stone-300">
                  {toPersianDigits(stats.deceasedCount)}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                {toPersianDigits(livingPct)}٪ در قید حیات
              </div>
            </div>

            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
                <span>تعداد نسل‌ها</span>
                <Layers className="w-4 h-4 text-gold-600 dark:text-gold-400" />
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-950 dark:text-ivory-100">
                {toPersianDigits(stats.generationCount)}
              </div>
              <div className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                عمق شجره‌نامه
              </div>
            </div>

            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm">
              <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
                <span>میانگین فرزندان</span>
                <Award className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              </div>
              <div className="mt-2 text-2xl font-black text-emerald-950 dark:text-ivory-100">
                {toPersianDigits(stats.averageChildrenPerParent)}
              </div>
              <div className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400">
                به ازای هر والد دارای فرزند
              </div>
            </div>
          </div>

          {/* Highlights cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-gold-400/40 bg-gradient-to-br from-ivory-50 to-gold-500/10 dark:from-stone-900 dark:to-gold-950/20 p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-gold-700 dark:text-gold-400">
                <Crown className="w-4 h-4" />
                <span>مسن‌ترین عضو در قید حیات</span>
              </div>
              {stats.oldestLiving ? (
                <>
                  <div>
                    <div className="text-base font-black text-emerald-950 dark:text-ivory-100">
                      {stats.oldestLiving.person.fullName}
                    </div>
                    <div className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                      متولد {toPersianDigits(stats.oldestLiving.birthYear)} • حدود{' '}
                      {toPersianDigits(stats.oldestLiving.approxAge)} ساله
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onJumpToTree(stats.oldestLiving!.person.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-800 text-white text-[11px] font-bold hover:bg-emerald-700 transition-colors"
                    >
                      <GitFork className="w-3.5 h-3.5" />
                      نمایش در درخت
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  سال تولدی برای اعضای زنده ثبت نشده است.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-emerald-300/60 dark:border-emerald-900/60 bg-gradient-to-br from-ivory-50 to-emerald-500/10 dark:from-stone-900 dark:to-emerald-950/20 p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-800 dark:text-emerald-400">
                <Users className="w-4 h-4" />
                <span>پرجمعیت‌ترین خانواده</span>
              </div>
              {stats.largestFamily ? (
                <>
                  <div>
                    <div className="text-base font-black text-emerald-950 dark:text-ivory-100">
                      {stats.largestFamily.parent.fullName}
                    </div>
                    <div className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                      دارای {toPersianDigits(stats.largestFamily.childCount)} فرزند ثبت‌شده
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onJumpToTree(stats.largestFamily!.parent.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-800 text-white text-[11px] font-bold hover:bg-emerald-700 transition-colors"
                    >
                      <GitFork className="w-3.5 h-3.5" />
                      نمایش در درخت
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  هنوز رابطه والد و فرزندی ثبت نشده است.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-stone-600 dark:text-stone-300">
                <Heart className="w-4 h-4 text-rose-500" />
                <span>میانگین طول عمر</span>
              </div>
              {stats.averageLifespan ? (
                <div>
                  <div className="text-2xl font-black text-emerald-950 dark:text-ivory-100">
                    {toPersianDigits(stats.averageLifespan.years)}{' '}
                    <span className="text-sm font-bold text-stone-500">سال</span>
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    بر اساس {toPersianDigits(stats.averageLifespan.sampleSize)} عضو با تاریخ تولد و فوت
                  </div>
                </div>
              ) : (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  برای محاسبه، سال تولد و فوت حداقل یک عضو مرحوم نیاز است.
                </p>
              )}
            </div>
          </div>

          {/* Gender & Living/Deceased ratio bars */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                ترکیب جنسیتی
              </h3>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-ivory-200 dark:bg-stone-800">
                <div
                  className="bg-emerald-700 dark:bg-emerald-500 transition-all"
                  style={{ width: `${malePct}%` }}
                />
                <div
                  className="bg-rose-400 dark:bg-rose-500 transition-all"
                  style={{ width: `${femalePct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-emerald-900 dark:text-emerald-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-700 dark:bg-emerald-500" />
                  مرد: {toPersianDigits(stats.maleCount)} ({toPersianDigits(malePct)}٪)
                </span>
                <span className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400 dark:bg-rose-500" />
                  زن: {toPersianDigits(stats.femaleCount)} ({toPersianDigits(femalePct)}٪)
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                وضعیت حیات اعضا
              </h3>
              <div className="h-3 w-full rounded-full overflow-hidden flex bg-ivory-200 dark:bg-stone-800">
                <div
                  className="bg-teal-600 dark:bg-teal-500 transition-all"
                  style={{ width: `${livingPct}%` }}
                />
                <div
                  className="bg-stone-400 dark:bg-stone-600 transition-all"
                  style={{ width: `${deceasedPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="flex items-center gap-1.5 text-teal-800 dark:text-teal-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-teal-600 dark:bg-teal-500" />
                  در قید حیات: {toPersianDigits(stats.livingCount)} ({toPersianDigits(livingPct)}٪)
                </span>
                <span className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-stone-400 dark:bg-stone-600" />
                  درگذشته: {toPersianDigits(stats.deceasedCount)} ({toPersianDigits(deceasedPct)}٪)
                </span>
              </div>
            </div>
          </div>

          {/* Generation breakdown */}
          {stats.generationBreakdown.length > 0 && (
            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100 flex items-center gap-2">
                <Layers className="w-4 h-4 text-gold-600 dark:text-gold-400" />
                توزیع اعضا در نسل‌ها
              </h3>
              <div className="space-y-2.5">
                {stats.generationBreakdown.map((bucket) => {
                  const pct = Math.max(6, Math.round((bucket.count / maxGenCount) * 100));
                  return (
                    <div key={bucket.generation} className="flex items-center gap-3">
                      <span className="w-20 shrink-0 text-xs font-bold text-stone-600 dark:text-stone-300">
                        {generationLabel(bucket.generation - 1)}
                      </span>
                      <div className="flex-1 h-5 rounded-xl bg-ivory-100 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-xl bg-gradient-to-l from-emerald-700 to-emerald-500 dark:from-emerald-500 dark:to-emerald-700 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-12 text-left text-xs font-extrabold text-emerald-950 dark:text-ivory-100 shrink-0">
                        {toPersianDigits(bucket.count)} نفر
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Top names */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                رایج‌ترین نام‌های مردانه
              </h3>
              {stats.topMaleNames.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">موردی ثبت نشده است.</p>
              ) : (
                <div className="space-y-1.5">
                  {stats.topMaleNames.map((item, idx) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-ivory-50 dark:bg-stone-800/60 text-xs font-bold"
                    >
                      <span className="flex items-center gap-2 text-emerald-950 dark:text-ivory-100">
                        <span className="w-5 h-5 rounded-full bg-emerald-800/10 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-300 flex items-center justify-center text-[10px] font-black">
                          {toPersianDigits(idx + 1)}
                        </span>
                        {item.name}
                      </span>
                      <span className="text-stone-500 dark:text-stone-400">
                        {toPersianDigits(item.count)} نفر
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                رایج‌ترین نام‌های زنانه
              </h3>
              {stats.topFemaleNames.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">موردی ثبت نشده است.</p>
              ) : (
                <div className="space-y-1.5">
                  {stats.topFemaleNames.map((item, idx) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-ivory-50 dark:bg-stone-800/60 text-xs font-bold"
                    >
                      <span className="flex items-center gap-2 text-emerald-950 dark:text-ivory-100">
                        <span className="w-5 h-5 rounded-full bg-rose-500/10 dark:bg-rose-400/15 text-rose-700 dark:text-rose-300 flex items-center justify-center text-[10px] font-black">
                          {toPersianDigits(idx + 1)}
                        </span>
                        {item.name}
                      </span>
                      <span className="text-stone-500 dark:text-stone-400">
                        {toPersianDigits(item.count)} نفر
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Top cities: birthplaces & residences */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                پرتکرارترین محل‌های تولد
              </h3>
              {stats.topBirthPlaces.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  هنوز محل تولدی ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {stats.topBirthPlaces.map((item) => (
                    <div
                      key={item.city}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-ivory-50 dark:bg-stone-800/60 text-xs font-bold"
                    >
                      <span className="text-emerald-950 dark:text-ivory-100">{item.city}</span>
                      <span className="text-stone-500 dark:text-stone-400">
                        {toPersianDigits(item.count)} نفر
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100 flex items-center gap-1.5">
                <Home className="w-4 h-4 text-gold-600 dark:text-gold-400" />
                پرتکرارترین محل‌های سکونت
              </h3>
              {stats.topResidences.length === 0 ? (
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  هنوز محل سکونتی ثبت نشده است.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {stats.topResidences.map((item) => (
                    <div
                      key={item.city}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-ivory-50 dark:bg-stone-800/60 text-xs font-bold"
                    >
                      <span className="text-emerald-950 dark:text-ivory-100">{item.city}</span>
                      <span className="text-stone-500 dark:text-stone-400">
                        {toPersianDigits(item.count)} نفر
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : subTab === 'health' ? (
        /* ================= TAB 2: CONSISTENCY CHECKER ================= */
        <div className="space-y-4">
          {/* Health Score card */}
          <div className={`rounded-3xl border ${healthStyle.border} ${healthStyle.bg} p-4 sm:p-5 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className={`text-xs font-extrabold ${healthStyle.text}`}>
                  امتیاز سلامت شجره‌نامه • {healthStyle.label}
                </div>
                <div className={`text-2xl sm:text-3xl font-black mt-1 ${healthStyle.text}`}>
                  {toPersianDigits(report.healthScore)}٪
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
                  {toPersianDigits(report.counts.errors)} خطا
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-amber-200 dark:border-amber-900 text-amber-700 dark:text-amber-300">
                  {toPersianDigits(report.counts.warnings)} هشدار
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-sky-200 dark:border-sky-900 text-sky-700 dark:text-sky-300">
                  {toPersianDigits(report.counts.byCategory.orphan)} بدون اتصال
                </span>
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-white/70 dark:bg-stone-900/70 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${healthStyle.bar}`}
                style={{ width: `${report.healthScore}%` }}
              />
            </div>
          </div>

          {report.issues.length === 0 ? (
            <div className="rounded-3xl border border-emerald-300/80 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/40 p-7 text-center space-y-2">
              <CheckCircle2 className="w-11 h-11 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h3 className="text-base sm:text-lg font-black text-emerald-900 dark:text-emerald-200">
                شجره‌نامه بدون خطا و کاملاً منظم است!
              </h3>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                هیچ تاریخ ناممکن، عضو تکراری، خطای ساختاری یا عضو بدون اتصالی یافت نشد.
              </p>
            </div>
          ) : (
            <>
              {/* Filter pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'همه', count: report.counts.total },
                    { id: 'error', label: 'خطاها', count: report.counts.errors },
                    { id: 'warning', label: 'هشدارها', count: report.counts.warnings },
                    { id: 'duplicate', label: 'تکراری‌ها', count: report.counts.byCategory.duplicate },
                    { id: 'orphan', label: 'بدون اتصال', count: report.counts.byCategory.orphan },
                  ] as const
                ).map((pill) => {
                  const active = issueFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setIssueFilter(pill.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 ${
                        active
                          ? 'bg-emerald-800 text-white border-emerald-800 shadow-sm'
                          : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-800 hover:bg-ivory-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <span>{pill.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-ivory-200 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                        }`}
                      >
                        {toPersianDigits(pill.count)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {filteredIssues.length === 0 ? (
                <div className="rounded-2xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 text-center text-xs font-bold text-stone-500 dark:text-stone-400">
                  در این دسته موردی وجود ندارد.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredIssues.map((issue) => {
                    const meta = severityMeta(issue.severity);
                    const SeverityIcon = meta.Icon;
                    const involved = issue.personIds
                      .map((id) => peopleMap.get(id))
                      .filter((p): p is Person => Boolean(p));

                    return (
                      <div
                        key={issue.id}
                        className={`rounded-2xl border ${meta.border} bg-white dark:bg-stone-900 p-4 space-y-3 shadow-sm`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <SeverityIcon className="w-5 h-5 shrink-0 mt-0.5 text-stone-700 dark:text-stone-200" />
                            <div className="min-w-0">
                              <h4 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                                {issue.title}
                              </h4>
                              <p className="text-xs text-stone-600 dark:text-stone-300 mt-1 leading-relaxed">
                                {issue.description}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                        </div>

                        {involved.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-ivory-200 dark:border-stone-800">
                            {involved.map((person) => {
                              const editable = canEditPerson ? canEditPerson(person.id) : true;
                              return (
                                <div
                                  key={person.id}
                                  className="inline-flex flex-wrap items-center gap-1.5 bg-ivory-50 dark:bg-stone-800/70 border border-ivory-300/80 dark:border-stone-700 rounded-xl px-2.5 py-1.5"
                                >
                                  <span className="text-xs font-extrabold text-emerald-950 dark:text-ivory-100">
                                    {person.fullName}
                                  </span>
                                  {editable && (
                                    <button
                                      type="button"
                                      onClick={() => onEditPerson(person)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-800 text-white text-[11px] font-bold hover:bg-emerald-700 transition-colors"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                      ویرایش
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onJumpToTree(person.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-600 text-stone-700 dark:text-stone-200 text-[11px] font-bold hover:bg-ivory-100 dark:hover:bg-stone-800 transition-colors"
                                  >
                                    <GitFork className="w-3 h-3" />
                                    نمایش در درخت
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      ) : subTab === 'reminders' ? (
        <div className="space-y-5">
          {/* Today Jalali Hero Banner */}
          <div className="rounded-3xl p-4 sm:p-5 bg-gradient-to-l from-emerald-900 via-emerald-800 to-teal-800 text-white shadow-md">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold mb-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  امروز: {formatJalaliDatePersian(reminders.todayJalali)}
                </div>
                <h3 className="text-base sm:text-lg font-extrabold">
                  تقویم یادآور تولد و سالگرد وفات شمسی
                </h3>
                <p className="text-xs text-emerald-100/90 mt-0.5">
                  یادآوری خودکار زادروز اعضای در قید حیات و سالگرد درگذشتگان بر پایه تقویم هجری شمسی
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 shrink-0">
                <div className="rounded-2xl bg-white/10 px-3 py-2 text-center">
                  <div className="text-lg font-black">{toPersianDigits(reminders.today.length)}</div>
                  <div className="text-[10px] text-emerald-100">امروز</div>
                </div>
                <div className="rounded-2xl bg-white/10 px-3 py-2 text-center">
                  <div className="text-lg font-black">{toPersianDigits(reminders.upcoming30.length)}</div>
                  <div className="text-[10px] text-emerald-100">۳۰ روز آینده</div>
                </div>
                <div className="rounded-2xl bg-white/10 px-3 py-2 text-center">
                  <div className="text-lg font-black">{toPersianDigits(reminders.allEvents.length)}</div>
                  <div className="text-[10px] text-emerald-100">کل رویدادها</div>
                </div>
              </div>
            </div>
          </div>

          {reminders.allEvents.length === 0 ? (
            <div className="rounded-3xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center space-y-2">
              <div className="text-3xl">📅</div>
              <h4 className="text-sm font-extrabold text-stone-800 dark:text-ivory-100">
                هنوز تاریخ کامل (ماه و روز) برای اعضا ثبت نشده است
              </h4>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
                برای فعال شدن یادآور تولد و سالگرد وفات، در پروفایل اعضا تاریخ را به شکل کامل شمسی (مثلاً ۱۳۶۵/۰۴/۱۲) یا میلادی (مثلاً 1986-07-03) وارد کنید.
              </p>
            </div>
          ) : (
            (() => {
              const renderReminderCard = (ev: SolarReminderEvent) => {
                const isBirthday = ev.eventType === 'birthday';
                const countdownLabel =
                  ev.daysUntil === 0
                    ? 'امروز!'
                    : ev.daysUntil === 1
                      ? 'فردا'
                      : `${toPersianDigits(ev.daysUntil)} روز دیگر`;
                const countDetail =
                  ev.yearsCount !== undefined && ev.yearsCount > 0
                    ? isBirthday
                      ? `${toPersianDigits(ev.yearsCount)} ساله می‌شود`
                      : `${toPersianDigits(ev.yearsCount)}مین سالگرد`
                    : null;
                const editable = canEditPerson ? canEditPerson(ev.person.id) : true;

                return (
                  <div
                    key={ev.id}
                    className={`rounded-2xl border p-3.5 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      ev.daysUntil === 0
                        ? 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700 shadow-sm'
                        : 'bg-white dark:bg-stone-900 border-ivory-300 dark:border-stone-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {ev.person.photo ? (
                        <img
                          src={ev.person.photo}
                          alt={ev.person.fullName}
                          className="w-11 h-11 rounded-xl object-cover border border-ivory-300 dark:border-stone-700 shrink-0"
                        />
                      ) : (
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 border ${
                            isBirthday
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                              : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-700'
                          }`}
                        >
                          {getInitials(ev.person.fullName)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100 truncate">
                            {ev.person.fullName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isBirthday
                                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700'
                            }`}
                          >
                            {isBirthday ? '🎂 تولد' : '🕯️ سالگرد وفات'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-stone-600 dark:text-stone-400">
                          <span className="font-bold text-stone-800 dark:text-stone-200">
                            {ev.persianDateLabel}
                          </span>
                          {countDetail && <span>• {countDetail}</span>}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                              ev.daysUntil === 0
                                ? 'bg-amber-500 text-white'
                                : ev.daysUntil <= 7
                                  ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-ivory-200 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                            }`}
                          >
                            {countdownLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onJumpToTree(ev.person.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                      >
                        <GitFork className="w-3.5 h-3.5" />
                        درخت
                      </button>
                      {editable && (
                        <button
                          type="button"
                          onClick={() => onEditPerson(ev.person)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 border border-ivory-300 dark:border-stone-700 text-[11px] font-bold transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          پروفایل
                        </button>
                      )}
                    </div>
                  </div>
                );
              };

              return (
                <>
                  {reminders.today.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-sm font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <span>✨</span>
                        مناسبت‌های امروز ({toPersianDigits(reminders.today.length)})
                      </h4>
                      <div className="space-y-2">
                        {reminders.today.map(renderReminderCard)}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <h4 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      رویدادهای ۳۰ روز آینده ({toPersianDigits(reminders.upcoming30.length)})
                    </h4>
                    {reminders.upcoming30.length === 0 ? (
                      <div className="rounded-2xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 text-xs text-stone-500 dark:text-stone-400">
                        در ۳۰ روز آینده مناسبت ثبت‌شده‌ای وجود ندارد. می‌توانید همه رویدادهای سال را در تقویم ۱۲ ماهه زیر ببینید.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {reminders.upcoming30.map(renderReminderCard)}
                      </div>
                    )}
                  </div>

                  <div className="rounded-3xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                        تقویم ۱۲ ماه هجری شمسی
                      </h4>
                      {selectedReminderMonth !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setSelectedReminderMonth('all')}
                          className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          نمایش همه ماه‌ها
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {reminders.byMonth.map((m) => {
                        const active = selectedReminderMonth === m.month;
                        const isCurrent = reminders.todayJalali.month === m.month;
                        return (
                          <button
                            key={m.month}
                            type="button"
                            onClick={() =>
                              setSelectedReminderMonth(active ? 'all' : m.month)
                            }
                            className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition-all flex items-center justify-between gap-1 ${
                              active
                                ? 'bg-emerald-800 text-white border-emerald-800'
                                : isCurrent
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800'
                                  : 'bg-ivory-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-800 hover:bg-ivory-100 dark:hover:bg-stone-800'
                            }`}
                          >
                            <span className="truncate">{m.monthName}</span>
                            {m.events.length > 0 && (
                              <span
                                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                                  active
                                    ? 'bg-white/20 text-white'
                                    : 'bg-emerald-700/15 dark:bg-emerald-400/20 text-emerald-800 dark:text-emerald-300'
                                }`}
                              >
                                {toPersianDigits(m.events.length)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-4">
                      {reminders.byMonth
                        .filter((m) =>
                          selectedReminderMonth === 'all'
                            ? m.events.length > 0
                            : m.month === selectedReminderMonth
                        )
                        .map((m) => (
                          <div key={m.month} className="space-y-2">
                            <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                              <span>{m.monthName}</span>
                              <span className="text-stone-400 font-normal">
                                ({toPersianDigits(m.events.length)} رویداد)
                              </span>
                            </div>
                            {m.events.length === 0 ? (
                              <p className="text-xs text-stone-400 pr-2">
                                رویدادی برای این ماه ثبت نشده است.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {m.events.map(renderReminderCard)}
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>
                </>
              );
            })()
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div className="rounded-2xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 text-center">
              <div className="text-xl sm:text-2xl font-black text-teal-700 dark:text-teal-400">
                {toPersianDigits(clanGroups.length)}
              </div>
              <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400 mt-0.5">
                طایفه ثبت‌شده
              </div>
            </div>
            <div className="rounded-2xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 text-center">
              <div className="text-xl sm:text-2xl font-black text-amber-600 dark:text-amber-400">
                {toPersianDigits(totalUniqueSubBranches)}
              </div>
              <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400 mt-0.5">
                تیره / شاخه
              </div>
            </div>
            <div className="rounded-2xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 text-center">
              <div className="text-xl sm:text-2xl font-black text-emerald-700 dark:text-emerald-400">
                {toPersianDigits(formatPercent(totalTaggedWithClan, people.length))}٪
              </div>
              <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400 mt-0.5">
                اعضای دارای طایفه
              </div>
            </div>
          </div>

          {clanGroups.length === 0 ? (
            <div className="rounded-3xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center space-y-2">
              <Tag className="w-8 h-8 text-teal-600 mx-auto opacity-80" />
              <h4 className="text-sm font-extrabold text-stone-800 dark:text-ivory-100">
                هنوز برچسب طایفه یا تیره‌ای ثبت نشده است
              </h4>
              <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
                در ویرایش هر عضو (مرحله اول: هویت)، فیلدهای «طایفه» و «تیره / شاخه» را وارد کنید. هنگام افزودن فرزند جدید از پدر، طایفه و تیره به‌صورت خودکار به ارث می‌رسد.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100 flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-teal-600" />
                توزیع طایفه‌ها و تیره‌ها
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {clanGroups.map((group) => {
                  const pct = formatPercent(group.total, people.length);
                  return (
                    <div
                      key={group.clan}
                      className="rounded-2xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                            {group.clan}
                          </h4>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                            {toPersianDigits(group.total)} عضو ({toPersianDigits(pct)}٪) •{' '}
                            {toPersianDigits(group.living)} در قید حیات،{' '}
                            {toPersianDigits(group.deceased)} درگذشته
                          </p>
                        </div>
                        {onFilterClanInTree && (
                          <button
                            type="button"
                            onClick={() => onFilterClanInTree(group.clan)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-bold shrink-0 transition-colors"
                          >
                            <GitFork className="w-3.5 h-3.5" />
                            فیلتر روی درخت
                          </button>
                        )}
                      </div>

                      <div className="w-full h-2 rounded-full bg-ivory-200 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-teal-600 to-emerald-500"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>

                      {group.subBranches.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {group.subBranches.map((sb) => (
                            <button
                              key={sb.name}
                              type="button"
                              onClick={() =>
                                onFilterClanInTree &&
                                onFilterClanInTree(`${group.clan}::${sb.name}`)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors"
                            >
                              <span>تیره {sb.name}</span>
                              <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-[10px]">
                                {toPersianDigits(sb.count)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
