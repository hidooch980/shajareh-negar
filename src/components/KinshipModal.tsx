import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, GitBranch, Sparkles, X } from 'lucide-react';
import { Person } from '../types/family';
import { calculateKinship } from '../utils/kinship';
import { findKinshipTreePath, KinshipTreePath } from '../utils/kinshipPath';
import { persianCompare } from '../utils/persian';
import { PersonSearchSelect } from './PersonSearchSelect';

interface KinshipModalProps {
  isOpen: boolean;
  people: Person[];
  initialPersonAId?: string | null;
  onClose: () => void;
  onHighlightPath: (path: KinshipTreePath) => void;
}

export const KinshipModal: React.FC<KinshipModalProps> = ({
  isOpen,
  people,
  initialPersonAId,
  onClose,
  onHighlightPath,
}) => {
  const sorted = useMemo(
    () => [...people].sort((a, b) => persianCompare(a.fullName, b.fullName)),
    [people]
  );

  const [personAId, setPersonAId] = useState<string>('');
  const [personBId, setPersonBId] = useState<string>('');

  useEffect(() => {
    if (!isOpen) return;
    const first =
      initialPersonAId && sorted.some((p) => p.id === initialPersonAId)
        ? initialPersonAId
        : sorted[0]?.id ?? '';
    const second = sorted.find((p) => p.id !== first)?.id ?? first;
    setPersonAId(first);
    setPersonBId(second);
  }, [isOpen, initialPersonAId, sorted]);

  const result = useMemo(() => {
    if (!personAId || !personBId) return null;
    return calculateKinship(people, personAId, personBId);
  }, [people, personAId, personBId]);

  const personMap = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[90dvh] bg-ivory-50 dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-ivory-300 dark:border-stone-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-ivory-300 dark:border-stone-800 flex items-center justify-between bg-white dark:bg-stone-950">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-400 flex items-center justify-center">
              <GitBranch className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-emerald-950 dark:text-ivory-100">
                محاسبه‌گر نسبت فامیلی
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                نسبت دقیق دو عضو خاندان را پیدا کنید
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-ivory-100 dark:hover:bg-stone-800 text-stone-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 p-5 space-y-4 overflow-y-auto overscroll-contain touch-pan-y">
          {people.length < 2 ? (
            <p className="text-sm text-center text-stone-500 py-8">
              برای محاسبه نسبت فامیلی حداقل دو عضو در شجره‌نامه لازم است.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    نفر اول (از دید این شخص):
                  </label>
                  <PersonSearchSelect mode="single" value={personAId} onChange={setPersonAId} candidates={sorted} allPeople={people} placeholder="حداقل ۳ حرف از نام را بنویسید..." />
                </div>

                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      const prevA = personAId;
                      setPersonAId(personBId);
                      setPersonBId(prevA);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-ivory-200/80 dark:bg-stone-800 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-ivory-300/70"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    جابه‌جایی دو نفر
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    نفر دوم (چه نسبتی با نفر اول دارد؟):
                  </label>
                  <PersonSearchSelect mode="single" value={personBId} onChange={setPersonBId} candidates={sorted} allPeople={people} placeholder="حداقل ۳ حرف از نام را بنویسید..." />
                </div>
              </div>

              {result && (
                <div
                  className={`p-4 rounded-2xl border ${
                    result.connected
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                      : 'bg-stone-100 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Sparkles className="w-4 h-4 text-gold-600 shrink-0" />
                    <span className="text-lg font-black text-emerald-950 dark:text-emerald-300">
                      {result.label}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-200 leading-relaxed">
                    {result.description}
                  </p>

                  {result.connected && result.pathIds.length > 1 && (
                    <div className="mt-3 pt-3 border-t border-emerald-200/70 dark:border-emerald-800/70">
                      <p className="text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-2">
                        زنجیره پیوند:
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {result.pathIds.map((id, idx) => (
                          <React.Fragment key={id}>
                            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-700 text-xs font-semibold text-stone-800 dark:text-stone-100">
                              {personMap.get(id)?.fullName}
                            </span>
                            {idx < result.pathIds.length - 1 && (
                              <span className="text-gold-600 font-bold text-xs">←</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const treePath = findKinshipTreePath(people, personAId, personBId);
                          if (treePath) {
                            onHighlightPath(treePath);
                            onClose();
                          }
                        }}
                        className="mt-4 w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors flex items-center justify-center gap-2"
                      >
                        <GitBranch className="w-4 h-4" />
                        نمایش مسیر روی درخت
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
