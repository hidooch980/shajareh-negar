import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Cloud,
  History,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import { FamilyProject, ProjectAccessRole } from '../types/family';
import {
  ACTION_TYPE_META,
  ActivityActionType,
  fetchProjectActivityLog,
  formatActivityTimestamp,
  ProjectActivityEntry,
} from '../utils/auditLog';
import { ROLE_META } from '../utils/permissions';
import { toPersianDigits } from '../utils/persian';

interface ActivityLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: FamilyProject;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  onRestoreSnapshot: (entry: ProjectActivityEntry) => Promise<void>;
}

export const ActivityLogModal: React.FC<ActivityLogModalProps> = ({
  isOpen,
  onClose,
  project,
  isSignedIn,
  onOpenAuth,
  onRestoreSnapshot,
}) => {
  const [entries, setEntries] = useState<ProjectActivityEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isOwner = (project.accessRole ?? 'owner') === 'owner';

  const loadLog = useCallback(async () => {
    if (!project.cloudId || !isSignedIn) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchProjectActivityLog(project.cloudId, 50);
      setEntries(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت گزارش تغییرات.');
    } finally {
      setLoading(false);
    }
  }, [project.cloudId, isSignedIn]);

  useEffect(() => {
    if (isOpen) {
      setConfirmRestoreId(null);
      setSuccessMsg(null);
      void loadLog();
    }
  }, [isOpen, loadLog]);

  if (!isOpen) return null;

  const handleRestore = async (entry: ProjectActivityEntry) => {
    if (!entry.snapshot) return;
    setRestoringId(entry.id);
    setError(null);
    try {
      await onRestoreSnapshot(entry);
      setConfirmRestoreId(null);
      setSuccessMsg('شجره‌نامه با موفقیت به نسخه انتخاب‌شده بازگردانی شد.');
      await loadLog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بازگردانی نسخه.');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-3xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-ivory-200 dark:border-stone-800 bg-ivory-50/70 dark:bg-stone-950/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-800/10 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-stone-900 dark:text-stone-100 truncate">
                تاریخچه تغییرات و گزارش راوی‌ها
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                پروژه: {project.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isSignedIn && project.cloudId && (
              <button
                type="button"
                onClick={() => void loadLog()}
                disabled={loading}
                title="بروزرسانی فهرست"
                className="w-9 h-9 rounded-xl flex items-center justify-center border border-ivory-300 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-ivory-100 dark:hover:bg-stone-800"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-500 hover:bg-ivory-200/70 dark:hover:bg-stone-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-5 space-y-3">
          {!isSignedIn ? (
            <div className="rounded-2xl border border-ivory-300 dark:border-stone-800 bg-ivory-50 dark:bg-stone-950 p-6 text-center space-y-3">
              <Cloud className="w-10 h-10 mx-auto text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                برای مشاهده گزارش تغییرات وارد حساب ابری شوید
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed max-w-md mx-auto">
                تاریخچه فعالیت راوی‌ها و ویرایشگرها به همراه امکان بازگردانی تک‌کلیکی نسخه‌ها برای پروژه‌های همگام‌سازی‌شده با ابر فعال است.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold"
              >
                ورود به حساب ابری
              </button>
            </div>
          ) : !project.cloudId ? (
            <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-5 text-center space-y-2">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                این پروژه هنوز روی فضای ابری همگام‌سازی نشده است.
              </p>
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                پس از اولین همگام‌سازی خودکار یا زدن دکمه «همگام‌سازی» در بخش پروژه‌ها، تمام تغییرات اعضای تیم در اینجا ثبت خواهد شد.
              </p>
            </div>
          ) : (
            <>
              {error && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              {loading && entries.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-stone-500">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                  <span className="text-xs">در حال بارگذاری تاریخچه تغییرات...</span>
                </div>
              ) : entries.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Clock className="w-9 h-9 mx-auto text-stone-400" />
                  <p className="text-xs font-bold text-stone-600 dark:text-stone-300">
                    هنوز هیچ تغییری در تاریخچه این پروژه ثبت نشده است.
                  </p>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    از این پس هر افزودن عضو، ویرایش زندگی‌نامه، خاطره صوتی یا تغییر کتاب به‌صورت خودکار اینجا ثبت می‌شود.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {entries.map((entry) => {
                    const actionMeta =
                      ACTION_TYPE_META[entry.actionType as ActivityActionType] ?? {
                        label: entry.actionType,
                        badgeClass: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-200',
                      };
                    const roleKey = (entry.actorRole in ROLE_META
                      ? entry.actorRole
                      : 'owner') as ProjectAccessRole;
                    const roleLabel = ROLE_META[roleKey].shortLabel;

                    return (
                      <div
                        key={entry.id}
                        className="rounded-2xl border border-ivory-300 dark:border-stone-800 bg-ivory-50/50 dark:bg-stone-950/60 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${actionMeta.badgeClass}`}
                              >
                                {actionMeta.label}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-800/10 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-300">
                                {roleLabel}
                              </span>
                              <span
                                className="text-[11px] text-stone-500 dark:text-stone-400 font-medium"
                                dir="ltr"
                              >
                                {entry.actorEmail}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-stone-800 dark:text-stone-100">
                              {entry.summary}
                            </p>
                          </div>

                          <div className="text-[11px] text-stone-500 dark:text-stone-400 shrink-0">
                            {formatActivityTimestamp(entry.createdAt)}
                          </div>
                        </div>

                        {isOwner && entry.snapshot && (
                          <div className="pt-2 border-t border-ivory-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-stone-500 dark:text-stone-400">
                              نسخه ذخیره‌شده شامل {toPersianDigits(entry.snapshot.people.length)} عضو
                            </span>

                            {confirmRestoreId === entry.id ? (
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                                  بازگردانی شود؟
                                </span>
                                <button
                                  type="button"
                                  disabled={restoringId === entry.id}
                                  onClick={() => void handleRestore(entry)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold disabled:opacity-50"
                                >
                                  {restoringId === entry.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <RotateCcw className="w-3 h-3" />
                                  )}
                                  تأیید بازگردانی
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRestoreId(null)}
                                  className="px-2 py-1 rounded-lg text-[11px] text-stone-500 hover:bg-ivory-200 dark:hover:bg-stone-800"
                                >
                                  انصراف
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRestoreId(entry.id)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[11px] font-bold transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                بازگردانی به این نسخه
                              </button>
                            )}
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
      </div>
    </div>
  );
};
