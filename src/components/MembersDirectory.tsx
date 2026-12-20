import React, { useMemo, useState } from 'react';
import { Briefcase, Edit3, FileSpreadsheet, GitBranch, GitFork, ImageDown, Loader2, MapPin, Plus, Search, Trash2, Users } from 'lucide-react';
import { Person } from '../types/family';
import { getProjectPermissions, ProjectPermissions } from '../utils/permissions';
import { computeGenerations, formatParentNames } from '../utils/treeOps';
import {
  formatLifespan,
  generationLabel,
  getInitials,
  persianCompare,
  toPersianDigits,
} from '../utils/persian';
import { exportMemberCardPng } from '../utils/memberCardExport';

interface MembersDirectoryProps {
  people: Person[];
  onEditPerson: (person: Person) => void;
  onJumpToTree: (personId: string) => void;
  onAddRootPerson: () => void;
  onOpenKinship: () => void;
  onOpenCsvImport: () => void;
  onOpenBatchAdd?: () => void;
  onDeletePerson?: (person: Person) => void;
  projectTitle?: string;
  permissions?: ProjectPermissions;
}

export const MembersDirectory: React.FC<MembersDirectoryProps> = ({
  people,
  onEditPerson,
  onJumpToTree,
  onAddRootPerson,
  onOpenKinship,
  onOpenCsvImport,
  onOpenBatchAdd,
  onDeletePerson,
  projectTitle = 'شجره‌نامه خانوادگی',
  permissions,
}) => {
  const perms = permissions ?? getProjectPermissions('owner');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'alive' | 'deceased'>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [genFilter, setGenFilter] = useState<string>('all');
  const [exportingCardId, setExportingCardId] = useState<string | null>(null);

  const genMap = useMemo(() => computeGenerations(people), [people]);
  const generations = useMemo(() => {
    const vals = [...new Set(genMap.values())].sort((a, b) => a - b);
    return vals;
  }, [genMap]);

  const filtered = useMemo(() => {
    const q = query.trim();
    return people
      .filter((p) => {
        if (statusFilter === 'alive' && !p.isAlive) return false;
        if (statusFilter === 'deceased' && p.isAlive) return false;
        if (genderFilter !== 'all' && p.gender !== genderFilter) return false;
        if (genFilter !== 'all' && String(genMap.get(p.id) ?? 0) !== genFilter) return false;
        if (!q) return true;
        return (
          p.fullName.includes(q) ||
          (p.nickname && p.nickname.includes(q)) ||
          (p.occupation && p.occupation.includes(q)) ||
          (p.birthPlace && p.birthPlace.includes(q)) ||
          (p.biography && p.biography.includes(q))
        );
      })
      .sort((a, b) => {
        const ga = genMap.get(a.id) ?? 0;
        const gb = genMap.get(b.id) ?? 0;
        if (ga !== gb) return ga - gb;
        return persianCompare(a.fullName, b.fullName);
      });
  }, [people, query, statusFilter, genderFilter, genFilter, genMap]);

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-emerald-950 dark:text-ivory-100">
            فهرست اعضای خاندان
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-1">
            نمایش {toPersianDigits(filtered.length)} از {toPersianDigits(people.length)} عضو ثبت‌شده
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenKinship}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-700 text-emerald-900 dark:text-emerald-300 text-xs sm:text-sm font-bold"
          >
            <GitBranch className="w-4 h-4" />
            نسبت فامیلی
          </button>
          {perms.canImportCsv && (
            <button
              onClick={onOpenCsvImport}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gold-500/15 border border-gold-500/30 text-gold-700 dark:text-gold-400 text-xs sm:text-sm font-bold"
            >
              <FileSpreadsheet className="w-4 h-4" />
              ورود گروهی CSV
            </button>
          )}
          {perms.canAddRootPerson && onOpenBatchAdd && (
            <button
              type="button"
              onClick={onOpenBatchAdd}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300 text-xs sm:text-sm font-bold"
            >
              <Users className="w-4 h-4" />
              افزودن گروهی فرزندان
            </button>
          )}
          {perms.canAddRootPerson && (
            <button
              onClick={onAddRootPerson}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-extrabold shadow-md"
            >
              <Plus className="w-4 h-4" />
              افزودن عضو جدید
            </button>
          )}
        </div>
      </div>

      {/* Filters bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6 p-3.5 rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجو در نام، شغل، شهر یا خاطرات..."
            className="w-full pr-9 pl-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
          />
        </div>

        <select
          value={genFilter}
          onChange={(e) => setGenFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
        >
          <option value="all">همه نسل‌ها</option>
          {generations.map((g) => (
            <option key={g} value={String(g)}>
              {generationLabel(g)}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'alive' | 'deceased')}
          className="px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
        >
          <option value="all">همه وضعیت‌ها</option>
          <option value="alive">در قید حیات</option>
          <option value="deceased">درگذشته</option>
        </select>

        <select
          value={genderFilter}
          onChange={(e) => setGenderFilter(e.target.value as 'all' | 'male' | 'female')}
          className="px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
        >
          <option value="all">همه جنسیت‌ها</option>
          <option value="male">مرد</option>
          <option value="female">زن</option>
        </select>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-stone-900 rounded-3xl border border-ivory-300 dark:border-stone-800">
          <Users className="w-10 h-10 text-stone-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-stone-600 dark:text-stone-300">
            هیچ عضوی با این فیلتر پیدا نشد.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const g = genMap.get(p.id) ?? 0;
            const isMale = p.gender === 'male';
            return (
              <div
                key={p.id}
                className="rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 p-4 shadow-xs hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start gap-3">
                    {p.photo ? (
                      <img
                        src={p.photo}
                        alt={p.fullName}
                        className="w-14 h-14 rounded-2xl object-cover border border-ivory-300 dark:border-stone-700 shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center font-extrabold text-base shrink-0 border ${
                          isMale
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                        }`}
                      >
                        {getInitials(p.fullName)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-stone-900 dark:text-stone-100 truncate">
                          {p.fullName}
                        </h3>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gold-500/15 text-gold-700 dark:text-gold-400 font-semibold shrink-0">
                          {generationLabel(g)}
                        </span>
                      </div>
                      {p.nickname && (
                        <p className="text-xs text-gold-700 dark:text-gold-400 mt-0.5">
                          {p.nickname}
                        </p>
                      )}
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                        {formatLifespan(p.birthDate, p.deathDate, p.isAlive)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-stone-600 dark:text-stone-400">
                    {formatParentNames(people, p) && (
                      <div className="flex items-center gap-1.5 text-emerald-900 dark:text-emerald-300 font-medium">
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">فرزند {formatParentNames(people, p)}</span>
                      </div>
                    )}
                    {p.occupation && (
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">{p.occupation}</span>
                      </div>
                    )}
                    {p.birthPlace && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-gold-600 shrink-0" />
                        <span className="truncate">زادگاه: {p.birthPlace}</span>
                      </div>
                    )}
                  </div>

                  {p.biography && (
                    <p className="mt-3 text-xs text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-3">
                      {p.biography}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-ivory-200 dark:border-stone-800 flex items-center gap-2">
                  <button
                    onClick={() => onJumpToTree(p.id)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-xs font-semibold text-stone-800 dark:text-stone-100"
                  >
                    <GitFork className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    نمایش روی نمودار
                  </button>
                  <button
                    type="button"
                    disabled={exportingCardId === p.id}
                    onClick={async () => {
                      setExportingCardId(p.id);
                      try {
                        await exportMemberCardPng(p, people, projectTitle);
                      } catch {
                        // Ignore cancel
                      } finally {
                        setExportingCardId(null);
                      }
                    }}
                    title="دانلود یا اشتراک کارت تصویری عضو"
                    className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-gold-500/15 hover:bg-gold-500/25 border border-gold-500/35 text-gold-800 dark:text-gold-300 text-xs font-semibold disabled:opacity-60"
                  >
                    {exportingCardId === p.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageDown className="w-3.5 h-3.5" />
                    )}
                    کارت تصویری
                  </button>
                  {perms.canOpenPersonEditor(people, p.id) && (
                    <button
                      onClick={() => onEditPerson(p)}
                      className="flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {perms.canEditPersonStructure(people, p.id) ? 'ویرایش' : 'خاطرات'}
                    </button>
                  )}
                  {onDeletePerson && perms.canEditPersonStructure(people, p.id) && confirmDeleteId !== p.id && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      title="حذف عضو"
                      className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      حذف
                    </button>
                  )}
                </div>
                {onDeletePerson && confirmDeleteId === p.id && (
                  <div className="mt-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-2">
                    <p className="text-xs font-bold text-rose-700 dark:text-rose-300">
                      «{p.fullName}» از شجره‌نامه حذف شود؟ پیوندهای خانوادگی او هم برداشته می‌شود.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onDeletePerson(p);
                          setConfirmDeleteId(null);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
                      >
                        تأیید حذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="flex-1 px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold"
                      >
                        انصراف
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
