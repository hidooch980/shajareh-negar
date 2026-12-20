import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  buildInviteUrl,
  extractInviteTokenFromUrl,
  getBranchMemberIds,
  getProjectPermissions,
  isPersonInBranch,
  ROLE_META,
} from '../utils/permissions';

const sampleTree: Person[] = [
  { id: 'grandpa', fullName: 'حاج کریم', gender: 'male', isAlive: false, parentIds: [], spouseIds: [] },
  { id: 'uncleA', fullName: 'حاج رضا', gender: 'male', isAlive: true, parentIds: ['grandpa'], spouseIds: [] },
  { id: 'uncleB', fullName: 'حاج حسین', gender: 'male', isAlive: true, parentIds: ['grandpa'], spouseIds: [] },
  { id: 'cousinA1', fullName: 'علی رضایی', gender: 'male', isAlive: true, parentIds: ['uncleA'], spouseIds: [] },
  { id: 'grandchildA1', fullName: 'سارا رضایی', gender: 'female', isAlive: true, parentIds: ['cousinA1'], spouseIds: [] },
  { id: 'cousinB1', fullName: 'مریم حسینی', gender: 'female', isAlive: true, parentIds: ['uncleB'], spouseIds: [] },
];

describe('permissions engine', () => {
  it('grants full permissions to owner', () => {
    const perms = getProjectPermissions('owner');
    expect(perms.isOwner).toBe(true);
    expect(perms.isReadOnly).toBe(false);
    expect(perms.canManageCollaborators).toBe(true);
    expect(perms.canDeleteProject).toBe(true);
    expect(perms.canEditBookSettings).toBe(true);
    expect(perms.canAddRootPerson).toBe(true);
    expect(perms.canImportCsv).toBe(true);
    expect(perms.canAddGalleryItem).toBe(true);
    expect(perms.canEditPersonStructure(sampleTree, 'grandpa')).toBe(true);
    expect(perms.canEditPersonNarrative(sampleTree, 'grandpa')).toBe(true);
    expect(perms.canDeletePerson(sampleTree, 'grandpa')).toBe(true);
    expect(perms.canAddRelativeTo(sampleTree, 'grandpa', 'parent')).toBe(true);
  });

  it('restricts viewer to strictly read-only', () => {
    const perms = getProjectPermissions('viewer');
    expect(perms.isOwner).toBe(false);
    expect(perms.isReadOnly).toBe(true);
    expect(perms.canManageCollaborators).toBe(false);
    expect(perms.canDeleteProject).toBe(false);
    expect(perms.canEditBookSettings).toBe(false);
    expect(perms.canAddRootPerson).toBe(false);
    expect(perms.canImportCsv).toBe(false);
    expect(perms.canAddGalleryItem).toBe(false);
    expect(perms.canDeleteGalleryItem).toBe(false);
    expect(perms.canEditPersonStructure(sampleTree, 'uncleA')).toBe(false);
    expect(perms.canEditPersonNarrative(sampleTree, 'uncleA')).toBe(false);
    expect(perms.canOpenPersonEditor(sampleTree, 'uncleA')).toBe(false);
    expect(perms.canAddRelativeTo(sampleTree, 'uncleA', 'child')).toBe(false);
    expect(perms.canDeletePerson(sampleTree, 'uncleA')).toBe(false);
  });

  it('allows narrator to edit biographies & gallery only, not structure', () => {
    const perms = getProjectPermissions('narrator');
    expect(perms.isReadOnly).toBe(false);
    expect(perms.canManageCollaborators).toBe(false);
    expect(perms.canDeleteProject).toBe(false);
    expect(perms.canEditBookSettings).toBe(false);
    expect(perms.canAddRootPerson).toBe(false);
    expect(perms.canImportCsv).toBe(false);
    expect(perms.canAddGalleryItem).toBe(true);
    expect(perms.canDeleteGalleryItem).toBe(true);
    expect(perms.canEditPersonStructure(sampleTree, 'uncleA')).toBe(false);
    expect(perms.canEditPersonNarrative(sampleTree, 'uncleA')).toBe(true);
    expect(perms.canOpenPersonEditor(sampleTree, 'uncleA')).toBe(true);
    expect(perms.canAddRelativeTo(sampleTree, 'uncleA', 'child')).toBe(false);
    expect(perms.canDeletePerson(sampleTree, 'uncleA')).toBe(false);
  });

  it('allows full-tree editor to edit members & book settings but not delete project or manage invites', () => {
    const perms = getProjectPermissions('editor', null);
    expect(perms.canManageCollaborators).toBe(false);
    expect(perms.canDeleteProject).toBe(false);
    expect(perms.canEditBookSettings).toBe(true);
    expect(perms.canAddRootPerson).toBe(true);
    expect(perms.canImportCsv).toBe(true);
    expect(perms.canEditPersonStructure(sampleTree, 'cousinB1')).toBe(true);
    expect(perms.canDeletePerson(sampleTree, 'cousinB1')).toBe(false);
    expect(perms.canAddRelativeTo(sampleTree, 'grandpa', 'child')).toBe(true);
  });

  it('enforces branch delegation accurately for branch-scoped editor', () => {
    const branchIds = getBranchMemberIds(sampleTree, 'uncleA');
    expect([...branchIds].sort()).toEqual(['cousinA1', 'grandchildA1', 'uncleA']);
    expect(isPersonInBranch(sampleTree, 'uncleA', 'grandchildA1')).toBe(true);
    expect(isPersonInBranch(sampleTree, 'uncleA', 'cousinB1')).toBe(false);

    const perms = getProjectPermissions('editor', 'uncleA');
    expect(perms.canAddRootPerson).toBe(false);
    expect(perms.canImportCsv).toBe(false);

    // Inside branch: can edit & add children/spouses
    expect(perms.canEditPersonStructure(sampleTree, 'uncleA')).toBe(true);
    expect(perms.canEditPersonStructure(sampleTree, 'cousinA1')).toBe(true);
    expect(perms.canEditPersonStructure(sampleTree, 'grandchildA1')).toBe(true);
    expect(perms.canAddRelativeTo(sampleTree, 'uncleA', 'child')).toBe(true);
    expect(perms.canAddRelativeTo(sampleTree, 'cousinA1', 'parent')).toBe(true);

    // Cannot add parent above branch root or delete branch root itself
    expect(perms.canAddRelativeTo(sampleTree, 'uncleA', 'parent')).toBe(false);
    expect(perms.canDeletePerson(sampleTree, 'uncleA')).toBe(false);
    expect(perms.canDeletePerson(sampleTree, 'cousinA1')).toBe(false);

    // Outside branch: strictly read-only
    expect(perms.canEditPersonStructure(sampleTree, 'grandpa')).toBe(false);
    expect(perms.canEditPersonStructure(sampleTree, 'uncleB')).toBe(false);
    expect(perms.canEditPersonStructure(sampleTree, 'cousinB1')).toBe(false);
    expect(perms.canAddRelativeTo(sampleTree, 'uncleB', 'child')).toBe(false);
    expect(perms.canDeletePerson(sampleTree, 'cousinB1')).toBe(false);
  });

  it('enforces branch delegation for branch-scoped narrator', () => {
    const perms = getProjectPermissions('narrator', 'uncleA');
    expect(perms.canEditPersonNarrative(sampleTree, 'cousinA1')).toBe(true);
    expect(perms.canEditPersonNarrative(sampleTree, 'grandchildA1')).toBe(true);
    expect(perms.canEditPersonNarrative(sampleTree, 'cousinB1')).toBe(false);
    expect(perms.canEditPersonStructure(sampleTree, 'cousinA1')).toBe(false);
  });

  it('builds and extracts invite URLs cleanly', () => {
    const token = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const url = buildInviteUrl(token);
    expect(url).toBe(`https://hidooch980.github.io/shajareh-negar/?invite=${token}`);
    expect(extractInviteTokenFromUrl(url)).toBe(token);
    expect(extractInviteTokenFromUrl(`?invite=${token}&foo=1`)).toBe(token);
    expect(extractInviteTokenFromUrl('?foo=bar')).toBeNull();
    expect(extractInviteTokenFromUrl('')).toBeNull();
    expect(ROLE_META.narrator.label).toContain('راوی');
  });
});
