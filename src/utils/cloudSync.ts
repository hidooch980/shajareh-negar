import { supabase } from '../lib/supabase';
import {
  CollaboratorRole,
  FamilyProject,
  InviteStatus,
  ProjectAccessRole,
  ProjectCollaborator,
} from '../types/family';
import { validateProjectPayload } from './storage';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  isValid: boolean;
  hints: string[];
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const hints: string[] = [];
  const hasMinLength = password.length >= 8;
  const hasLetter = /[a-zA-Z؀-ۿ]/.test(password);
  const hasDigit = /[0-9۰-۹]/.test(password);
  const hasUpperAndLower = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const hasSymbol = /[^a-zA-Z0-9؀-ۿ۰-۹s]/.test(password);

  if (!hasMinLength) hints.push('حداقل ۸ کاراکتر باشد');
  if (!hasLetter) hints.push('شامل حداقل یک حرف باشد');
  if (!hasDigit) hints.push('شامل حداقل یک عدد باشد');

  let rawScore = 0;
  if (password.length > 0) {
    if (hasMinLength) rawScore += 1;
    if (hasLetter && hasDigit) rawScore += 1;
    if (password.length >= 12 || hasUpperAndLower) rawScore += 1;
    if (hasSymbol && hasMinLength) rawScore += 1;
  }

  const score = Math.min(4, Math.max(0, rawScore)) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: 'خیلی ضعیف',
    1: 'ضعیف',
    2: 'متوسط',
    3: 'قوی',
    4: 'بسیار قوی',
  };

  return {
    score,
    label: labels[score],
    isValid: hasMinLength && hasLetter && hasDigit,
    hints,
  };
}

export function translateAuthError(message: string): string {
  const lower = (message || '').toLowerCase();

  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return 'ایمیل یا رمز عبور اشتباه است. لطفاً دوباره بررسی کنید.';
  }
  if (lower.includes('email not confirmed')) {
    return 'ایمیل شما هنوز تأیید نشده است. لطفاً صندوق ورودی یا پوشه هرزنامه (Spam) خود را بررسی کرده و روی لینک تأیید کلیک کنید.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'این ایمیل قبلاً ثبت‌نام شده است. لطفاً از بخش «ورود با ایمیل» وارد شوید.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak_password')) {
    return 'رمز عبور ضعیف است. رمز عبور باید حداقل ۸ کاراکتر و ترکیبی از حروف و اعداد باشد.';
  }
  if (lower.includes('new password should be different')) {
    return 'رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.';
  }
  if (lower.includes('unable to validate email') || lower.includes('invalid email')) {
    return 'فرمت آدرس ایمیل معتبر نیست. لطفاً ایمیل صحیح وارد کنید.';
  }
  if (
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('over_email_send_rate_limit')
  ) {
    return 'تعداد درخواست‌ها در این بازه زیاد بوده است. لطفاً کمی صبر کنید و دوباره تلاش کنید.';
  }
  if (lower.includes('otp_expired') || lower.includes('expired')) {
    return 'لینک یا کد امنیتی منقضی شده است. لطفاً دوباره درخواست ارسال کنید.';
  }
  if (lower.includes('auth session missing') || lower.includes('session')) {
    return 'نشست کاربری شما منقضی شده است. لطفاً دوباره وارد حساب شوید.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('fetch')) {
    return 'ارتباط با سرور ابری برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید.';
  }
  if (lower.includes('signup is disabled')) {
    return 'ثبت‌نام جدید در حال حاضر غیرفعال است.';
  }

  return 'خطایی در ارتباط با سرویس احراز هویت رخ داد. لطفاً دوباره تلاش کنید.';
}

export function translateInviteError(message: string): string {
  const lower = (message || '').toLowerCase();
  if (lower.includes('duplicate') || lower.includes('unique')) {
    return 'این ایمیل قبلاً برای این شجره‌نامه دعوت شده است. می‌توانید نقش او را از فهرست پایین تغییر دهید.';
  }
  if (lower.includes('not found') || lower.includes('revoked')) {
    return 'این لینک دعوت معتبر نیست یا توسط مدیر شجره‌نامه لغو شده است.';
  }
  if (lower.includes('another email')) {
    return 'این دعوت‌نامه مخصوص ایمیل دیگری صادر شده است. لطفاً با همان ایمیل وارد شوید.';
  }
  if (lower.includes('already been used')) {
    return 'این لینک دعوت قبلاً توسط حساب دیگری استفاده شده است.';
  }
  if (lower.includes('authentication required')) {
    return 'برای پذیرش دعوت‌نامه ابتدا با ایمیل وارد حساب خود شوید.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'ارتباط با سرور ابری برقرار نشد. اتصال اینترنت را بررسی کنید.';
  }
  return 'خطایی در پردازش دعوت‌نامه رخ داد. لطفاً دوباره تلاش کنید.';
}

function parseTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export interface MergeResult {
  merged: FamilyProject[];
  toUpload: FamilyProject[];
}

/**
 * Merges local and cloud projects cleanly by id and updatedAt timestamp.
 * Never drops data: local-only owned projects are scheduled for upload; conflicts keep the newer updatedAt.
 * Cloud metadata (cloudId, ownerId, accessRole, branchRootId) is always preserved from cloud.
 */
export function mergeProjectsByTimestamp(
  localProjects: FamilyProject[],
  cloudProjects: FamilyProject[]
): MergeResult {
  const map = new Map<string, FamilyProject>();
  const toUpload: FamilyProject[] = [];

  for (const cp of cloudProjects) {
    map.set(cp.id, cp);
  }

  for (const lp of localProjects) {
    const existing = map.get(lp.id);
    if (!existing) {
      // Do not keep stale shared projects that were revoked on the server
      if (lp.accessRole && lp.accessRole !== 'owner') {
        continue;
      }
      map.set(lp.id, lp);
      toUpload.push(lp);
    } else {
      const localTs = parseTimestampMs(lp.updatedAt);
      const cloudTs = parseTimestampMs(existing.updatedAt);
      const role = existing.accessRole ?? 'owner';
      if (localTs > cloudTs && role !== 'viewer') {
        const mergedItem: FamilyProject = {
          ...lp,
          cloudId: existing.cloudId,
          ownerId: existing.ownerId,
          accessRole: existing.accessRole,
          branchRootId: existing.branchRootId,
        };
        map.set(lp.id, mergedItem);
        toUpload.push(mergedItem);
      }
    }
  }

  const merged = Array.from(map.values()).sort(
    (a, b) => parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt)
  );

  return { merged, toUpload };
}

interface FamilyProjectRow {
  id: string;
  user_id: string;
  local_id: string;
  name: string;
  data: unknown;
  updated_at: string;
}

interface CollaboratorRow {
  id: string;
  project_id: string;
  owner_id: string;
  project_name: string;
  invited_email: string;
  member_user_id: string | null;
  role: CollaboratorRole;
  branch_root_id: string | null;
  invite_token: string;
  status: InviteStatus;
  note: string | null;
  created_at: string;
  updated_at: string;
}

function mapCollaboratorRow(row: CollaboratorRow): ProjectCollaborator {
  return {
    id: row.id,
    projectId: row.project_id,
    ownerId: row.owner_id,
    projectName: row.project_name || '',
    invitedEmail: row.invited_email || '',
    memberUserId: row.member_user_id,
    role: row.role,
    branchRootId: row.branch_root_id,
    inviteToken: row.invite_token,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function stripCloudMeta(project: FamilyProject): FamilyProject {
  const { cloudId: _c, ownerId: _o, accessRole: _a, branchRootId: _b, ...clean } = project;
  return clean;
}

export async function fetchCloudProjects(userId: string): Promise<FamilyProject[]> {
  const [projectsRes, membershipsRes] = await Promise.all([
    supabase
      .from('family_projects')
      .select('id, user_id, local_id, name, data, updated_at')
      .order('updated_at', { ascending: false }),
    supabase
      .from('project_collaborators')
      .select('project_id, role, branch_root_id, status')
      .eq('member_user_id', userId)
      .eq('status', 'accepted'),
  ]);

  if (projectsRes.error) {
    throw new Error(projectsRes.error.message);
  }

  const membershipByProjectId = new Map<
    string,
    { role: CollaboratorRole; branchRootId: string | null }
  >();
  if (!membershipsRes.error && membershipsRes.data) {
    for (const m of membershipsRes.data as {
      project_id: string;
      role: CollaboratorRole;
      branch_root_id: string | null;
    }[]) {
      membershipByProjectId.set(m.project_id, {
        role: m.role,
        branchRootId: m.branch_root_id,
      });
    }
  }

  const rows = (projectsRes.data ?? []) as FamilyProjectRow[];
  const projects: FamilyProject[] = [];

  for (const row of rows) {
    const validated = validateProjectPayload(row.data);
    if (!validated) continue;

    const isOwner = row.user_id === userId;
    const membership = membershipByProjectId.get(row.id);
    const accessRole: ProjectAccessRole = isOwner ? 'owner' : membership?.role ?? 'viewer';

    projects.push({
      ...validated,
      id: isOwner ? row.local_id || validated.id : `shared-${row.id}`,
      name: row.name || validated.name,
      updatedAt:
        parseTimestampMs(validated.updatedAt) >= parseTimestampMs(row.updated_at)
          ? validated.updatedAt
          : row.updated_at,
      cloudId: row.id,
      ownerId: row.user_id,
      accessRole,
      branchRootId: isOwner ? null : membership?.branchRootId ?? null,
    });
  }

  return projects;
}

export async function ensureProjectSyncedToCloud(
  userId: string,
  project: FamilyProject
): Promise<string> {
  if (project.cloudId && (!project.accessRole || project.accessRole === 'owner')) {
    return project.cloudId;
  }

  const { data, error } = await supabase
    .from('family_projects')
    .upsert(
      {
        user_id: userId,
        local_id: project.id,
        name: project.name,
        data: stripCloudMeta(project),
      },
      { onConflict: 'user_id,local_id' }
    )
    .select('id')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Could not sync project to cloud');
  }

  return (data as { id: string }).id;
}

export async function upsertCloudProject(userId: string, project: FamilyProject): Promise<void> {
  await upsertCloudProjects(userId, [project]);
}

export async function upsertCloudProjects(userId: string, projects: FamilyProject[]): Promise<void> {
  if (projects.length === 0) return;

  const owned = projects.filter((p) => !p.accessRole || p.accessRole === 'owner');
  const sharedEditable = projects.filter(
    (p) => (p.accessRole === 'editor' || p.accessRole === 'narrator') && Boolean(p.cloudId)
  );

  if (owned.length > 0) {
    const payload = owned.map((project) => ({
      user_id: userId,
      local_id: project.id,
      name: project.name,
      data: stripCloudMeta(project),
    }));

    const { error } = await supabase
      .from('family_projects')
      .upsert(payload, { onConflict: 'user_id,local_id' });

    if (error) {
      throw new Error(error.message);
    }
  }

  for (const project of sharedEditable) {
    const { error } = await supabase
      .from('family_projects')
      .update({
        name: project.name,
        data: stripCloudMeta(project),
      })
      .eq('id', project.cloudId!);

    if (error) {
      throw new Error(error.message);
    }
  }
}

export async function deleteCloudProject(userId: string, localId: string): Promise<void> {
  const { error } = await supabase
    .from('family_projects')
    .delete()
    .eq('user_id', userId)
    .eq('local_id', localId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchProjectCollaborators(
  cloudProjectId: string
): Promise<ProjectCollaborator[]> {
  const { data, error } = await supabase
    .from('project_collaborators')
    .select('*')
    .eq('project_id', cloudProjectId)
    .neq('status', 'revoked')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as CollaboratorRow[]).map(mapCollaboratorRow);
}

export async function createProjectInvite(params: {
  cloudProjectId: string;
  ownerId: string;
  projectName: string;
  invitedEmail?: string;
  role: CollaboratorRole;
  branchRootId?: string | null;
  note?: string;
}): Promise<ProjectCollaborator> {
  const cleanEmail = (params.invitedEmail ?? '').trim().toLowerCase();
  const cleanNote = (params.note ?? '').trim() || null;
  const cleanBranch = params.role === 'viewer' ? null : params.branchRootId || null;

  const { data, error } = await supabase
    .from('project_collaborators')
    .insert({
      project_id: params.cloudProjectId,
      owner_id: params.ownerId,
      project_name: params.projectName,
      invited_email: cleanEmail,
      role: params.role,
      branch_root_id: cleanBranch,
      note: cleanNote,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to create invite');
  }

  return mapCollaboratorRow(data as CollaboratorRow);
}

export async function updateCollaboratorRole(
  collaboratorId: string,
  role: CollaboratorRole,
  branchRootId?: string | null
): Promise<void> {
  const cleanBranch = role === 'viewer' ? null : branchRootId ?? null;
  const { error } = await supabase
    .from('project_collaborators')
    .update({
      role,
      branch_root_id: cleanBranch,
    })
    .eq('id', collaboratorId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function revokeCollaborator(collaboratorId: string): Promise<void> {
  const { error } = await supabase
    .from('project_collaborators')
    .delete()
    .eq('id', collaboratorId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchIncomingPendingInvites(
  userEmail: string
): Promise<ProjectCollaborator[]> {
  const cleanEmail = userEmail.trim().toLowerCase();
  if (!cleanEmail) return [];

  const { data, error } = await supabase
    .from('project_collaborators')
    .select('*')
    .eq('invited_email', cleanEmail)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as CollaboratorRow[]).map(mapCollaboratorRow);
}

export interface AcceptedInviteResult {
  projectId: string;
  role: ProjectAccessRole;
  branchRootId: string | null;
  projectName: string;
}

export async function acceptProjectInviteByToken(token: string): Promise<AcceptedInviteResult> {
  const { data, error } = await supabase.rpc('accept_project_invite', {
    p_token: token.trim(),
  });

  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as {
    project_id: string;
    role: ProjectAccessRole;
    branch_root_id: string | null;
    project_name: string;
  }[];

  const first = rows[0];
  if (!first) {
    throw new Error('Invite not found or revoked');
  }

  return {
    projectId: first.project_id,
    role: first.role,
    branchRootId: first.branch_root_id,
    projectName: first.project_name,
  };
}
