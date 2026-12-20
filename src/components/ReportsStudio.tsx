import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Building2,
  GitBranch,
  Heart,
  Hourglass,
  Map as MapIcon,
  MapPin,
  Printer,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import { BookSettings, Person } from '../types/family';
import {
  buildGeographyReport,
  buildHourglassReport,
  buildLineageReport,
  buildRosterReport,
  ReportSpouseInfo,
} from '../utils/reportGenerators';
import { getInitials, toPersianDigits } from '../utils/persian';
import { PersonSearchSelect } from './PersonSearchSelect';

export type ReportKind = 'hourglass' | 'lineage' | 'geography' | 'roster';

interface ReportsStudioProps {
  kind: ReportKind;
  people: Person[];
  settings: BookSettings;
  onOpenMigrationMap?: () => void;
}

function getPersianToday(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  } catch {
    return toPersianDigits(new Date().getFullYear());
  }
}

const SpouseBadges: React.FC<{ spouses: ReportSpouseInfo[]; compact?: boolean }> = ({
  spouses,
  compact = false,
}) => {
  if (spouses.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-1.5 ${compact ? 'mt-1' : 'mt-2'}`}>
      {spouses.map((sp) => {
        const badgeTone =
          sp.status === 'divorced'
            ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60'
            : sp.status === 'widowed' || !sp.person.isAlive
              ? 'bg-stone-100 text-stone-700 border-stone-300 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700'
              : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800/60';
        return (
          <span
            key={sp.person.id}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${badgeTone}`}
          >
            <Heart className="w-3 h-3 shrink-0" />
            <span>
              {sp.ordinalLabel}: {sp.person.fullName}
            </span>
            {(sp.status === 'divorced' || sp.status === 'widowed' || !sp.person.isAlive) && (
              <span className="opacity-80">({sp.statusBadge})</span>
            )}
          </span>
        );
      })}
    </div>
  );
};

const MemberAvatar: React.FC<{ person: Person; size?: 'sm' | 'md' | 'lg' }> = ({
  person,
  size = 'md',
}) => {
  const dims =
    size === 'lg'
      ? 'w-14 h-14 text-base'
      : size === 'sm'
        ? 'w-8 h-8 text-[11px]'
        : 'w-10 h-10 text-xs';

  if (person.photo) {
    return (
      <img
        src={person.photo}
        alt={person.fullName}
        className={`${dims} rounded-full object-cover border-2 border-white dark:border-stone-800 shadow-sm shrink-0`}
      />
    );
  }
  const tone =
    person.gender === 'female'
      ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200'
      : 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200';
  return (
    <span
      className={`${dims} ${tone} rounded-full font-extrabold flex items-center justify-center border-2 border-white dark:border-stone-800 shadow-sm shrink-0`}
    >
      {getInitials(person.fullName)}
    </span>
  );
};

export const ReportsStudio: React.FC<ReportsStudioProps> = ({ kind, people, settings, onOpenMigrationMap }) => {
  const defaultFocusId = useMemo(() => {
    if (people.length === 0) return '';
    // Prefer a middle-generation person (has both parent and child) for a great Hourglass default
    const childParentIds = new Set(people.flatMap((p) => p.parentIds));
    const middle = people.find((p) => p.parentIds.length > 0 && childParentIds.has(p.id));
    return middle?.id ?? people[0].id;
  }, [people]);

  const [hourglassFocusId, setHourglassFocusId] = useState<string>('');
  const [ancestorDepth, setAncestorDepth] = useState<number>(4);
  const [descendantDepth, setDescendantDepth] = useState<number>(4);
  const [lineageRootId, setLineageRootId] = useState<string>('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'deceased' | 'living'>('all');
  const [geoTab, setGeoTab] = useState<'both' | 'residence' | 'birthPlace'>('both');

  const effectiveHourglassId =
    hourglassFocusId && people.some((p) => p.id === hourglassFocusId)
      ? hourglassFocusId
      : defaultFocusId;

  const hourglass = useMemo(
    () =>
      effectiveHourglassId
        ? buildHourglassReport(people, effectiveHourglassId, ancestorDepth, descendantDepth)
        : null,
    [people, effectiveHourglassId, ancestorDepth, descendantDepth]
  );

  const lineage = useMemo(
    () => buildLineageReport(people, lineageRootId || undefined),
    [people, lineageRootId]
  );

  const geography = useMemo(() => buildGeographyReport(people), [people]);
  const roster = useMemo(() => buildRosterReport(people), [people]);

  const todayPersian = useMemo(() => getPersianToday(), []);

  const handlePrintReport = () => {
    window.print();
  };

  if (people.length === 0) {
    return (
      <div className="max-w-3xl mx-auto my-10 p-8 rounded-3xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-center space-y-3">
        <Users className="w-10 h-10 mx-auto text-stone-400" />
        <h3 className="text-base font-extrabold text-stone-800 dark:text-stone-100">
          هنوز عضوی در این شجره‌نامه ثبت نشده است
        </h3>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          پس از افزودن اعضای خانواده، گزارش‌های ساعت‌شنی، نسب‌نامه خطی، جغرافیایی و دفتر یادبود به‌صورت خودکار تولید می‌شوند.
        </p>
      </div>
    );
  }

  // ==================== 1. HOURGLASS REPORT ====================
  if (kind === 'hourglass') {
    const reversedAncestors = hourglass ? [...hourglass.ancestorsByLevel].reverse() : [];

    return (
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* Controls (hidden on print) */}
        <div className="no-print bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800 p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-emerald-700 text-white flex items-center justify-center shadow-sm shrink-0">
                <Hourglass className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                  گزارش ساعت‌شنی (اجداد و نوادگان)
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  یک عضو را در مرکز انتخاب کنید تا اجداد بالا و نوادگان پایین او نمایش داده شوند
                </p>
              </div>
            </div>

            <button
              onClick={handlePrintReport}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold shadow-sm transition shrink-0"
            >
              <Printer className="w-4 h-4" />
              چاپ / PDF این گزارش
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
            <div className="sm:col-span-6">
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                عضو محور (مرکز ساعت‌شنی)
              </label>
              <PersonSearchSelect
                mode="single"
                candidates={people}
                allPeople={people}
                value={effectiveHourglassId}
                onChange={(id) => id && setHourglassFocusId(id)}
                minChars={0}
                placeholder="جستجو و انتخاب عضو محور..."
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                عمق اجداد (بالا)
              </label>
              <select
                value={ancestorDepth}
                onChange={(e) => setAncestorDepth(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs font-bold text-stone-800 dark:text-stone-100"
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    تا {toPersianDigits(n)} نسل بالا
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                عمق نوادگان (پایین)
              </label>
              <select
                value={descendantDepth}
                onChange={(e) => setDescendantDepth(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-xs font-bold text-stone-800 dark:text-stone-100"
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    تا {toPersianDigits(n)} نسل پایین
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Printable Hourglass Canvas */}
        {hourglass && (
          <div className="printable-report-area bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-4 sm:p-8 shadow-sm space-y-6">
            {/* Report Header */}
            <div className="border-b-2 border-amber-500/40 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                  {settings.familyName || 'شجره‌نامه خانوادگی'} • گزارش ساعت‌شنی
                </div>
                <h3 className="text-xl font-black text-stone-900 dark:text-stone-100 mt-0.5">
                  تبار و نوادگان {hourglass.focusPerson.fullName}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 font-bold">
                  اجداد: {toPersianDigits(hourglass.totalAncestors)} نفر
                </span>
                <span className="px-3 py-1 rounded-full bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800/60 font-bold">
                  نوادگان: {toPersianDigits(hourglass.totalDescendants)} نفر
                </span>
                <span className="px-3 py-1 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-semibold">
                  تاریخ: {todayPersian}
                </span>
              </div>
            </div>

            {/* TOP HALF: ANCESTORS (Amber / Gold tones, expanding upward) */}
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                <ArrowUp className="w-4 h-4" />
                <span>بخش بالایی ساعت‌شنی: اجداد و نیاکان ({toPersianDigits(hourglass.totalAncestors)} نفر)</span>
              </div>

              {reversedAncestors.length === 0 ? (
                <div className="text-center py-4 px-4 rounded-2xl bg-amber-50/60 dark:bg-amber-950/20 border border-dashed border-amber-300/70 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-300">
                  برای این عضو هنوز پدر یا مادری ثبت نشده است.
                </div>
              ) : (
                <div className="space-y-3">
                  {reversedAncestors.map((lvl) => (
                    <div
                      key={`anc-${lvl.level}`}
                      className="rounded-2xl bg-gradient-to-b from-amber-50/80 to-amber-50/30 dark:from-amber-950/30 dark:to-stone-900 border border-amber-200/80 dark:border-amber-800/50 p-3 sm:p-4"
                    >
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                          {lvl.label}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200">
                          {toPersianDigits(lvl.members.length)} نفر
                        </span>
                      </div>
                      <div className="flex flex-wrap justify-center gap-2.5">
                        {lvl.members.map((node) => (
                          <button
                            key={node.person.id}
                            type="button"
                            onClick={() => setHourglassFocusId(node.person.id)}
                            title="کلیک برای انتقال این فرد به مرکز ساعت‌شنی"
                            className="text-right flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-amber-200 dark:border-amber-800/70 hover:border-amber-500 shadow-sm transition max-w-xs"
                          >
                            <MemberAvatar person={node.person} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                                  {node.person.fullName}
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 shrink-0">
                                  {node.relationTag}
                                </span>
                              </div>
                              <div className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">
                                {node.lifespan}
                                {node.person.birthPlace ? ` • ${node.person.birthPlace}` : ''}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* CENTER FOCUS NODE (Emerald Highlight) */}
            <div className="flex flex-col items-center">
              <div className="w-0.5 h-5 bg-gradient-to-b from-amber-400 to-emerald-600" />
              <div className="w-full max-w-xl rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-800 to-teal-900 text-white p-5 sm:p-6 shadow-lg border-2 border-amber-400/70 relative overflow-hidden">
                <div className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-extrabold">
                  عضو محور
                </div>
                <div className="flex items-center gap-4">
                  <MemberAvatar person={hourglass.focusPerson} size="lg" />
                  <div className="min-w-0 flex-1">
                    <h4 className="text-lg sm:text-xl font-black leading-snug">
                      {hourglass.focusPerson.fullName}
                    </h4>
                    {hourglass.focusPatronymicChain && (
                      <p className="text-xs text-emerald-100/90 mt-0.5">
                        {hourglass.focusPatronymicChain}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 mt-2 text-[11px] text-emerald-100">
                      <span className="px-2 py-0.5 rounded-md bg-white/10">
                        {hourglass.focusLifespan}
                      </span>
                      {hourglass.focusPerson.birthPlace && (
                        <span className="px-2 py-0.5 rounded-md bg-white/10">
                          زادگاه: {hourglass.focusPerson.birthPlace}
                        </span>
                      )}
                      {hourglass.focusPerson.residence && (
                        <span className="px-2 py-0.5 rounded-md bg-white/10">
                          سکونت: {hourglass.focusPerson.residence}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {hourglass.focusSpouses.length > 0 && (
                  <div className="mt-4 pt-3 border-t border-white/15">
                    <div className="text-[11px] font-bold text-amber-200 mb-1.5">
                      همسران ({toPersianDigits(hourglass.focusSpouses.length)}):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {hourglass.focusSpouses.map((sp) => (
                        <button
                          key={sp.person.id}
                          type="button"
                          onClick={() => setHourglassFocusId(sp.person.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition"
                        >
                          <Heart className="w-3.5 h-3.5 text-amber-300" />
                          <span>
                            {sp.ordinalLabel}: {sp.person.fullName}
                          </span>
                          {(sp.status !== 'married' || !sp.person.isAlive) && (
                            <span className="text-[10px] text-amber-200">({sp.statusBadge})</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="w-0.5 h-5 bg-gradient-to-b from-emerald-600 to-sky-500" />
            </div>

            {/* BOTTOM HALF: DESCENDANTS (Teal / Sky tones, expanding downward) */}
            <div className="space-y-4">
              <div className="flex items-center justify-center gap-2 text-xs font-extrabold text-sky-800 dark:text-sky-300">
                <ArrowDown className="w-4 h-4" />
                <span>بخش پایینی ساعت‌شنی: فرزندان و نوادگان ({toPersianDigits(hourglass.totalDescendants)} نفر)</span>
              </div>

              {hourglass.descendantsByLevel.length === 0 ? (
                <div className="text-center py-4 px-4 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-dashed border-sky-300/70 dark:border-sky-800/50 text-xs text-sky-800 dark:text-sky-300">
                  برای این عضو هنوز فرزندی ثبت نشده است.
                </div>
              ) : (
                <div className="space-y-3">
                  {hourglass.descendantsByLevel.map((lvl) => (
                    <div
                      key={`desc-${lvl.level}`}
                      className="rounded-2xl bg-gradient-to-b from-sky-50/80 to-teal-50/30 dark:from-sky-950/30 dark:to-stone-900 border border-sky-200/80 dark:border-sky-800/50 p-3 sm:p-4"
                    >
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="text-xs font-extrabold text-sky-900 dark:text-sky-200">
                          {lvl.label}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200">
                          {toPersianDigits(lvl.members.length)} نفر
                        </span>
                      </div>
                      <div className="flex flex-wrap justify-center gap-2.5">
                        {lvl.members.map((node) => (
                          <button
                            key={node.person.id}
                            type="button"
                            onClick={() => setHourglassFocusId(node.person.id)}
                            title="کلیک برای انتقال این فرد به مرکز ساعت‌شنی"
                            className="text-right flex flex-col px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-sky-200 dark:border-sky-800/70 hover:border-sky-500 shadow-sm transition max-w-xs"
                          >
                            <div className="flex items-center gap-2.5">
                              <MemberAvatar person={node.person} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                                    {node.person.fullName}
                                  </span>
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 shrink-0">
                                    {node.relationTag}
                                  </span>
                                </div>
                                <div className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">
                                  {node.lifespan}
                                  {node.person.residence ? ` • ${node.person.residence}` : ''}
                                </div>
                              </div>
                            </div>
                            {node.spouses.length > 0 && <SpouseBadges spouses={node.spouses} compact />}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== 2. LINEAGE OUTLINE REPORT ====================
  if (kind === 'lineage') {
    return (
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
        <div className="no-print bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800 p-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-800 text-amber-200 flex items-center justify-center shadow-sm shrink-0">
                <GitBranch className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                  گزارش نسب‌نامه خطی (نسل‌به‌نسل)
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  ساختار درختی شماره‌گذاری‌شده از کل خاندان یا از یک جد منتخب
                </p>
              </div>
            </div>

            <button
              onClick={handlePrintReport}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold shadow-sm transition shrink-0"
            >
              <Printer className="w-4 h-4" />
              چاپ / ذخیره PDF
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="flex-1">
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                ریشه گزارش (خالی = کل خاندان)
              </label>
              <PersonSearchSelect
                mode="single"
                candidates={people}
                allPeople={people}
                value={lineageRootId}
                onChange={(id) => setLineageRootId(id)}
                minChars={0}
                placeholder="انتخاب جد برای گزارش یک شاخه خاص..."
              />
            </div>
            {lineageRootId && (
              <button
                onClick={() => setLineageRootId('')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                نمایش کل خاندان
              </button>
            )}
          </div>
        </div>

        <div className="printable-report-area bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-4 sm:p-8 shadow-sm space-y-5">
          <div className="border-b-2 border-emerald-700/30 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                {settings.familyName || 'شجره‌نامه خانوادگی'} • نسب‌نامه خطی
              </div>
              <h3 className="text-xl font-black text-stone-900 dark:text-stone-100 mt-0.5">
                {lineage.rootPerson
                  ? `شاخه تبار ${lineage.rootPerson.fullName}`
                  : `نسب‌نامه کامل ${settings.familyName || 'خاندان'}`}
              </h3>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-bold">
                {toPersianDigits(lineage.totalMembers)} عضو
              </span>
              <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 font-bold">
                {toPersianDigits(lineage.maxDepth + 1)} نسل
              </span>
              <span className="px-3 py-1 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-semibold">
                {todayPersian}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            {lineage.rows.map((row) => {
              const indentPx = Math.min(row.depth * 20, 120);
              return (
                <div
                  key={row.person.id}
                  style={{ marginRight: `${indentPx}px` }}
                  className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/60 p-3 sm:p-3.5 relative"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-800 text-amber-100 text-[11px] font-black shrink-0 mt-0.5">
                        {row.ordinalPathPersian}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                            {row.person.fullName}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                            نسل {toPersianDigits(row.generationNumber)}
                          </span>
                          {!row.person.isAlive && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-700 text-stone-100">
                              مرحوم
                            </span>
                          )}
                        </div>
                        {row.patronymicChain && (
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                            {row.patronymicChain}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-stone-600 dark:text-stone-300">
                      <span className="px-2 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                        {row.lifespan}
                      </span>
                      {row.residence && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                          <MapPin className="w-3 h-3 text-emerald-700" />
                          {row.residence}
                        </span>
                      )}
                    </div>
                  </div>

                  {row.spouses.length > 0 && <SpouseBadges spouses={row.spouses} />}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 3. GEOGRAPHY & RESIDENCE REPORT ====================
  if (kind === 'geography') {
    const maxResCount = geography.byResidence[0]?.count ?? 1;
    const maxBirthCount = geography.byBirthPlace[0]?.count ?? 1;

    return (
      <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
        <div className="no-print bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shadow-sm shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
                گزارش جغرافیایی، شهرها و محل سکونت
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                پراکندگی اعضای خاندان بر اساس محل سکونت فعلی و زادگاه
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-stone-100 dark:bg-stone-800 p-1 text-xs font-bold">
              {(
                [
                  { id: 'both', label: 'هر دو' },
                  { id: 'residence', label: 'محل سکونت' },
                  { id: 'birthPlace', label: 'زادگاه' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setGeoTab(tab.id)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    geoTab === tab.id
                      ? 'bg-white dark:bg-stone-900 text-emerald-800 dark:text-emerald-300 shadow-sm'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {onOpenMigrationMap && (
              <button
                type="button"
                onClick={onOpenMigrationMap}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-extrabold shadow-sm transition"
              >
                <MapIcon className="w-4 h-4" />
                مشاهده روی نقشه
              </button>
            )}

            <button
              onClick={handlePrintReport}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold shadow-sm transition"
            >
              <Printer className="w-4 h-4" />
              چاپ / PDF
            </button>
          </div>
        </div>

        <div className="printable-report-area bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-4 sm:p-8 shadow-sm space-y-6">
          <div className="border-b-2 border-teal-600/30 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                {settings.familyName || 'شجره‌نامه خانوادگی'} • گزارش جغرافیایی
              </div>
              <h3 className="text-xl font-black text-stone-900 dark:text-stone-100 mt-0.5">
                پراکندگی شهرها، زادگاه‌ها و محل سکونت
              </h3>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-3 py-1 rounded-full bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 font-bold">
                {toPersianDigits(geography.uniqueResidences)} شهر سکونت
              </span>
              <span className="px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 font-bold">
                {toPersianDigits(geography.uniqueBirthPlaces)} زادگاه
              </span>
              <span className="px-3 py-1 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-semibold">
                {todayPersian}
              </span>
            </div>
          </div>

          {(geoTab === 'both' || geoTab === 'residence') && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-teal-700" />
                  بر اساس محل سکونت فعلی
                </h4>
                {geography.unknownResidenceCount > 0 && (
                  <span className="text-[11px] text-stone-500">
                    ثبت‌نشده: {toPersianDigits(geography.unknownResidenceCount)} نفر
                  </span>
                )}
              </div>

              {geography.byResidence.length === 0 ? (
                <p className="text-xs text-stone-500 bg-stone-50 dark:bg-stone-950 p-4 rounded-xl">
                  هنوز برای اعضا «محل سکونت» ثبت نشده است.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {geography.byResidence.map((group) => (
                    <div
                      key={`res-${group.place}`}
                      className="rounded-2xl border border-stone-200 dark:border-stone-800 p-4 bg-stone-50/70 dark:bg-stone-950/50 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-stone-100">
                          {group.place}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-teal-700 text-white text-xs font-extrabold">
                          {toPersianDigits(group.count)} نفر
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-teal-600 to-emerald-500"
                          style={{ width: `${Math.max(10, Math.round((group.count / maxResCount) * 100))}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {group.members.map((m) => (
                          <span
                            key={m.id}
                            className="px-2 py-0.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-200"
                          >
                            {m.fullName}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {(geoTab === 'both' || geoTab === 'birthPlace') && (
            <section className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-amber-700" />
                  بر اساس زادگاه (محل تولد)
                </h4>
                {geography.unknownBirthPlaceCount > 0 && (
                  <span className="text-[11px] text-stone-500">
                    ثبت‌نشده: {toPersianDigits(geography.unknownBirthPlaceCount)} نفر
                  </span>
                )}
              </div>

              {geography.byBirthPlace.length === 0 ? (
                <p className="text-xs text-stone-500 bg-stone-50 dark:bg-stone-950 p-4 rounded-xl">
                  هنوز برای اعضا «محل تولد» ثبت نشده است.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {geography.byBirthPlace.map((group) => (
                    <div
                      key={`bp-${group.place}`}
                      className="rounded-2xl border border-stone-200 dark:border-stone-800 p-4 bg-amber-50/40 dark:bg-stone-950/50 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-stone-100">
                          {group.place}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-700 text-white text-xs font-extrabold">
                          {toPersianDigits(group.count)} نفر
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-amber-600 to-amber-400"
                          style={{ width: `${Math.max(10, Math.round((group.count / maxBirthCount) * 100))}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {group.members.map((m) => (
                          <span
                            key={m.id}
                            className="px-2 py-0.5 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-[11px] font-semibold text-stone-700 dark:text-stone-200"
                          >
                            {m.fullName}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    );
  }

  // ==================== 4. MEMORIAL & LIVING ROSTER REPORT ====================
  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      <div className="no-print bg-white dark:bg-stone-900 rounded-2xl border border-stone-200/80 dark:border-stone-800 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-stone-800 text-amber-300 flex items-center justify-center shadow-sm shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100">
              دفتر یادبود درگذشتگان و فهرست اعضای در قید حیات
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              تفکیک کامل مرحومین خاندان و اعضای زنده همراه با مشخصات و شغل
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-stone-100 dark:bg-stone-800 p-1 text-xs font-bold">
            {(
              [
                { id: 'all', label: 'هر دو' },
                { id: 'deceased', label: `درگذشتگان (${toPersianDigits(roster.deceasedCount)})` },
                { id: 'living', label: `در قید حیات (${toPersianDigits(roster.livingCount)})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setRosterFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg transition ${
                  rosterFilter === tab.id
                    ? 'bg-white dark:bg-stone-900 text-emerald-800 dark:text-emerald-300 shadow-sm'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            onClick={handlePrintReport}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold shadow-sm transition"
          >
            <Printer className="w-4 h-4" />
            چاپ / PDF
          </button>
        </div>
      </div>

      <div className="printable-report-area bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 p-4 sm:p-8 shadow-sm space-y-8">
        <div className="border-b-2 border-stone-300 dark:border-stone-700 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
              {settings.familyName || 'شجره‌نامه خانوادگی'} • دفتر یادبود و فهرست اعضا
            </div>
            <h3 className="text-xl font-black text-stone-900 dark:text-stone-100 mt-0.5">
              یادنامه درگذشتگان و فهرست اعضای خاندان
            </h3>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-3 py-1 rounded-full bg-stone-800 text-amber-200 font-bold">
              درگذشتگان: {toPersianDigits(roster.deceasedCount)} نفر
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-bold">
              در قید حیات: {toPersianDigits(roster.livingCount)} نفر
            </span>
            <span className="px-3 py-1 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-semibold">
              {todayPersian}
            </span>
          </div>
        </div>

        {(rosterFilter === 'all' || rosterFilter === 'deceased') && (
          <section className="space-y-3">
            <div className="rounded-2xl bg-stone-900 text-amber-100 px-4 py-3 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black">دفتر یادبود درگذشتگان</h4>
                <p className="text-[11px] text-amber-200/80">یادشان گرامی و روحشان شاد</p>
              </div>
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-200">
                {toPersianDigits(roster.deceasedCount)} نفر
              </span>
            </div>

            {roster.deceased.length === 0 ? (
              <p className="text-xs text-stone-500 p-4 rounded-xl bg-stone-50 dark:bg-stone-950">
                عضو درگذشته‌ای در این شجره‌نامه ثبت نشده است.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {roster.deceased.map((entry) => (
                  <div
                    key={entry.person.id}
                    className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-950/60 p-3.5 flex items-start gap-3"
                  >
                    <MemberAvatar person={entry.person} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-sm text-stone-900 dark:text-stone-100">
                        {entry.person.fullName}
                      </div>
                      {entry.patronymicChain && (
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                          {entry.patronymicChain}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5 mt-2 text-[11px] text-stone-600 dark:text-stone-300">
                        <span className="px-2 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 font-semibold">
                          {entry.lifespan}
                        </span>
                        {entry.birthPlace && (
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                            زادگاه: {entry.birthPlace}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {(rosterFilter === 'all' || rosterFilter === 'living') && (
          <section className="space-y-3">
            <div className="rounded-2xl bg-emerald-900 text-emerald-50 px-4 py-3 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black">فهرست اعضای در قید حیات</h4>
                <p className="text-[11px] text-emerald-200/80">با آرزوی تندرستی و طول عمر</p>
              </div>
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-white/15 text-white">
                {toPersianDigits(roster.livingCount)} نفر
              </span>
            </div>

            {roster.living.length === 0 ? (
              <p className="text-xs text-stone-500 p-4 rounded-xl bg-stone-50 dark:bg-stone-950">
                عضو در قید حیاتی ثبت نشده است.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {roster.living.map((entry) => (
                  <div
                    key={entry.person.id}
                    className="rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-stone-950/60 p-3.5 flex items-start gap-3"
                  >
                    <MemberAvatar person={entry.person} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-sm text-stone-900 dark:text-stone-100">
                        {entry.person.fullName}
                      </div>
                      {entry.patronymicChain && (
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                          {entry.patronymicChain}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1.5 mt-2 text-[11px] text-stone-600 dark:text-stone-300">
                        {entry.birthYear && (
                          <span className="px-2 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                            متولد {entry.birthYear}
                          </span>
                        )}
                        {entry.residence && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                            <MapPin className="w-3 h-3 text-emerald-700" />
                            {entry.residence}
                          </span>
                        )}
                        {entry.occupation && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
                            <Briefcase className="w-3 h-3 text-amber-700" />
                            {entry.occupation}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
