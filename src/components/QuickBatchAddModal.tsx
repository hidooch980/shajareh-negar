import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Users, X } from 'lucide-react';
import { Gender, Person } from '../types/family';
import { BatchChildRow } from '../utils/batchAdd';
import { toPersianDigits } from '../utils/persian';
import { PersonSearchSelect } from './PersonSearchSelect';
import { resolveFatherLastName, shouldAutoFillLastName } from '../utils/surnameInherit';

interface EditableRow extends BatchChildRow {
  key: string;
}

interface QuickBatchAddModalProps {
  isOpen: boolean;
  people: Person[];
  initialParentId?: string | null;
  onClose: () => void;
  onSubmit: (payload: {
    rows: BatchChildRow[];
    fatherId: string | null;
    motherId: string | null;
    linkParentsAsSpouses: boolean;
    surname?: string;
  }) => void;
}

function makeEmptyRow(idx: number): EditableRow {
  return {
    key: `row_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    fullName: '',
    gender: 'male',
    birthDate: '',
  };
}

export const QuickBatchAddModal: React.FC<QuickBatchAddModalProps> = ({
  isOpen,
  people,
  initialParentId = null,
  onClose,
  onSubmit,
}) => {
  const [fatherId, setFatherId] = useState<string | null>(null);
  const [motherId, setMotherId] = useState<string | null>(null);
  const [linkParentsAsSpouses, setLinkParentsAsSpouses] = useState(true);
  const [rows, setRows] = useState<EditableRow[]>(() => [
    makeEmptyRow(0),
    makeEmptyRow(1),
    makeEmptyRow(2),
  ]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [surname, setSurname] = useState('');
  const [autoSurname, setAutoSurname] = useState<string | null>(null);

  const applyFather = (val: string | null) => {
    setFatherId(val);
    const fl = resolveFatherLastName(val ?? undefined, people);
    if (fl && shouldAutoFillLastName(surname, autoSurname)) {
      setSurname(fl);
      setAutoSurname(fl);
    }
  };

  const maleCandidates = useMemo(
    () => people.filter((p) => p.gender === 'male'),
    [people]
  );
  const femaleCandidates = useMemo(
    () => people.filter((p) => p.gender === 'female'),
    [people]
  );

  // Reset form when opening
  useEffect(() => {
    if (!isOpen) return;
    let nextFather: string | null = null;
    let nextMother: string | null = null;

    if (initialParentId) {
      const parent = people.find((p) => p.id === initialParentId);
      if (parent) {
        if (parent.gender === 'male') {
          nextFather = parent.id;
          const femaleSpouses = parent.spouseIds
            .map((sid) => people.find((p) => p.id === sid))
            .filter((p): p is Person => Boolean(p && p.gender === 'female'));
          if (femaleSpouses.length === 1) {
            nextMother = femaleSpouses[0].id;
          }
        } else {
          nextMother = parent.id;
          const maleSpouses = parent.spouseIds
            .map((sid) => people.find((p) => p.id === sid))
            .filter((p): p is Person => Boolean(p && p.gender === 'male'));
          if (maleSpouses.length === 1) {
            nextFather = maleSpouses[0].id;
          }
        }
      }
    }

    setFatherId(nextFather);
    const initialSurname = resolveFatherLastName(nextFather ?? undefined, people);
    setSurname(initialSurname);
    setAutoSurname(initialSurname || null);
    setMotherId(nextMother);
    setLinkParentsAsSpouses(true);
    setRows([makeEmptyRow(0), makeEmptyRow(1), makeEmptyRow(2)]);
    setValidationError(null);
    // Intentionally reset only when modal opens or initialParentId changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialParentId]);

  const parentsAlreadySpouses = useMemo(() => {
    if (!fatherId || !motherId) return false;
    const father = people.find((p) => p.id === fatherId);
    return Boolean(father?.spouseIds.includes(motherId));
  }, [fatherId, motherId, people]);

  const readyCount = useMemo(
    () => rows.filter((r) => r.fullName.trim().length > 0).length,
    [rows]
  );

  if (!isOpen) return null;

  const updateRow = (key: string, patch: Partial<BatchChildRow>) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    if (validationError) setValidationError(null);
  };

  const addRow = () => {
    setRows((prev) => [...prev, makeEmptyRow(prev.length)]);
  };

  const removeRow = (key: string) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        return [{ ...prev[0], fullName: '', birthDate: '' }];
      }
      return prev.filter((r) => r.key !== key);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: BatchChildRow[] = rows
      .map((r) => ({
        fullName: r.fullName.trim(),
        gender: r.gender,
        birthDate: r.birthDate?.trim() || undefined,
      }))
      .filter((r) => r.fullName.length > 0);

    if (cleaned.length === 0) {
      setValidationError('لطفاً حداقل نام یک عضو را وارد کنید.');
      return;
    }

    onSubmit({
      rows: cleaned,
      fatherId,
      motherId,
      linkParentsAsSpouses,
      surname: surname.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-2xl max-h-[92dvh] bg-ivory-50 dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl border border-ivory-300 dark:border-stone-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-ivory-300 dark:border-stone-800 bg-white/80 dark:bg-stone-900/90">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100 truncate">
                افزودن گروهی فرزندان
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                چند فرزند (خواهر و برادر) را یکجا و سریع ثبت کنید
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-2 rounded-xl text-stone-500 hover:bg-ivory-200 dark:hover:bg-stone-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {/* Parents selection (optional) */}
          <div className="p-3.5 rounded-2xl bg-white dark:bg-stone-950/60 border border-ivory-300 dark:border-stone-800 space-y-3">
            <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
              انتخاب والدین (اختیاری — با تایپ ۳ حرف جستجو کنید)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">پدر</label>
                <PersonSearchSelect
                  mode="single"
                  allPeople={people}
                  candidates={maleCandidates}
                  value={fatherId ?? ''}
                  onChange={(val) => applyFather(val || null)}
                  placeholder="جستجوی نام پدر (حداقل ۳ حرف)..."
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">مادر</label>
                <PersonSearchSelect
                  mode="single"
                  allPeople={people}
                  candidates={femaleCandidates}
                  value={motherId ?? ''}
                  onChange={(val) => setMotherId(val || null)}
                  placeholder="جستجوی نام مادر (حداقل ۳ حرف)..."
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="flex flex-wrap items-center gap-2 text-xs font-bold text-stone-700 dark:text-stone-300">
                نام خانوادگی فرزندان
                {autoSurname && surname.trim() === autoSurname && (
                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">تکمیل خودکار از نام خانوادگی پدر</span>
                )}
              </label>
              <input
                type="text"
                value={surname}
                onChange={(e) => setSurname(e.target.value)}
                placeholder="مثلاً: ملازهی"
                className="w-full px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
            </div>

            {fatherId && motherId && !parentsAlreadySpouses && (
              <label className="flex items-center gap-2 pt-1 text-xs text-stone-700 dark:text-stone-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={linkParentsAsSpouses}
                  onChange={(e) => setLinkParentsAsSpouses(e.target.checked)}
                  className="rounded border-ivory-300 text-emerald-700 focus:ring-emerald-700"
                />
                <span>پدر و مادر انتخاب‌شده به‌عنوان همسر یکدیگر هم ثبت شوند</span>
              </label>
            )}
          </div>

          {/* Dynamic children rows */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-stone-700 dark:text-stone-300">
                فهرست فرزندان ({toPersianDigits(rows.length)} سطر)
              </span>
              <span className="text-[11px] text-stone-500 dark:text-stone-400">
                سطرهای خالی نادیده گرفته می‌شوند
              </span>
            </div>

            <div className="space-y-2">
              {rows.map((row, index) => (
                <div
                  key={row.key}
                  className="p-2.5 rounded-2xl bg-white dark:bg-stone-950/60 border border-ivory-300 dark:border-stone-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-ivory-200 dark:bg-stone-800 text-[11px] font-bold text-stone-600 dark:text-stone-300 flex items-center justify-center shrink-0">
                      {toPersianDigits(index + 1)}
                    </span>
                    <input
                      type="text"
                      value={row.fullName}
                      onChange={(e) => updateRow(row.key, { fullName: e.target.value })}
                      placeholder="نام فرزند..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-900 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                    />
                  </div>

                  <div className="flex items-center gap-2 justify-between sm:justify-end">
                    {/* Compact gender toggle */}
                    <div className="inline-flex rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-100 dark:bg-stone-900 p-0.5 shrink-0">
                      {(['male', 'female'] as Gender[]).map((g) => {
                        const active = row.gender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => updateRow(row.key, { gender: g })}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                              active
                                ? g === 'male'
                                  ? 'bg-emerald-800 text-white'
                                  : 'bg-rose-700 text-white'
                                : 'text-stone-600 dark:text-stone-400'
                            }`}
                          >
                            {g === 'male' ? 'مرد' : 'زن'}
                          </button>
                        );
                      })}
                    </div>

                    {/* Optional birth year */}
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={row.birthDate ?? ''}
                      onChange={(e) => updateRow(row.key, { birthDate: e.target.value })}
                      placeholder="سال تولد"
                      className="w-24 px-2.5 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-900 text-xs text-center text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                    />

                    {/* Remove row */}
                    <button
                      type="button"
                      onClick={() => removeRow(row.key)}
                      title="حذف سطر"
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addRow}
              className="w-full py-2.5 rounded-2xl border border-dashed border-emerald-700/50 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Plus className="w-4 h-4" />
              + افزودن سطر جدید
            </button>
          </div>

          {validationError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-700 dark:text-rose-300">
              {validationError}
            </div>
          )}
        </div>

        {/* Sticky bottom submit footer */}
        <div className="shrink-0 border-t border-ivory-300 dark:border-stone-800 bg-ivory-50/95 dark:bg-stone-900/95 px-4 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-stone-600 dark:text-stone-300">
            {readyCount > 0
              ? `${toPersianDigits(readyCount)} عضو آماده ثبت`
              : 'هنوز نامی وارد نشده'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-ivory-200 dark:hover:bg-stone-800"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
            >
              ثبت {readyCount > 0 ? `(${toPersianDigits(readyCount)} نفر)` : 'همه'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
