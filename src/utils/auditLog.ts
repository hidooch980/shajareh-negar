import { supabase } from '../lib/supabase';
import { FamilyProject, ProjectAccessRole } from '../types/family';
import { toPersianDigits } from './persian';
import { validateProjectPayload } from './storage';

export type ActivityActionType =
  | 'member_added'
  | 'member_updated'
  | 'member_deleted'
  | 'bio_updated'
  | 'gallery_added'
  | 'voice_added'
  | 'book_updated'
  | 'snapshot_restored';

export interface ProjectActivityEntry {
  id: string;
  projectId: string;
  actorUserId: string | null;
  actorEmail: string;
  actorRole: ProjectAccessRole | string;
  actionType: ActivityActionType | string;
  summary: string;
  snapshot: FamilyProject | null;
  createdAt: string;
}

export const ACTION_TYPE_META: Record<
  ActivityActionType,
  { label: string; badgeClass: string }
> = {
  member_added: {
    label: 'عضو جدید',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  },
  member_updated: {
    label: 'ویرایش عضو',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
  },
  member_deleted: {
    label: 'حذف عضو',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200',
  },
  bio_updated: {
    label: 'خاطره و عکس',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
  },
  gallery_added: {
    label: 'گالری عکس',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-200',
  },
  voice_added: {
    label: 'خاطره صوتی',
    badgeClass: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200',
  },
  book_updated: {
    label: 'تنظیمات کتاب',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200',
  },
  snapshot_restored: {
    label: 'بازگردانی نسخه',
    badgeClass: 'bg-gold-500/20 text-gold-700 dark:text-gold-300',
  },
};

export function buildActivitySummary(actionType: ActivityActionType, detail?: string): string {
  const clean = detail?.trim();
  switch (actionType) {
    case 'member_added':
      return clean ? `افزودن عضو جدید: ${clean}` : 'افزودن عضو جدید به شجره‌نامه';
    case 'member_updated':
      return clean ? `ویرایش مشخصات: ${clean}` : 'ویرایش مشخصات یکی از اعضا';
    case 'member_deleted':
      return clean ? `حذف عضو: ${clean}` : 'حذف عضو از شجره‌نامه';
    case 'bio_updated':
      return clean ? `ثبت یا ویرایش زندگی‌نامه و عکس: ${clean}` : 'به‌روزرسانی زندگی‌نامه و تصویر';
    case 'gallery_added':
      return clean ? `افزودن تصویر به گالری: ${clean}` : 'افزودن تصویر جدید به گالری خاندان';
    case 'voice_added':
      return clean ? `ثبت خاطره صوتی برای ${clean}` : 'ثبت خاطره صوتی جدید';
    case 'book_updated':
      return clean ? `به‌روزرسانی تنظیمات کتاب: ${clean}` : 'به‌روزرسانی طراحی و تنظیمات کتاب';
    case 'snapshot_restored':
      return clean ? `بازگردانی شجره‌نامه به نسخه: ${clean}` : 'بازگردانی پروژه به نسخه پیشین';
  }
}

export function formatActivityTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return toPersianDigits(d.toLocaleString());
  }
}

interface ActivityRow {
  id: string;
  project_id: string;
  actor_user_id: string | null;
  actor_email: string;
  actor_role: string;
  action_type: string;
  summary: string;
  snapshot: unknown;
  created_at: string;
}

export async function logProjectActivity(params: {
  project: FamilyProject;
  userId: string;
  userEmail: string;
  actionType: ActivityActionType;
  summary: string;
  includeSnapshot?: boolean;
}): Promise<void> {
  const { project, userId, userEmail, actionType, summary, includeSnapshot = true } = params;
  if (!project.cloudId) return;

  const actorRole: ProjectAccessRole = project.accessRole ?? 'owner';
  const snapshotPayload = includeSnapshot
    ? {
        id: project.id,
        name: project.name,
        description: project.description,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        people: project.people,
        gallery: project.gallery,
        bookSettings: project.bookSettings,
      }
    : null;

  const { error } = await supabase.from('project_activity_log').insert({
    project_id: project.cloudId,
    actor_user_id: userId,
    actor_email: userEmail.toLowerCase(),
    actor_role: actorRole,
    action_type: actionType,
    summary,
    snapshot: snapshotPayload,
  });

  if (error) {
    // Non-fatal: do not interrupt editing UX if audit log insert fails
    console.warn('Activity log insert skipped:', error.message);
  }
}

export async function fetchProjectActivityLog(
  cloudProjectId: string,
  limit = 40
): Promise<ProjectActivityEntry[]> {
  const { data, error } = await supabase
    .from('project_activity_log')
    .select(
      'id, project_id, actor_user_id, actor_email, actor_role, action_type, summary, snapshot, created_at'
    )
    .eq('project_id', cloudProjectId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;

  const rows = (data ?? []) as ActivityRow[];
  return rows.map((row) => ({
    id: row.id,
    projectId: row.project_id,
    actorUserId: row.actor_user_id,
    actorEmail: row.actor_email,
    actorRole: row.actor_role,
    actionType: row.action_type,
    summary: row.summary,
    snapshot: row.snapshot ? validateProjectPayload(row.snapshot) : null,
    createdAt: row.created_at,
  }));
}
