import { describe, expect, it } from 'vitest';
import { isDeleteConfirmationValid, isProjectAdmin, MEMBER_DELETE_PHRASE, PROJECT_DELETE_PHRASE } from '../utils/deleteGuard';
import { getProjectPermissions } from '../utils/permissions';

describe('deleteGuard', () => {
  it('isProjectAdmin only for admin email as owner', () => {
    expect(isProjectAdmin('hidooch980@gmail.com', 'owner')).toBe(true);
    expect(isProjectAdmin('HIDOOCH980@GMAIL.COM', 'owner')).toBe(true);
    expect(isProjectAdmin(' hidooch980@gmail.com ', undefined)).toBe(true);
    expect(isProjectAdmin('other@gmail.com', 'owner')).toBe(false);
    expect(isProjectAdmin('hidooch980@gmail.com', 'editor')).toBe(false);
    expect(isProjectAdmin('hidooch980@gmail.com', 'narrator')).toBe(false);
    expect(isProjectAdmin('hidooch980@gmail.com', 'viewer')).toBe(false);
    expect(isProjectAdmin(null, 'owner')).toBe(false);
  });

  it('isDeleteConfirmationValid requires the exact phrase', () => {
    expect(isDeleteConfirmationValid('  حذف کامل ', PROJECT_DELETE_PHRASE)).toBe(true);
    expect(isDeleteConfirmationValid('حذف\u200Cکامل', PROJECT_DELETE_PHRASE)).toBe(true);
    expect(isDeleteConfirmationValid('حذف', PROJECT_DELETE_PHRASE)).toBe(false);
    expect(isDeleteConfirmationValid('', PROJECT_DELETE_PHRASE)).toBe(false);
    expect(isDeleteConfirmationValid('حذف', MEMBER_DELETE_PHRASE)).toBe(true);
    expect(isDeleteConfirmationValid('حذ', MEMBER_DELETE_PHRASE)).toBe(false);
    expect(isDeleteConfirmationValid(null, MEMBER_DELETE_PHRASE)).toBe(false);
  });

  it('non-owners cannot delete members or projects', () => {
    for (const role of ['editor', 'narrator', 'viewer'] as const) {
      const perms = getProjectPermissions(role);
      expect(perms.canDeleteProject).toBe(false);
      expect(perms.canDeletePerson([], 'x')).toBe(false);
    }
    expect(getProjectPermissions('owner').canDeletePerson([], 'x')).toBe(true);
  });
});
