import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Heart,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileSpreadsheet,
  GitBranch,
  GitFork,
  ImageDown,
  Loader2,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Person } from '../types/family';
import { getProjectPermissions, ProjectPermissions } from '../utils/permissions';
import { computeGenerations, formatParentNames, getSpousesOf } from '../utils/treeOps';
import { formatSpouseSummary } from '../utils/marriages';
import {
  formatLifespan,
  generationLabel,
  getInitials,
  persianCompare,
  toPersianDigits,
} from '../utils/persian';
import {
  countActiveFilters,
  extractUniqueCities,
  extractUniqueClans,
  extractUniqueSubBranches,
  SmartSearchFilters,
  smartSearchPeople,
} from '../utils/smartSearch';
import { exportMemberCardPng } from '../utils/memberCardExport';
import { DangerConfirm } from './DangerConfirm';
import { MEMBER_DELETE_PHRASE } from '../utils/deleteGuard';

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

const DEFAULT_FILTERS: SmartSearchFilters = {
  status: 'all',
  gender: 'all',
  city: '',
  clan: '',
  subBranch: '',
  birthYearFrom: '',
  birthYearTo: '',
};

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
  const [filters, setFilters] = useState<SmartSearchFilters>(DEFAULT_FILTERS);
  const [genFilter, setGenFilter] = useState<string>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportingCardId, setExportingCardId] = useState<string | null>(null);

  const genMap = useMemo(() => computeGenerations(people), [people]);
  const generations = useMemo(() => {
    const vals = [...new Set(genMap.values())].sort((a, b) => a - b);
    return vals;
  }, [genMap]);

  const uniqueCities = useMemo(() => extractUniqueCities(people), [people]);
  const uniqueClans = useMemo(() => extractUniqueClans(people), [people]);
  const uniqueSubBranches = useMemo(
    () => extractUniqueSubBranches(people, filters.clan || undefined),
    [people, filters.clan]
  );

  const activeFilterCount = useMemo(
    () => countActiveFilters(filters) + (genFilter !== 'all' ? 1 : 0),
    [filters, genFilter]
  );

  const results = useMemo(() => {
    const searched = smartSearchPeople(people, query, filters).filter((item) => {
      if (genFilter !== 'all' && String(genMap.get(item.person.id) ?? 0) !== genFilter) {
        return false;
      }
      return true;
    });

    if (!query.trim()) {
      searched.sort((a, b) => {
        const ga = genMap.get(a.person.id) ?? 0;
        const gb = genMap.get(b.person.id) ?? 0;
        if (ga !== gb) return ga - gb;
        return persianCompare(a.person.fullName, b.person.fullName);
      });
    }
    return searched;
  }, [people, query, filters, genFilter, genMap]);

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setGenFilter('all');
  };

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-emerald-950 dark:text-ivory-100">
            فهرست اعضای خاندان
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-1">
            {toPersianDigits(results.length)} نفر از {toPersianDigits(people.length)} عضو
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

      {/* Smart Search & Collapsible Advanced Filters */}
      <div className="mb-6 p-3.5 rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-emerald-700 dark:text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجوی هوشمند: نام، نام پدر، لقب، شهر، شغل یا سال تولد..."
              className="w-full pr-10 pl-9 py-2.5 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="پاک کردن جستجو"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-ivory-200/70 dark:hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors ${
                filtersOpen || activeFilterCount > 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                  : 'bg-ivory-50 dark:bg-stone-950 border-ivory-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-ivory-100 dark:hover:bg-stone-800'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>فیلترهای پیشرفته</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-800 text-white text-[10px] font-extrabold leading-none">
                  {toPersianDigits(activeFilterCount)}
                </span>
              )}
              {filtersOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="flex items-center gap-1 px-3 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>پاک کردن فیلترها</span>
              </button>
            )}
          </div>
        </div>

        {filtersOpen && (
          <div className="pt-3 border-t border-ivory-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Status */}
            <div>
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                وضعیت حیات
              </label>
              <div className="grid grid-cols-3 gap-1 bg-ivory-100 dark:bg-stone-950 p-1 rounded-xl border border-ivory-200 dark:border-stone-800">
                {(
                  [
                    { id: 'all', label: 'همه' },
                    { id: 'living', label: 'در قید حیات' },
                    { id: 'deceased', label: 'مرحوم' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, status: opt.id }))}
                    className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-colors ${
                      (filters.status ?? 'all') === opt.id
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-stone-600 dark:text-stone-300 hover:bg-white/70 dark:hover:bg-stone-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Gender */}
            <div>
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                جنسیت
              </label>
              <div className="grid grid-cols-3 gap-1 bg-ivory-100 dark:bg-stone-950 p-1 rounded-xl border border-ivory-200 dark:border-stone-800">
                {(
                  [
                    { id: 'all', label: 'همه' },
                    { id: 'male', label: 'مرد' },
                    { id: 'female', label: 'زن' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, gender: opt.id }))}
                    className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition-colors ${
                      (filters.gender ?? 'all') === opt.id
                        ? 'bg-emerald-800 text-white shadow-xs'
                        : 'text-stone-600 dark:text-stone-300 hover:bg-white/70 dark:hover:bg-stone-800'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* City */}
            <div>
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                شهر (زادگاه یا سکونت)
              </label>
              <select
                value={filters.city ?? ''}
                onChange={(e) => setFilters((f) => ({ ...f, city: e.target.value }))}
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
              >
                <option value="">همه شهرها</option>
                {uniqueCities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            {/* Clan & Sub-branch */}
            {uniqueClans.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                  طایفه
                </label>
                <select
                  value={filters.clan ?? ''}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, clan: e.target.value, subBranch: '' }))
                  }
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
                >
                  <option value="">همه طایفه‌ها</option>
                  {uniqueClans.map((clan) => (
                    <option key={clan} value={clan}>
                      {clan}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {uniqueSubBranches.length > 0 && (
              <div>
                <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                  تیره / شاخه
                </label>
                <select
                  value={filters.subBranch ?? ''}
                  onChange={(e) => setFilters((f) => ({ ...f, subBranch: e.target.value }))}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
                >
                  <option value="">همه تیره‌ها</option>
                  {uniqueSubBranches.map((sb) => (
                    <option key={sb} value={sb}>
                      {sb}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Generation */}
            <div>
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                نسل
              </label>
              <select
                value={genFilter}
                onChange={(e) => setGenFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
              >
                <option value="all">همه نسل‌ها</option>
                {generations.map((g) => (
                  <option key={g} value={String(g)}>
                    {generationLabel(g)}
                  </option>
                ))}
              </select>
            </div>

            {/* Birth year range */}
            <div>
              <label className="block text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1">
                بازه سال تولد
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  inputMode="numeric"
                  value={filters.birthYearFrom ?? ''}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, birthYearFrom: e.target.value }))
                  }
                  placeholder="از سال"
                  className="w-full px-2.5 py-2 text-xs rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  value={filters.birthYearTo ?? ''}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, birthYearTo: e.target.value }))
                  }
                  placeholder="تا سال"
                  className="w-full px-2.5 py-2 text-xs rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Cards Grid */}
      {results.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-stone-900 rounded-3xl border border-ivory-300 dark:border-stone-800">
          <Users className="w-10 h-10 text-stone-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-stone-600 dark:text-stone-300">
            هیچ عضوی با این جستجو یا فیلتر پیدا نشد.
          </p>
          {(query || activeFilterCount > 0) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                handleResetFilters();
              }}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              نمایش همه اعضا
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {results.map(({ person: p, reasons, patronymicChain }) => {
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
                      {patronymicChain && (
                        <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 mt-0.5 leading-snug">
                          {patronymicChain}
                        </p>
                      )}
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

                  {query.trim() && reasons.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1">
                      {reasons.map((reason) => (
                        <span
                          key={reason}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold text-emerald-800 dark:text-emerald-300"
                        >
                          <Sparkles className="w-2.5 h-2.5" />
                          {reason}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 space-y-1 text-xs text-stone-600 dark:text-stone-400">
                    {formatParentNames(people, p) && (
                      <div className="flex items-center gap-1.5 text-emerald-900 dark:text-emerald-300 font-medium">
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">فرزند {formatParentNames(people, p)}</span>
                      </div>
                    )}
                    {p.spouseIds.length > 0 && (() => {
                      const spouses = getSpousesOf(people, p);
                      if (spouses.length === 0) return null;
                      return (
                        <div className="flex items-center gap-1.5 text-rose-800 dark:text-rose-300 font-medium">
                          <Heart className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                          <span className="truncate">
                            {spouses.length > 1 ? 'همسران: ' : 'همسر: '}
                            {spouses.map((sp) => formatSpouseSummary(p, sp)).join('، ')}
                          </span>
                        </div>
                      );
                    })()}
                    {(p.clan || p.subBranch) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {p.clan && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/70">
                            طایفه: {p.clan}
                          </span>
                        )}
                        {p.subBranch && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/70">
                            تیره: {p.subBranch}
                          </span>
                        )}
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
                    {p.residence && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">محل سکونت: {p.residence}</span>
                      </div>
                    )}
                  </div>

                  {p.biography && (
                    <p className="mt-3 text-xs text-stone-600 dark:text-stone-300 leading-relaxed line-clamp-3">
                      {p.biography}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-ivory-200 dark:border-stone-800 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => onJumpToTree(p.id)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-emerald-900 dark:text-emerald-300 text-xs font-semibold"
                  >
                    <GitFork className="w-3.5 h-3.5" />
                    نمایش در درخت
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
                    title="ذخیره یا اشتراک‌گذاری کارت عضو (PNG)"
                    className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-gold-500/15 hover:bg-gold-500/25 border border-gold-500/35 text-gold-800 dark:text-gold-300 text-xs font-semibold disabled:opacity-60"
                  >
                    {exportingCardId === p.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImageDown className="w-3.5 h-3.5" />
                    )}
                    کارت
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
                  {onDeletePerson && perms.canDeletePerson(people, p.id) && confirmDeleteId !== p.id && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      title="حذف عضو"
                      className="flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      حذف عضو
                    </button>
                  )}
                </div>
                {onDeletePerson && perms.canDeletePerson(people, p.id) && confirmDeleteId === p.id && (
                  <DangerConfirm
                    phrase={MEMBER_DELETE_PHRASE}
                    confirmLabel="حذف نهایی عضو"
                    message={<>«{p.fullName}» برای همیشه از شجره‌نامه حذف می‌شود و پیوندهای خانوادگی او هم برداشته می‌شود.</>}
                    onConfirm={() => {
                      onDeletePerson(p);
                      setConfirmDeleteId(null);
                    }}
                    onCancel={() => setConfirmDeleteId(null)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
