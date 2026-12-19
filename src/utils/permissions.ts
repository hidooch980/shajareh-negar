import { CollaboratorRole, Person, ProjectAccessRole } from '../types/family';

export interface RoleMetadata {
  role: ProjectAccessRole;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
}

export const ROLE_META: Record<ProjectAccessRole, RoleMetadata> = {
  owner: {
    role: 'owner',
    label: 'مدیر شجره‌نامه',
    shortLabel: 'مدیر',
    description: 'دسترسی کامل به ویرایش اعضا، خاطرات، تنظیمات کتاب، دعوت راوی‌ها و حذف پروژه',
    badgeClass:
      'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
  },
  editor: {
    role: 'editor',
    label: 'ویرایشگر شجره‌نامه',
    shortLabel: 'ویرایشگر',
    description: 'افزودن و ویرایش اعضای شجره‌نامه، ثبت خاطرات و چاپ کتاب PDF',
    badgeClass:
      'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-800',
  },
  narrator: {
    role: 'narrator',
    label: 'راوی خاطرات',
    shortLabel: 'راوی خاطرات',
    description: 'نوشتن زندگی‌نامه و خاطرات اعضا، افزودن عکس در گالری و چاپ کتاب',
    badgeClass:
      'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
  },
  viewer: {
    role: 'viewer',
    label: 'بیننده',
    shortLabel: 'بیننده',
    description: 'فقط مشاهده نمودار، نسبت‌سنج فامیلی، خاطرات و چاپ کتاب PDF',
    badgeClass:
      'bg-stone-200/80 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border-stone-300 dark:border-stone-700',
  },
};

export const INVITABLE_ROLES: CollaboratorRole[] = ['viewer', 'narrator', 'editor'];

export function getRoleLabel(role: ProjectAccessRole = 'owner'): string {
  return ROLE_META[role]?.label ?? ROLE_META.owner.label;
}

/**
 * Computes the set of person IDs belonging to a branch rooted at `branchRootId`
 * (the root person plus all their descendants via parentIds).
 */
export function getBranchMemberIds(people: Person[], branchRootId: string | null | undefined): Set<string> {
  const result = new Set<string>();
  if (!branchRootId) {
    for (const p of people) result.add(p.id);
    return result;
  }

  const byId = new Map(people.map((p) => [p.id, p]));
  if (!byId.has(branchRootId)) {
    return result;
  }

  const childrenMap = new Map<string, string[]>();
  for (const p of people) {
    for (const pid of p.parentIds) {
      const list = childrenMap.get(pid);
      if (list) list.push(p.id);
      else childrenMap.set(pid, [p.id]);
    }
  }

  const queue: string[] = [branchRootId];
  result.add(branchRootId);

  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = childrenMap.get(current) ?? [];
    for (const childId of children) {
      if (!result.has(childId)) {
        result.add(childId);
        queue.push(childId);
      }
    }
  }

  return result;
}

export function isPersonInBranch(
  people: Person[],
  branchRootId: string | null | undefined,
  personId: string
): boolean {
  if (!branchRootId) return true;
  return getBranchMemberIds(people, branchRootId).has(personId);
}

export interface ProjectPermissions {
  role: ProjectAccessRole;
  branchRootId: string | null;
  isOwner: boolean;
  isReadOnly: boolean;
  canManageCollaborators: boolean;
  canDeleteProject: boolean;
  canEditBookSettings: boolean;
  canAddRootPerson: boolean;
  canImportCsv: boolean;
  canAddGalleryItem: boolean;
  canDeleteGalleryItem: boolean;
  canEditPersonStructure: (people: Person[], personId: string) => boolean;
  canEditPersonNarrative: (people: Person[], personId: string) => boolean;
  canOpenPersonEditor: (people: Person[], personId: string) => boolean;
  canAddRelativeTo: (
    people: Person[],
    targetPersonId: string,
    relation: 'child' | 'spouse' | 'parent'
  ) => boolean;
  canDeletePerson: (people: Person[], personId: string) => boolean;
}

export function getProjectPermissions(
  role: ProjectAccessRole = 'owner',
  branchRootId?: string | null
): ProjectPermissions {
  const normalizedBranch = branchRootId?.trim() ? branchRootId.trim() : null;
  const isOwner = role === 'owner';
  const isEditor = role === 'editor';
  const isNarrator = role === 'narrator';
  const isReadOnly = role === 'viewer';

  const canEditPersonStructure = (people: Person[], personId: string): boolean => {
    if (isOwner) return true;
    if (isEditor) return isPersonInBranch(people, normalizedBranch, personId);
    return false;
  };

  const canEditPersonNarrative = (people: Person[], personId: string): boolean => {
    if (isOwner) return true;
    if (isEditor || isNarrator) return isPersonInBranch(people, normalizedBranch, personId);
    return false;
  };

  const canOpenPersonEditor = (people: Person[], personId: string): boolean =>
    canEditPersonStructure(people, personId) || canEditPersonNarrative(people, personId);

  const canAddRelativeTo = (
    people: Person[],
    targetPersonId: string,
    relation: 'child' | 'spouse' | 'parent'
  ): boolean => {
    if (isOwner) return true;
    if (!isEditor) return false;
    if (!normalizedBranch) return true;
    if (!isPersonInBranch(people, normalizedBranch, targetPersonId)) return false;
    // A branch-scoped editor cannot add parents above their assigned branch root
    if (relation === 'parent' && targetPersonId === normalizedBranch) return false;
    return true;
  };

  const canDeletePerson = (people: Person[], personId: string): boolean => {
    if (isOwner) return true;
    if (!isEditor) return false;
    if (!normalizedBranch) return true;
    // A branch-scoped editor cannot delete the branch root itself
    if (personId === normalizedBranch) return false;
    return isPersonInBranch(people, normalizedBranch, personId);
  };

  return {
    role,
    branchRootId: normalizedBranch,
    isOwner,
    isReadOnly,
    canManageCollaborators: isOwner,
    canDeleteProject: isOwner,
    canEditBookSettings: isOwner || isEditor,
    canAddRootPerson: isOwner || (isEditor && !normalizedBranch),
    canImportCsv: isOwner || (isEditor && !normalizedBranch),
    canAddGalleryItem: isOwner || isEditor || isNarrator,
    canDeleteGalleryItem: isOwner || isEditor || isNarrator,
    canEditPersonStructure,
    canEditPersonNarrative,
    canOpenPersonEditor,
    canAddRelativeTo,
    canDeletePerson,
  };
}

export const DEFAULT_PUBLIC_APP_URL = 'https://hidooch980.github.io/shajareh-negar/';

export function buildInviteUrl(token: string, baseUrl: string = DEFAULT_PUBLIC_APP_URL): string {
  const cleanToken = token.trim();
  try {
    const url = new URL(baseUrl);
    url.searchParams.set('invite', cleanToken);
    return url.toString();
  } catch {
    const sep = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${sep}invite=${encodeURIComponent(cleanToken)}`;
  }
}

export function extractInviteTokenFromUrl(urlOrSearch: string): string | null {
  const raw = (urlOrSearch || '').trim();
  if (!raw) return null;

  try {
    const search = raw.startsWith('http://') || raw.startsWith('https://')
      ? new URL(raw).search
      : raw.startsWith('?')
        ? raw
        : raw.includes('?')
          ? raw.slice(raw.indexOf('?'))
          : `?${raw}`;
    const params = new URLSearchParams(search);
    const token = params.get('invite')?.trim() ?? '';
    return token.length > 0 ? token : null;
  } catch {
    return null;
  }
}
