import { normalizePersianText } from './personSearch';

export const PROJECT_ADMIN_EMAIL = 'hidooch980@gmail.com';
export const PROJECT_DELETE_PHRASE = 'حذف کامل';
export const MEMBER_DELETE_PHRASE = 'حذف';

/** Only the project admin (fixed email) acting as owner may delete or clear anything. */
export function isProjectAdmin(userEmail?: string | null, role?: string | null): boolean {
  return Boolean(userEmail && userEmail.trim().toLowerCase() === PROJECT_ADMIN_EMAIL) && (!role || role === 'owner');
}

/** True when the typed text matches the expected Persian phrase (trimmed, ی/ك normalized, ZWNJ-tolerant). */
export function isDeleteConfirmationValid(input: string | null | undefined, expectedPhrase: string): boolean {
  const a = normalizePersianText(input ?? '');
  return a.length > 0 && a === normalizePersianText(expectedPhrase);
}
