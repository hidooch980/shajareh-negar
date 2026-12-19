import { supabase } from '../lib/supabase';
import { FamilyProject } from '../types/family';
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
  const hasLetter = /[a-zA-Z\u0600-\u06FF]/.test(password);
  const hasDigit = /[0-9\u06F0-\u06F9]/.test(password);
  const hasUpperAndLower = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const hasSymbol = /[^a-zA-Z0-9\u0600-\u06FF\u06F0-\u06F9\s]/.test(password);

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
  if (lower.includes('rate limit') || lower.includes('too many requests') || lower.includes('over_email_send_rate_limit')) {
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
 * Merges local and cloud projects cleanly by local_id and updatedAt timestamp.
 * Never drops data: local-only projects are scheduled for upload; conflicts keep the newer updatedAt.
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
      map.set(lp.id, lp);
      toUpload.push(lp);
    } else {
      const localTs = parseTimestampMs(lp.updatedAt);
      const cloudTs = parseTimestampMs(existing.updatedAt);
      if (localTs > cloudTs) {
        map.set(lp.id, lp);
        toUpload.push(lp);
      }
    }
  }

  const merged = Array.from(map.values()).sort(
    (a, b) => parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt)
  );

  return { merged, toUpload };
}

interface FamilyProjectRow {
  local_id: string;
  name: string;
  data: unknown;
  updated_at: string;
}

export async function fetchCloudProjects(userId: string): Promise<FamilyProject[]> {
  const { data, error } = await supabase
    .from('family_projects')
    .select('local_id, name, data, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as FamilyProjectRow[];
  const projects: FamilyProject[] = [];

  for (const row of rows) {
    const validated = validateProjectPayload(row.data);
    if (validated) {
      projects.push({
        ...validated,
        id: row.local_id || validated.id,
        name: row.name || validated.name,
        updatedAt:
          parseTimestampMs(validated.updatedAt) >= parseTimestampMs(row.updated_at)
            ? validated.updatedAt
            : row.updated_at,
      });
    }
  }

  return projects;
}

export async function upsertCloudProject(userId: string, project: FamilyProject): Promise<void> {
  const { error } = await supabase.from('family_projects').upsert(
    {
      user_id: userId,
      local_id: project.id,
      name: project.name,
      data: project,
    },
    { onConflict: 'user_id,local_id' }
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function upsertCloudProjects(userId: string, projects: FamilyProject[]): Promise<void> {
  if (projects.length === 0) return;

  const payload = projects.map((project) => ({
    user_id: userId,
    local_id: project.id,
    name: project.name,
    data: project,
  }));

  const { error } = await supabase
    .from('family_projects')
    .upsert(payload, { onConflict: 'user_id,local_id' });

  if (error) {
    throw new Error(error.message);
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
