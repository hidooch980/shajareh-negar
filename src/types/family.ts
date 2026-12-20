export type Gender = 'male' | 'female';

export type CollaboratorRole = 'viewer' | 'narrator' | 'editor';
export type ProjectAccessRole = 'owner' | CollaboratorRole;
export type InviteStatus = 'pending' | 'accepted' | 'revoked';

export interface ProjectCollaborator {
  id: string;
  projectId: string;
  ownerId: string;
  projectName: string;
  invitedEmail: string;
  memberUserId: string | null;
  role: CollaboratorRole;
  branchRootId: string | null;
  inviteToken: string;
  status: InviteStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VoiceMemory {
  id: string;
  title: string;
  audioUrl: string;
  recordedAt: string;
  durationSec?: number;
  recordedBy?: string;
}

export type MarriageStatus = 'married' | 'widowed' | 'divorced';

export interface MarriageRecord {
  spouseId: string;
  status: MarriageStatus;
  marriageDate?: string;
  endDate?: string;
}

export interface Person {
  id: string;
  fullName: string;
  /** Surname (نام خانوادگی), also included at the end of fullName */
  lastName?: string;
  nickname?: string;
  gender: Gender;
  birthDate?: string;
  birthPlace?: string;
  /** محل سکونت */
  residence?: string;
  /** طایفه */
  clan?: string;
  /** تیره / شاخه */
  subBranch?: string;
  isAlive: boolean;
  deathDate?: string;
  deathPlace?: string;
  occupation?: string;
  photo?: string; // Resized JPEG data URL
  biography?: string;
  voiceMemories?: VoiceMemory[];
  parentIds: string[];
  spouseIds: string[];
  marriages?: MarriageRecord[];
}

export interface GalleryItem {
  id: string;
  title: string;
  date?: string;
  description?: string;
  imageDataUrl: string;
  taggedMemberIds: string[];
}

export type CoverTheme =
  | 'classic-gold'
  | 'persian-heritage'
  | 'modern-minimal'
  | 'lapis-tazhib'
  | 'vintage-album';

export type PageSize = 'A4' | 'A5' | 'B5';

export type BookHeadingFont = 'vazirmatn' | 'lalezar' | 'naskh';
export type BookFontSize = 'sm' | 'md' | 'lg';
export type BookBioLayout = 'single' | 'two-column';
export type KeepsakePagesCount = 0 | 2 | 4;

export interface BookSettings {
  title: string;
  subtitle: string;
  familyName: string;
  author: string;
  publicationYear: string;
  preface: string;
  coverTheme: CoverTheme;
  pageSize: PageSize;
  includeCover: boolean;
  includePreface: boolean;
  includeToc: boolean;
  includeTreeDiagram: boolean;
  includeChapters: boolean;
  includeTimeline: boolean;
  includeGallery: boolean;
  includeIndex: boolean;
  includeQrCode: boolean;
  qrCodeUrl: string;
  // v6 Heirloom Print-Ready Book Studio options (backward-compatible)
  includeOpeningPage?: boolean;
  openingPhrase?: string;
  openingPoem?: string;
  headingFont?: BookHeadingFont;
  fontSize?: BookFontSize;
  bioLayout?: BookBioLayout;
  duplexGutter?: boolean;
  includeMemorialPage?: boolean;
  includeStatsPage?: boolean;
  keepsakePagesCount?: KeepsakePagesCount;
}

export interface FamilyProject {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  people: Person[];
  gallery: GalleryItem[];
  bookSettings: BookSettings;
  // Cloud & collaboration metadata (optional for local-only projects)
  cloudId?: string;
  ownerId?: string;
  accessRole?: ProjectAccessRole;
  branchRootId?: string | null;
}

export interface LayoutNode {
  person: Person;
  x: number;
  y: number;
  width: number;
  height: number;
  generation: number;
}

export interface SpouseLink {
  id: string;
  personAId: string;
  personBId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  status?: MarriageStatus;
  path?: string;
}

export interface ParentChildEdge {
  id: string;
  fromIds: string[];
  childId: string;
  path: string;
}

export interface TreeLayout {
  nodes: LayoutNode[];
  nodeMap: Record<string, LayoutNode>;
  spouseLinks: SpouseLink[];
  edges: ParentChildEdge[];
  width: number;
  height: number;
  maxGeneration: number;
}

export type AppTab = 'tree' | 'directory' | 'insights' | 'memories' | 'book' | 'projects';
