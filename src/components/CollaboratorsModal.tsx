import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Check,
  Copy,
  GitBranch,
  Link2,
  Loader2,
  Mail,
  Share2,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CollaboratorRole, FamilyProject, ProjectCollaborator } from '../types/family';
import {
  createProjectInvite,
  ensureProjectSyncedToCloud,
  fetchProjectCollaborators,
  revokeCollaborator,
  translateInviteError,
  updateCollaboratorRole,
} from '../utils/cloudSync';
import {
  buildInviteUrl,
  INVITABLE_ROLES,
  ROLE_META,
} from '../utils/permissions';
import { toPersianDigits } from '../utils/persian';

interface CollaboratorsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  project: FamilyProject;
  onProjectCloudIdResolved?: (localId: string, cloudId: string) => void;
  onOpenAuth: () => void;
}

export const CollaboratorsModal: React.FC<CollaboratorsModalProps> = ({
  isOpen,
  onClose,
  user,
  project,
  onProjectCloudIdResolved,
  onOpenAuth,
}) => {
  const [collaborators, setCollaborators] = useState<ProjectCollaborator[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cloudId, setCloudId] = useState<string | null>(project.cloudId ?? null);

  // Invite form state
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<CollaboratorRole>('narrator');
  const [branchRootId, setBranchRootId] = useState<string>('');
  const [note, setNote] = useState('');

  // Freshly created invite highlight
  const [createdInvite, setCreatedInvite] = useState<ProjectCollaborator | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const accessRole = project.accessRole ?? 'owner';
  const isOwner = accessRole === 'owner';

  const peopleById = useMemo(
    () => new Map(project.people.map((p) => [p.id, p])),
    [project.people]
  );

  const loadCollaborators = useCallback(async () => {
    if (!user || !isOwner) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const resolvedCloudId =
        project.cloudId || (await ensureProjectSyncedToCloud(user.id, project));
      setCloudId(resolvedCloudId);
      if (!project.cloudId && onProjectCloudIdResolved) {
        onProjectCloudIdResolved(project.id, resolvedCloudId);
      }
      const list = await fetchProjectCollaborators(resolvedCloudId);
      setCollaborators(list);
    } catch (err) {
      setErrorMsg(translateInviteError(err instanceof Error ? err.message : ''));
    } finally {
      setLoading(false);
    }
  }, [user, isOwner, project, onProjectCloudIdResolved]);

  useEffect(() => {
    if (!isOpen) return;
    setCreatedInvite(null);
    setErrorMsg(null);
    setCloudId(project.cloudId ?? null);
    if (user && isOwner) {
      void loadCollaborators();
    }
  }, [isOpen, user, isOwner, project.id, loadCollaborators]);

  if (!isOpen) return null;

  const handleCopyLink = async (token: string, idKey: string) => {
    const url = buildInviteUrl(token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(idKey);
      window.setTimeout(() => setCopiedId((prev) => (prev === idKey ? null : prev)), 2500);
    } catch {
      window.prompt('لینک دعوت را کپی کنید:', url);
    }
  };

  const handleShareLink = async (invite: ProjectCollaborator) => {
    const url = buildInviteUrl(invite.inviteToken);
    const roleLabel = ROLE_META[invite.role].label;
    const shareText = `دعوت به همکاری در شجره‌نامه «${project.name}» با نقش ${roleLabel}${
      invite.note ? ` — ${invite.note}` : ''
    }`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `دعوت به شجره‌نامه ${project.name}`,
          text: shareText,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard copy if user cancels or share fails
      }
    }
    await handleCopyLink(invite.inviteToken, invite.id);
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isOwner) return;

    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('فرمت ایمیل واردشده صحیح نیست. یا ایمیل معتبر وارد کنید یا آن را خالی بگذارید.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const targetCloudId = cloudId || (await ensureProjectSyncedToCloud(user.id, project));
      setCloudId(targetCloudId);
      const created = await createProjectInvite({
        cloudProjectId: targetCloudId,
        ownerId: user.id,
        projectName: project.name,
        invitedEmail: trimmedEmail,
        role,
        branchRootId: role === 'viewer' ? null : branchRootId || null,
        note,
      });

      setCollaborators((prev) => [created, ...prev]);
      setCreatedInvite(created);
      setEmail('');
      setNote('');
    } catch (err) {
      setErrorMsg(translateInviteError(err instanceof Error ? err.message : ''));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (collab: ProjectCollaborator, nextRole: CollaboratorRole) => {
    setErrorMsg(null);
    try {
      const nextBranch = nextRole === 'viewer' ? null : collab.branchRootId;
      await updateCollaboratorRole(collab.id, nextRole, nextBranch);
      setCollaborators((prev) =>
        prev.map((c) =>
          c.id === collab.id ? { ...c, role: nextRole, branchRootId: nextBranch } : c
        )
      );
    } catch (err) {
      setErrorMsg(translateInviteError(err instanceof Error ? err.message : ''));
    }
  };

  const handleRevoke = async (collab: ProjectCollaborator) => {
    const label = collab.invitedEmail || 'این لینک دعوت';
    if (!window.confirm(`دسترسی «${label}» لغو شود؟`)) return;
    setErrorMsg(null);
    try {
      await revokeCollaborator(collab.id);
      setCollaborators((prev) => prev.filter((c) => c.id !== collab.id));
      if (createdInvite?.id === collab.id) setCreatedInvite(null);
    } catch (err) {
      setErrorMsg(translateInviteError(err instanceof Error ? err.message : ''));
    }
  };

  const myBranchPerson = project.branchRootId ? peopleById.get(project.branchRootId) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain touch-pan-y bg-ivory-50 dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl border border-ivory-300 dark:border-stone-800 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-ivory-50/95 dark:bg-stone-900/95 backdrop-blur-md border-b border-ivory-300 dark:border-stone-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-800 text-gold-400 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-emerald-950 dark:text-ivory-100">
                دعوت راوی‌ها و سطح دسترسی
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 truncate max-w-[240px] sm:max-w-sm">
                شجره‌نامه: {project.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-500 hover:bg-ivory-200 dark:hover:bg-stone-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {!user ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-800 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <Shield className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-stone-800 dark:text-stone-100">
                ابتدا وارد حساب ابری شوید
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-md mx-auto">
                برای ارسال دعوت‌نامه به راوی‌ها و اعضای خانواده و تنظیم سطح دسترسی (بیننده، راوی
                خاطرات یا ویرایشگر)، ابتدا با ایمیل وارد شوید تا شجره‌نامه به‌صورت امن روی سرور
                ابری همگام‌سازی شود.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAuth();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold"
              >
                <Mail className="w-4 h-4" />
                ورود / ثبت‌نام با ایمیل
              </button>
            </div>
          ) : !isOwner ? (
            <div className="p-5 rounded-2xl bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-800 space-y-3">
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${ROLE_META[accessRole].badgeClass}`}
                >
                  نقش شما: {ROLE_META[accessRole].label}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                {ROLE_META[accessRole].description}
              </p>
              {myBranchPerson && (
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-3 py-2 rounded-xl">
                  <GitBranch className="w-4 h-4 shrink-0" />
                  <span>محدوده ویرایش شما: شاخه {myBranchPerson.fullName} و فرزندانش</span>
                </div>
              )}
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                فقط مدیر اصلی شجره‌نامه می‌تواند راوی جدید دعوت کند یا سطح دسترسی‌ها را تغییر دهد.
              </p>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                  {errorMsg}
                </div>
              )}

              {/* Newly created invite share banner */}
              {createdInvite && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-bold text-sm">
                      <Check className="w-4 h-4" />
                      دعوت‌نامه ساخته شد! لینک را برای عضو خانواده بفرستید:
                    </div>
                  </div>
                  <div
                    className="px-3 py-2 rounded-xl bg-white/90 dark:bg-stone-900 border border-emerald-200 dark:border-emerald-800 text-[11px] text-stone-600 dark:text-stone-300 font-mono truncate"
                    dir="ltr"
                  >
                    {buildInviteUrl(createdInvite.inviteToken)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(createdInvite.inviteToken, 'created')}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold"
                    >
                      {copiedId === 'created' ? (
                        <>
                          <Check className="w-4 h-4" />
                          کپی شد!
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          کپی لینک دعوت (واتساپ / تلگرام)
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShareLink(createdInvite)}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-stone-800 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs font-bold"
                    >
                      <Share2 className="w-4 h-4" />
                      اشتراک‌گذاری سریع
                    </button>
                  </div>
                </div>
              )}

              {/* Invite Form */}
              <form
                onSubmit={handleCreateInvite}
                className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-800 space-y-4"
              >
                <div className="flex items-center gap-2 font-bold text-sm text-emerald-900 dark:text-emerald-300">
                  <UserPlus className="w-4 h-4" />
                  دعوت عضو یا راوی جدید
                </div>

                {/* Email input */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
                    ایمیل دعوت‌شونده (اختیاری)
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="example@gmail.com — یا خالی بگذارید برای لینک آزاد"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-900 text-left"
                  />
                  <p className="text-[11px] text-stone-500 dark:text-stone-400">
                    اگر ایمیل بنویسید، دعوت‌نامه فقط برای همان ایمیل باز می‌شود و داخل صفحه
                    پروژه‌های او هم نمایش داده می‌شود. اگر خالی بگذارید، یک لینک اختصاصی برای ارسال
                    در واتساپ یا تلگرام ساخته می‌شود.
                  </p>
                </div>

                {/* Role picker */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
                    نقش و سطح اختیارات
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {INVITABLE_ROLES.map((r) => {
                      const meta = ROLE_META[r];
                      const active = role === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRole(r)}
                          className={`p-3 rounded-xl border text-right transition-all ${
                            active
                              ? 'border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/50 ring-1 ring-emerald-700'
                              : 'border-ivory-300 dark:border-stone-700 bg-ivory-50/60 dark:bg-stone-900 hover:border-emerald-400'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-stone-900 dark:text-stone-100">
                            {meta.label}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                            {meta.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional branch scope */}
                {role !== 'viewer' && (
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-stone-700 dark:text-stone-300">
                      <GitBranch className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      محدود به شاخه خاص (اختیاری)
                    </label>
                    <select
                      value={branchRootId}
                      onChange={(e) => setBranchRootId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-900"
                    >
                      <option value="">کل شجره‌نامه (بدون محدودیت شاخه)</option>
                      {project.people.map((person) => (
                        <option key={person.id} value={person.id}>
                          شاخه {person.fullName} و فرزندانش
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Optional note */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300">
                    پیام کوتاه برای راوی (اختیاری)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="مثلاً: لطفاً خاطرات و عکس‌های قدیمی پدربزرگ را اضافه کنید"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-sm font-bold"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Link2 className="w-4 h-4" />
                  )}
                  ساخت دعوت‌نامه و دریافت لینک
                </button>
              </form>

              {/* Collaborators List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-stone-800 dark:text-stone-100">
                    اعضا و دعوت‌نامه‌های فعال ({toPersianDigits(collaborators.length)})
                  </h3>
                  {loading && <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />}
                </div>

                {!loading && collaborators.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-white/70 dark:bg-stone-950/60 border border-dashed border-ivory-300 dark:border-stone-800 text-center text-xs text-stone-500 dark:text-stone-400">
                    هنوز راوی یا همکاری دعوت نکرده‌اید. از فرم بالا اولین دعوت‌نامه را بسازید.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {collaborators.map((collab) => {
                      const branchPerson = collab.branchRootId
                        ? peopleById.get(collab.branchRootId)
                        : null;
                      return (
                        <div
                          key={collab.id}
                          className="p-3.5 rounded-2xl bg-white dark:bg-stone-950 border border-ivory-300 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate"
                                dir={collab.invitedEmail ? 'ltr' : 'rtl'}
                              >
                                {collab.invitedEmail || 'لینک دعوت آزاد'}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                  collab.status === 'accepted'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                }`}
                              >
                                {collab.status === 'accepted' ? 'عضو شده' : 'در انتظار پذیرش'}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                              {branchPerson ? (
                                <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300 font-semibold">
                                  <GitBranch className="w-3 h-3" />
                                  شاخه {branchPerson.fullName}
                                </span>
                              ) : (
                                <span>کل شجره‌نامه</span>
                              )}
                              {collab.note && <span>• {collab.note}</span>}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <select
                              aria-label="تغییر نقش"
                              value={collab.role}
                              onChange={(e) =>
                                handleRoleChange(collab, e.target.value as CollaboratorRole)
                              }
                              className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-900"
                            >
                              {INVITABLE_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_META[r].shortLabel}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => handleCopyLink(collab.inviteToken, collab.id)}
                              title="کپی لینک دعوت"
                              className="px-2.5 py-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-900 hover:bg-ivory-200 dark:hover:bg-stone-800 text-xs font-bold flex items-center gap-1"
                            >
                              {copiedId === collab.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span className="hidden sm:inline">لینک</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleShareLink(collab)}
                              title="اشتراک‌گذاری"
                              className="p-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-900 hover:bg-ivory-200 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRevoke(collab)}
                              title="لغو دسترسی"
                              className="p-1.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
