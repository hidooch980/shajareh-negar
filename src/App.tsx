import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { GitBranch, Loader2, Mail, ShieldCheck, X } from 'lucide-react';
import {
  AppTab,
  BookSettings,
  FamilyProject,
  GalleryItem,
  Gender,
  Person,
  ProjectCollaborator,
} from './types/family';
import {
  clearUserStorage,
  loadActiveProjectId,
  loadProjectsFromStorage,
  normalizeProject,
  stripSampleData,
  isSampleProject,
  createEmptyDefaultProject,
  loadThemePreference,
  saveActiveProjectId,
  runOneTimeV84FreshReset,
  saveProjectsToStorage,
  saveThemePreference,
} from './utils/storage';
import { isProjectAdmin } from './utils/deleteGuard';
import {
  clearAllPendingSync,
  clearCachedUser,
  getOfflineFallbackUser,
  getPendingSyncProjectIds,
  isOfflineLocalUser,
  loadCachedUser,
  markProjectPendingSync,
  markProjectsPendingSync,
  saveCachedUser,
} from './utils/offlineMode';
import { clearProjectData, createNamedProject, deleteProjectFromList, renameProjectInList } from './utils/projectOps';
import {
  addParent,
  createPersonWithRelations,
  deletePerson,
  updatePersonWithRelations,
  syncChildrenLinks,
} from './utils/treeOps';
import { supabase } from './lib/supabase';
import {
  acceptProjectInviteByToken,
  CloudSyncStatus,
  deleteCloudProject,
  fetchCloudProjects,
  fetchIncomingPendingInvites,
  mergeProjectsByTimestamp,
  translateInviteError,
  upsertCloudProjects,
} from './utils/cloudSync';
import {
  extractInviteTokenFromUrl,
  getProjectPermissions,
  ROLE_META,
} from './utils/permissions';
import { Header } from './components/Header';
import { TreeCanvas } from './components/TreeCanvas';
import { MembersDirectory } from './components/MembersDirectory';
import { InsightsSubTab, InsightsView } from './components/InsightsView';
import { buildSolarReminders } from './utils/solarReminders';
import { analyzeTreeConsistency } from './utils/consistencyChecker';
import { MemoriesView } from './components/MemoriesView';
import { BookStudio } from './components/BookStudio';
import { ProjectsManager } from './components/ProjectsManager';
import { PersonFormValues, PersonModal } from './components/PersonModal';
import { appendWizardChildren, appendWizardSpouses } from './utils/surnameInherit';
import { syncMarriagesBidirectional } from './utils/marriages';
import { KinshipModal } from './components/KinshipModal';
import { KinshipTreePath } from './utils/kinshipPath';
import { QuickBatchAddModal } from './components/QuickBatchAddModal';
import { batchAddChildren, BatchChildRow } from './utils/batchAdd';
import { toPersianDigits } from './utils/persian';
import { AuthModal } from './components/AuthModal';
import { AuthGateScreen } from './components/AuthGateScreen';
import { PinLockScreen } from './components/PinLockScreen';
import { getIdleTimeoutMinutes, hasUserPin } from './utils/pinLock';
import { isBiometricEnabled } from './utils/biometricAuth';
import { CollaboratorsModal } from './components/CollaboratorsModal';
import { ActivityLogModal } from './components/ActivityLogModal';
import { UpdateBanner } from './components/UpdateBanner';
import { ShareLinkModal } from './components/ShareLinkModal';
import { PosterModal } from './components/PosterModal';
import {
  decodeSharePayload,
  extractShareToken,
  SharedTreePayload,
  sharedPayloadToProject,
} from './utils/shareLink';
import {
  hideNativeSplashScreen,
  registerAndroidBackHandler,
  syncNativeStatusBar,
} from './utils/nativeAndroid';
import {
  ActivityActionType,
  buildActivitySummary,
  logProjectActivity,
  ProjectActivityEntry,
} from './utils/auditLog';

const PENDING_INVITE_STORAGE_KEY = 'shajareh_pending_invite_token';

type ModalState =
  | { open: false }
  | { open: true; kind: 'root' }
  | { open: true; kind: 'edit'; person: Person }
  | { open: true; kind: 'relative'; targetId: string; relation: 'child' | 'spouse' | 'parent' };

export const App: React.FC = () => {
  // Strict authentication-first state: NO family data loaded until signed in
  const [authChecking, setAuthChecking] = useState(true);
  const [isLocking, setIsLocking] = useState(false);
  const [isPinLocked, setIsPinLocked] = useState(false);
  const [pinConfigVersion, setPinConfigVersion] = useState(0);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [projects, setProjects] = useState<FamilyProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<AppTab>('tree');
  const [insightsInitialSubTab, setInsightsInitialSubTab] = useState<InsightsSubTab | undefined>(undefined);
  const [treeClanFilter, setTreeClanFilter] = useState<string>('');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<ModalState>({ open: false });
  const [focusRequest, setFocusRequest] = useState<{ personId: string; nonce: number } | null>(
    null
  );
  const [kinshipModal, setKinshipModal] = useState<{ open: boolean; initialId?: string | null }>({
    open: false,
  });
  const [batchAddModal, setBatchAddModal] = useState<{ open: boolean; initialParentId?: string | null }>({
    open: false,
  });
  const [highlightedKinshipPath, setHighlightedKinshipPath] = useState<KinshipTreePath | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => loadThemePreference() === 'dark');

  // Supabase Auth & Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [collaboratorsModalOpen, setCollaboratorsModalOpen] = useState(false);
  const [activityLogModalOpen, setActivityLogModalOpen] = useState(false);
  const [shareLinkModalOpen, setShareLinkModalOpen] = useState(false);
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [sharedPayload, setSharedPayload] = useState<SharedTreePayload | null>(null);
  const [sharedProject, setSharedProject] = useState<FamilyProject | null>(null);
  const [shareHashLoading, setShareHashLoading] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(extractShareToken(window.location.hash)) : false
  );
  const [exitToast, setExitToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string, durationMs = 2800) => {
    setExitToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setExitToast(null), durationMs);
  }, []);
  const bookLogTimerRef = useRef<number | null>(null);
  const [forcePasswordChange, setForcePasswordChange] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(
    () => getPendingSyncProjectIds().length
  );
  const isOnlineRef = useRef<boolean>(isOnline);
  isOnlineRef.current = isOnline;

  // Invitations & delegation state
  const [pendingInviteToken, setPendingInviteToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const fromUrl = extractInviteTokenFromUrl(window.location.search);
    if (fromUrl) {
      try {
        window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, fromUrl);
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('invite');
        window.history.replaceState({}, '', cleanUrl.toString());
      } catch {
        // Ignore storage/history restrictions
      }
      return fromUrl;
    }
    try {
      return window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [pendingInvites, setPendingInvites] = useState<ProjectCollaborator[]>([]);
  const [inviteNotice, setInviteNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const projectsRef = useRef<FamilyProject[]>(projects);
  projectsRef.current = projects;
  const currentUserIdRef = useRef<string | null>(null);
  const skipNextAutoSyncRef = useRef(false);
  const hasInitialSyncCompletedRef = useRef(false);
  const acceptingTokenRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    const loadFromHash = async () => {
      const token = extractShareToken(window.location.hash);
      if (!token) {
        if (!cancelled) {
          setShareHashLoading(false);
        }
        return;
      }
      if (!cancelled) setShareHashLoading(true);
      const decoded = await decodeSharePayload(window.location.hash);
      if (cancelled) return;
      if (decoded) {
        setSharedPayload(decoded);
        setSharedProject(sharedPayloadToProject(decoded));
        setActiveTab((prev) => (prev === 'projects' ? 'tree' : prev));
        setSelectedPersonId(null);
        setHighlightedKinshipPath(null);
      }
      setShareHashLoading(false);
    };

    void loadFromHash();
    const onHashChange = () => {
      void loadFromHash();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => {
      cancelled = true;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const handleExitSharedMode = useCallback(() => {
    setSharedPayload(null);
    setSharedProject(null);
    setSelectedPersonId(null);
    setHighlightedKinshipPath(null);
    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch {
        window.location.hash = '';
      }
    }
  }, []);

  const isSharedReadOnly = Boolean(sharedProject);

  const activeProject = useMemo(() => {
    const raw = sharedProject ?? (projects.find((p) => p.id === activeProjectId) ?? projects[0]);
    return raw ? normalizeProject(raw) : undefined;
  }, [sharedProject, projects, activeProjectId]);

  const activePermissions = useMemo(
    () =>
      isSharedReadOnly
        ? getProjectPermissions('viewer')
        : getProjectPermissions(activeProject?.accessRole ?? 'owner', activeProject?.branchRootId),
    [isSharedReadOnly, activeProject?.accessRole, activeProject?.branchRootId]
  );

  const solarRemindersSummary = useMemo(
    () => buildSolarReminders(activeProject?.people ?? []),
    [activeProject?.people]
  );

  useEffect(() => {
    if (user && projects.length > 0) {
      const res = saveProjectsToStorage(user.id, projects);
      if (!res.ok && res.quotaExceeded) {
        setStorageWarning(
          'حافظه محلی مرورگر پر شده است. تغییرات شما همچنان در فضای ابری ذخیره می‌شود؛ برای آزادسازی حافظه می‌توانید از تصاویر کم‌حجم‌تر استفاده کنید.'
        );
      } else if (res.ok && storageWarning) {
        setStorageWarning(null);
      }
    }
  }, [projects, user, storageWarning]);

  // Configurable idle auto-lock when user has a PIN or Biometric lock configured
  useEffect(() => {
    if (!user || isPinLocked) return;
    if (!hasUserPin(user.id) && !isBiometricEnabled(user.id)) return;
    const timeoutMinutes = getIdleTimeoutMinutes(user.id);
    if (timeoutMinutes <= 0) return;

    const timeoutMs = timeoutMinutes * 60 * 1000;
    let timer = window.setTimeout(() => {
      setIsPinLocked(true);
    }, timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setIsPinLocked(true);
      }, timeoutMs);
    };

    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    for (const evt of events) {
      window.addEventListener(evt, resetTimer, { passive: true });
    }
    return () => {
      window.clearTimeout(timer);
      for (const evt of events) {
        window.removeEventListener(evt, resetTimer);
      }
    };
  }, [user, isPinLocked, pinConfigVersion]);

  useEffect(() => {
    if (user && activeProject?.id) {
      saveActiveProjectId(user.id, activeProject.id);
    }
  }, [activeProject?.id, user]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    saveThemePreference(darkMode ? 'dark' : 'light');
    syncNativeStatusBar(darkMode);
  }, [darkMode]);

  // Hide native Capacitor SplashScreen once React mounts
  useEffect(() => {
    hideNativeSplashScreen();
  }, []);

  // Keep latest modal, lock & tab state in a ref for Android hardware Back button handling
  const authGateBackRef = useRef<(() => boolean) | null>(null);
  const handleRegisterAuthGateBack = useCallback((handler: (() => boolean) | null) => {
    authGateBackRef.current = handler;
  }, []);

  const backStateRef = useRef({
    activeTab,
    isPinLocked,
    isSignedIn: Boolean(user),
    modalOpen: modalState.open,
    kinshipOpen: kinshipModal.open,
    authOpen: authModalOpen,
    collabOpen: collaboratorsModalOpen,
    activityOpen: activityLogModalOpen,
  });
  backStateRef.current = {
    activeTab,
    isPinLocked,
    isSignedIn: Boolean(user),
    modalOpen: modalState.open,
    kinshipOpen: kinshipModal.open,
    authOpen: authModalOpen,
    collabOpen: collaboratorsModalOpen,
    activityOpen: activityLogModalOpen,
  };

  useEffect(() => {
    let toastTimer: number | null = null;
    const cleanup = registerAndroidBackHandler({
      isLocked: () => backStateRef.current.isPinLocked,
      handleCustomBack: () => {
        if (!backStateRef.current.isSignedIn && authGateBackRef.current) {
          return authGateBackRef.current();
        }
        return false;
      },
      hasOpenModal: () => {
        const s = backStateRef.current;
        return s.activityOpen || s.collabOpen || s.authOpen || s.kinshipOpen || s.modalOpen;
      },
      closeTopModal: () => {
        const s = backStateRef.current;
        if (s.activityOpen) setActivityLogModalOpen(false);
        else if (s.collabOpen) setCollaboratorsModalOpen(false);
        else if (s.authOpen) setAuthModalOpen(false);
        else if (s.kinshipOpen) setKinshipModal({ open: false });
        else if (s.modalOpen) setModalState({ open: false });
      },
      getActiveTab: () => backStateRef.current.activeTab,
      navigateToTree: () => setActiveTab('tree'),
      onShowExitToast: (msg) => {
        setExitToast(msg);
        if (toastTimer) window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => setExitToast(null), 2000);
      },
    });
    return () => {
      if (toastTimer) window.clearTimeout(toastTimer);
      cleanup();
    };
  }, []);

  // Clear book activity debounce timer on unmount
  useEffect(() => {
    return () => {
      if (bookLogTimerRef.current) {
        window.clearTimeout(bookLogTimerRef.current);
        bookLogTimerRef.current = null;
      }
    };
  }, []);

  // Guard against stale selectedPersonId after sync, restore, or project switch
  useEffect(() => {
    if (selectedPersonId && activeProject && !(activeProject.people ?? []).some((p) => p.id === selectedPersonId)) {
      setSelectedPersonId(null);
    }
  }, [activeProject, selectedPersonId]);

  const performCloudSync = useCallback(async (userId: string, userEmail?: string | null): Promise<boolean> => {
    if (isOfflineLocalUser({ id: userId }) || !isOnlineRef.current) {
      if (projectsRef.current.length === 0) {
        const fallback = [createEmptyDefaultProject()];
        skipNextAutoSyncRef.current = true;
        setProjects(fallback);
        setActiveProjectId(fallback[0].id);
      }
      return false;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const [cloudProjects, incoming] = await Promise.all([
        fetchCloudProjects(userId),
        userEmail ? fetchIncomingPendingInvites(userEmail).catch(() => []) : Promise.resolve([]),
      ]);
      if (currentUserIdRef.current !== userId) return false;
      const { merged, toUpload } = mergeProjectsByTimestamp(projectsRef.current, cloudProjects);

      if (toUpload.length > 0) {
        await upsertCloudProjects(userId, toUpload);
        if (currentUserIdRef.current !== userId) return false;
      }

      const removedSample = merged.filter((p) => isSampleProject(p));
      const cleaned = stripSampleData(merged);
      for (const sp of removedSample) {
        const still = cleaned.find((p) => p.id === sp.id);
        if (still) {
          void upsertCloudProjects(userId, [still]).catch(() => {});
        } else {
          void deleteCloudProject(userId, sp.id).catch(() => {});
        }
      }
      const nextProjects = cleaned.length > 0 ? cleaned : [createEmptyDefaultProject()];
      skipNextAutoSyncRef.current = true;
      setProjects(nextProjects);
      setActiveProjectId((prev) => {
        if (prev && nextProjects.some((p) => p.id === prev)) return prev;
        const savedId = loadActiveProjectId(userId);
        if (savedId && nextProjects.some((p) => p.id === savedId)) return savedId;
        return nextProjects[0]?.id ?? '';
      });
      setPendingInvites(incoming);
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
      hasInitialSyncCompletedRef.current = true;
      clearAllPendingSync();
      setPendingSyncCount(0);
      return true;
    } catch {
      if (currentUserIdRef.current !== userId) return false;
      setSyncStatus('error');
      setSyncError('همگام‌سازی ابری انجام نشد. اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
      if (projectsRef.current.length > 0) {
        const nextIds = markProjectsPendingSync(projectsRef.current.map((p) => p.id));
        setPendingSyncCount(nextIds.length);
      } else {
        const fallback = [createEmptyDefaultProject()];
        skipNextAutoSyncRef.current = true;
        setProjects(fallback);
        setActiveProjectId(fallback[0].id);
      }
      return false;
    }
  }, []);

  // Automatically accept a pending ?invite=<token> once signed in
  const processPendingInviteToken = useCallback(
    async (currentUser: User, token: string) => {
      if (acceptingTokenRef.current) return;
      acceptingTokenRef.current = true;
      try {
        const res = await acceptProjectInviteByToken(token);
        try {
          window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
        setPendingInviteToken(null);
        await performCloudSync(currentUser.id, currentUser.email);
        const joinedId = res.role === 'owner' ? undefined : `shared-${res.projectId}`;
        if (joinedId) {
          setActiveProjectId(joinedId);
        }
        setInviteNotice({
          type: 'ok',
          text: `با موفقیت با نقش «${ROLE_META[res.role]?.label ?? res.role}» به شجره‌نامه «${res.projectName || 'خانوادگی'}» پیوستید.`,
        });
      } catch (err) {
        try {
          window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
        } catch {
          // Ignore storage error
        }
        setPendingInviteToken(null);
        setInviteNotice({
          type: 'err',
          text: translateInviteError(err instanceof Error ? err.message : ''),
        });
      } finally {
        acceptingTokenRef.current = false;
      }
    },
    [performCloudSync]
  );

  const wipeSessionData = useCallback((userIdToClear?: string | null) => {
    if (bookLogTimerRef.current) {
      window.clearTimeout(bookLogTimerRef.current);
      bookLogTimerRef.current = null;
    }
    clearUserStorage(userIdToClear);
    hasInitialSyncCompletedRef.current = false;
    skipNextAutoSyncRef.current = true;
    projectsRef.current = [];
    setProjects([]);
    setActiveProjectId('');
    setSelectedPersonId(null);
    setHighlightedKinshipPath(null);
    setModalState({ open: false });
    setKinshipModal({ open: false });
    setAuthModalOpen(false);
    setCollaboratorsModalOpen(false);
    setActivityLogModalOpen(false);
    setSyncStatus('idle');
    setLastSyncedAt(null);
    setSyncError(null);
    setPendingInvites([]);
  }, []);

  const hydrateUserLocalCache = useCallback((userId: string, ensureNonEmpty = false) => {
    const cached = loadProjectsFromStorage(userId, []);
    if (cached.length > 0) {
      skipNextAutoSyncRef.current = true;
      projectsRef.current = cached;
      setProjects(cached);
      const savedActive = loadActiveProjectId(userId);
      setActiveProjectId(
        savedActive && cached.some((p) => p.id === savedActive) ? savedActive : cached[0].id
      );
    } else if (ensureNonEmpty) {
      const fallback = [createEmptyDefaultProject()];
      skipNextAutoSyncRef.current = true;
      projectsRef.current = fallback;
      setProjects(fallback);
      setActiveProjectId(fallback[0].id);
    }
  }, []);

  const handleContinueOffline = useCallback(() => {
    const fallback = getOfflineFallbackUser();
    const offlineUser = { id: fallback.id, email: fallback.email } as User;
    currentUserIdRef.current = fallback.id;
    setUser(offlineUser);
    hydrateUserLocalCache(fallback.id, true);
    showToast('وارد حالت آفلاین شدید — تغییرات روی دستگاه ذخیره می‌شود');
  }, [hydrateUserLocalCache, showToast]);

  const handleFullSignOutAndLock = useCallback(async () => {
    if (isLocking) return;
    setIsLocking(true);
    const activeUserId = currentUserIdRef.current ?? user?.id ?? null;
    try {
      // Best-effort sync of any pending cloud edits before wiping & locking
      if (
        activeUserId &&
        !isOfflineLocalUser({ id: activeUserId }) &&
        isOnlineRef.current &&
        projectsRef.current.length > 0 &&
        hasInitialSyncCompletedRef.current
      ) {
        await Promise.race([
          upsertCloudProjects(activeUserId, projectsRef.current).catch(() => {}),
          new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
        ]);
      }
      clearCachedUser();
      clearAllPendingSync();
      setPendingSyncCount(0);
      currentUserIdRef.current = null;
      setIsPinLocked(false);
      setUser(null);
      wipeSessionData(activeUserId);
      if (!isOfflineLocalUser({ id: activeUserId })) {
        await supabase.auth.signOut();
      }
    } catch {
      // Even if signOut network call fails, local cache & memory are already wiped
      clearCachedUser();
      clearAllPendingSync();
      setPendingSyncCount(0);
      currentUserIdRef.current = null;
      setIsPinLocked(false);
      setUser(null);
      wipeSessionData(activeUserId);
    } finally {
      setIsLocking(false);
    }
  }, [isLocking, user?.id, wipeSessionData]);

  const handleQuickLock = useCallback(async () => {
    if (user && (hasUserPin(user.id) || isBiometricEnabled(user.id))) {
      setIsPinLocked(true);
      return;
    }
    await handleFullSignOutAndLock();
  }, [user, handleFullSignOutAndLock]);

  // Listen to Supabase Auth session & recovery events
  useEffect(() => {
    let mounted = true;
    runOneTimeV84FreshReset();

    const restoreOfflineCachedUser = (): boolean => {
      const cached = loadCachedUser();
      if (!cached) return false;
      const offlineUser = { id: cached.id, email: cached.email } as User;
      currentUserIdRef.current = cached.id;
      setUser(offlineUser);
      hydrateUserLocalCache(cached.id, true);
      return true;
    };

    const sessionPromise = Promise.race([
      supabase.auth.getSession(),
      new Promise<never>((_, reject) =>
        window.setTimeout(() => reject(new Error('SESSION_TIMEOUT')), 4000)
      ),
    ]);

    sessionPromise
      .then(({ data }) => {
        if (!mounted) return;
        const currentUser = data.session?.user ?? null;
        if (currentUser) {
          saveCachedUser(currentUser);
          setUser(currentUser);
          currentUserIdRef.current = currentUser.id;
          const offlineNow = typeof navigator !== 'undefined' && !navigator.onLine;
          hydrateUserLocalCache(currentUser.id, offlineNow);
          if (!offlineNow) {
            void performCloudSync(currentUser.id, currentUser.email);
          }
        } else if (typeof navigator !== 'undefined' && !navigator.onLine && restoreOfflineCachedUser()) {
          // Resumed cached offline session automatically
        } else {
          currentUserIdRef.current = null;
          setUser(null);
        }
      })
      .catch(() => {
        if (!mounted) return;
        if (!restoreOfflineCachedUser()) {
          currentUserIdRef.current = null;
          setUser(null);
        }
      })
      .finally(() => {
        if (mounted) setAuthChecking(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;

      if (event === 'PASSWORD_RECOVERY') {
        setForcePasswordChange(true);
        setAuthModalOpen(true);
      }

      if (nextUser) {
        saveCachedUser(nextUser);
        setUser(nextUser);
        if (currentUserIdRef.current !== nextUser.id) {
          currentUserIdRef.current = nextUser.id;
          hydrateUserLocalCache(nextUser.id);
        }
        if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
          void performCloudSync(nextUser.id, nextUser.email);
        }
      } else if (event === 'SIGNED_OUT') {
        clearCachedUser();
        clearAllPendingSync();
        setPendingSyncCount(0);
        setUser(null);
        const prevUserId = currentUserIdRef.current;
        currentUserIdRef.current = null;
        wipeSessionData(prevUserId);
      } else if (typeof navigator !== 'undefined' && !navigator.onLine && loadCachedUser()) {
        // Keep cached offline user intact while offline
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [performCloudSync, hydrateUserLocalCache, wipeSessionData]);

  // Trigger pending invite acceptance whenever user signs in with a saved token
  useEffect(() => {
    if (user && pendingInviteToken) {
      void processPendingInviteToken(user, pendingInviteToken);
    }
  }, [user, pendingInviteToken, processPendingInviteToken]);

  // Track live browser online/offline state and flush pending sync when reconnected
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      isOnlineRef.current = true;
      const uid = currentUserIdRef.current;
      if (uid && !isOfflineLocalUser({ id: uid })) {
        const cachedEmail = user?.email ?? loadCachedUser()?.email ?? null;
        const hadPending = getPendingSyncProjectIds().length > 0 || !hasInitialSyncCompletedRef.current;
        void performCloudSync(uid, cachedEmail).then((ok) => {
          if (ok && hadPending) {
            showToast('اینترنت وصل شد — تغییرات با سرور همگام‌سازی شد', 3500);
          }
        });
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      isOnlineRef.current = false;
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [performCloudSync, showToast, user?.email]);

  // Debounced automatic cloud sync on project edits while signed in
  useEffect(() => {
    if (!user || isOfflineLocalUser(user)) return;
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }

    if (!isOnlineRef.current) {
      const nextIds = markProjectsPendingSync(projectsRef.current.map((p) => p.id));
      setPendingSyncCount(nextIds.length);
      return;
    }

    if (!hasInitialSyncCompletedRef.current) return;

    const activeUid = user.id;
    const timer = window.setTimeout(async () => {
      if (currentUserIdRef.current !== activeUid) return;
      if (!isOnlineRef.current) {
        const nextIds = markProjectsPendingSync(projectsRef.current.map((p) => p.id));
        setPendingSyncCount(nextIds.length);
        return;
      }
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await upsertCloudProjects(activeUid, projectsRef.current);
        if (currentUserIdRef.current !== activeUid) return;
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
        clearAllPendingSync();
        setPendingSyncCount(0);
      } catch {
        if (currentUserIdRef.current !== activeUid) return;
        const nextIds = markProjectsPendingSync(projectsRef.current.map((p) => p.id));
        setPendingSyncCount(nextIds.length);
        setSyncStatus('error');
        setSyncError('ذخیره خودکار در ابر با خطا مواجه شد.');
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [projects, user, isOnline]);

  const mutateActiveProject = (
    updater: (proj: FamilyProject) => FamilyProject,
    activity?: { actionType: ActivityActionType; detail?: string }
  ) => {
    if (!activeProject || activePermissions.isReadOnly) return;
    const updatedProject: FamilyProject = {
      ...updater(activeProject),
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? updatedProject : p))
    );
    if (!isOnlineRef.current && user && !isOfflineLocalUser(user)) {
      setPendingSyncCount(markProjectPendingSync(activeProject.id).length);
    }
    if (activity && user?.email && updatedProject.cloudId) {
      void logProjectActivity({
        project: updatedProject,
        userId: user.id,
        userEmail: user.email,
        actionType: activity.actionType,
        summary: buildActivitySummary(activity.actionType, activity.detail),
        includeSnapshot: true,
      });
    }
  };

  const handleModalSubmit = (values: PersonFormValues) => {
    if (!activeProject || !modalState.open) return;

    if (modalState.kind === 'edit') {
      const canEditStructure = activePermissions.canEditPersonStructure(
        activeProject.people,
        modalState.person.id
      );
      const canEditNarrative = activePermissions.canEditPersonNarrative(
        activeProject.people,
        modalState.person.id
      );
      if (!canEditStructure && !canEditNarrative) {
        setModalState({ open: false });
        return;
      }

      if (!canEditStructure && canEditNarrative) {
        const prevVoiceCount = modalState.person.voiceMemories?.length ?? 0;
        const nextVoiceCount = values.voiceMemories.length;
        // Narrator mode: strictly update photo, biography, and voice memories
        mutateActiveProject(
          (proj) => ({
            ...proj,
            people: proj.people.map((p) =>
              p.id === modalState.person.id
                ? {
                    ...p,
                    photo: values.photo,
                    biography: values.biography || undefined,
                    voiceMemories: values.voiceMemories.length > 0 ? values.voiceMemories : undefined,
                  }
                : p
            ),
          }),
          {
            actionType: nextVoiceCount > prevVoiceCount ? 'voice_added' : 'bio_updated',
            detail: modalState.person.fullName,
          }
        );
        setModalState({ open: false });
        return;
      }

      const cleanFields = {
        fullName: values.fullName,
        nickname: values.nickname || undefined,
        gender: values.gender,
        birthDate: values.birthDate || undefined,
        birthPlace: values.birthPlace || undefined,
        residence: values.residence || undefined,
        clan: values.clan || undefined,
        subBranch: values.subBranch || undefined,
        lastName: values.lastName || undefined,
        isAlive: values.isAlive,
        deathDate: values.isAlive ? undefined : values.deathDate || undefined,
        deathPlace: values.isAlive ? undefined : values.deathPlace || undefined,
        occupation: values.occupation || undefined,
        photo: values.photo,
        biography: values.biography || undefined,
        voiceMemories: values.voiceMemories.length > 0 ? values.voiceMemories : undefined,
      };

      const prevVoiceCount = modalState.person.voiceMemories?.length ?? 0;
      const nextVoiceCount = values.voiceMemories.length;
      mutateActiveProject(
        (proj) => {
          const updated = updatePersonWithRelations(
            proj.people,
            modalState.person.id,
            cleanFields,
            values.fatherId || null,
            values.motherId || null,
            values.spouseIds
          );
          const withMarriages = syncMarriagesBidirectional(
            updated,
            modalState.person.id,
            values.marriages
          );
          const withChildrenLinks = syncChildrenLinks(
            withMarriages,
            modalState.person.id,
            values.gender,
            values.childIds
          );
          const spouseRes = appendWizardSpouses(
            withChildrenLinks,
            modalState.person.id,
            values.newSpouses
          );
          const childRes = appendWizardChildren(
            spouseRes.people,
            modalState.person.id,
            values.newChildren,
            spouseRes.draftKeyToId
          );
          return { ...proj, people: childRes.people };
        },
        {
          actionType: nextVoiceCount > prevVoiceCount ? 'voice_added' : 'member_updated',
          detail: values.fullName,
        }
      );
      setModalState({ open: false });
      return;
    }

    const cleanFields = {
      fullName: values.fullName,
      nickname: values.nickname || undefined,
      gender: values.gender,
      birthDate: values.birthDate || undefined,
      birthPlace: values.birthPlace || undefined,
      residence: values.residence || undefined,
      clan: values.clan || undefined,
      subBranch: values.subBranch || undefined,
      lastName: values.lastName || undefined,
      isAlive: values.isAlive,
      deathDate: values.isAlive ? undefined : values.deathDate || undefined,
      deathPlace: values.isAlive ? undefined : values.deathPlace || undefined,
      occupation: values.occupation || undefined,
      photo: values.photo,
      biography: values.biography || undefined,
      voiceMemories: values.voiceMemories.length > 0 ? values.voiceMemories : undefined,
    };

    if (modalState.kind === 'relative' && modalState.relation === 'parent') {
      if (!activePermissions.canAddRelativeTo(activeProject.people, modalState.targetId, 'parent')) {
        setModalState({ open: false });
        return;
      }
      let createdId = '';
      mutateActiveProject(
        (proj) => {
          const res = addParent(proj.people, modalState.targetId, cleanFields);
          createdId = res.newPerson.id;
          const withExtra = updatePersonWithRelations(
            res.people,
            res.newPerson.id,
            cleanFields,
            values.fatherId || null,
            values.motherId || null,
            [...new Set([...res.newPerson.spouseIds, ...values.spouseIds])]
          );
          const ensuredChildIds = values.childIds.includes(modalState.targetId)
            ? values.childIds
            : [modalState.targetId, ...values.childIds];
          const withMarriages = syncMarriagesBidirectional(
            withExtra,
            res.newPerson.id,
            values.marriages
          );
          const withChildrenLinks = syncChildrenLinks(
            withMarriages,
            res.newPerson.id,
            values.gender,
            ensuredChildIds
          );
          const spouseRes = appendWizardSpouses(
            withChildrenLinks,
            res.newPerson.id,
            values.newSpouses
          );
          const childRes = appendWizardChildren(
            spouseRes.people,
            res.newPerson.id,
            values.newChildren,
            spouseRes.draftKeyToId
          );
          return { ...proj, people: childRes.people };
        },
        { actionType: 'member_added', detail: values.fullName }
      );
      if (createdId) setSelectedPersonId(createdId);
    } else {
      if (
        modalState.kind === 'relative' &&
        !activePermissions.canAddRelativeTo(
          activeProject.people,
          modalState.targetId,
          modalState.relation
        )
      ) {
        setModalState({ open: false });
        return;
      }
      if (modalState.kind === 'root' && !activePermissions.canAddRootPerson) {
        setModalState({ open: false });
        return;
      }
      let createdId = '';
      mutateActiveProject(
        (proj) => {
          const res = createPersonWithRelations(
            proj.people,
            cleanFields,
            values.fatherId || null,
            values.motherId || null,
            values.spouseIds
          );
          createdId = res.newPerson.id;
          const withMarriages = syncMarriagesBidirectional(
            res.people,
            res.newPerson.id,
            values.marriages
          );
          const withChildrenLinks = syncChildrenLinks(
            withMarriages,
            res.newPerson.id,
            values.gender,
            values.childIds
          );
          const spouseRes = appendWizardSpouses(
            withChildrenLinks,
            res.newPerson.id,
            values.newSpouses
          );
          const childRes = appendWizardChildren(
            spouseRes.people,
            res.newPerson.id,
            values.newChildren,
            spouseRes.draftKeyToId
          );
          return { ...proj, people: childRes.people };
        },
        { actionType: 'member_added', detail: values.fullName }
      );
      if (createdId) setSelectedPersonId(createdId);
    }

    setModalState({ open: false });
  };

  const handleDeletePerson = (person: Person) => {
    if (!activeProject || !isProjectAdmin(user?.email, activeProject.accessRole) || !activePermissions.canDeletePerson(activeProject.people, person.id)) return;
    mutateActiveProject(
      (proj) => ({
        ...proj,
        people: deletePerson(proj.people, person.id),
        gallery: proj.gallery.map((g) => ({
          ...g,
          taggedMemberIds: g.taggedMemberIds.filter((id) => id !== person.id),
        })),
      }),
      { actionType: 'member_deleted', detail: person.fullName }
    );
    if (selectedPersonId === person.id) setSelectedPersonId(null);
    setHighlightedKinshipPath((prev) => (prev && prev.nodeIds.has(person.id) ? null : prev));
    setModalState({ open: false });
  };

  const handleUpdateBookSettings = (nextSettings: BookSettings) => {
    if (!activePermissions.canEditBookSettings || !activeProject) return;
    mutateActiveProject((proj) => ({ ...proj, bookSettings: nextSettings }));
    if (user?.email && activeProject.cloudId) {
      if (bookLogTimerRef.current) window.clearTimeout(bookLogTimerRef.current);
      const snapshotProj: FamilyProject = {
        ...activeProject,
        bookSettings: nextSettings,
        updatedAt: new Date().toISOString(),
      };
      bookLogTimerRef.current = window.setTimeout(() => {
        void logProjectActivity({
          project: snapshotProj,
          userId: user.id,
          userEmail: user.email ?? '',
          actionType: 'book_updated',
          summary: buildActivitySummary('book_updated', nextSettings.title),
          includeSnapshot: true,
        });
      }, 3000);
    }
  };

  const handleAddGalleryItem = (item: GalleryItem) => {
    if (!activePermissions.canAddGalleryItem) return;
    mutateActiveProject(
      (proj) => ({
        ...proj,
        gallery: [item, ...(proj.gallery ?? [])],
      }),
      { actionType: 'gallery_added', detail: item.title }
    );
  };

  const handleRestoreSnapshot = async (entry: ProjectActivityEntry) => {
    if (!activeProject || !entry.snapshot || (activeProject.accessRole ?? 'owner') !== 'owner') {
      return;
    }
    const restored: FamilyProject = {
      ...activeProject,
      name: entry.snapshot.name,
      description: entry.snapshot.description,
      people: entry.snapshot.people,
      gallery: entry.snapshot.gallery,
      bookSettings: entry.snapshot.bookSettings,
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => prev.map((p) => (p.id === activeProject.id ? restored : p)));
    setSelectedPersonId(null);
    setHighlightedKinshipPath(null);
    if (user?.email && restored.cloudId) {
      await upsertCloudProjects(user.id, [restored]);
      await logProjectActivity({
        project: restored,
        userId: user.id,
        userEmail: user.email,
        actionType: 'snapshot_restored',
        summary: buildActivitySummary('snapshot_restored', entry.summary),
        includeSnapshot: true,
      });
    }
  };

  const handleDeleteGalleryItem = (id: string) => {
    if (!activePermissions.canDeleteGalleryItem) return;
    mutateActiveProject((proj) => ({
      ...proj,
      gallery: (proj.gallery ?? []).filter((g) => g.id !== id),
    }));
  };

  const handleCreateBlankProject = (name: string, familyName?: string) => {
    const fresh = createNamedProject(name, familyName ?? '');
    setProjects((prev) => [fresh, ...prev]);
    if (!isOnlineRef.current && user && !isOfflineLocalUser(user)) {
      setPendingSyncCount(markProjectPendingSync(fresh.id).length);
    }
    setActiveProjectId(fresh.id);
    setSelectedPersonId(null);
    setHighlightedKinshipPath(null);
    setActiveTab('tree');
  };

  const handleRenameProject = (id: string, newName: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target || (target.accessRole && target.accessRole !== 'owner')) return;
    setProjects((prev) => renameProjectInList(prev, id, newName));
    if (!isOnlineRef.current && user && !isOfflineLocalUser(user)) {
      setPendingSyncCount(markProjectPendingSync(id).length);
    }
  };

  const handleClearProject = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target || !isProjectAdmin(user?.email, target.accessRole)) return;
    setProjects((prev) => prev.map((p) => (p.id === id ? clearProjectData(p) : p)));
    if (!isOnlineRef.current && user && !isOfflineLocalUser(user)) {
      setPendingSyncCount(markProjectPendingSync(id).length);
    }
    setSelectedPersonId(null);
    setHighlightedKinshipPath(null);
  };

  const handleImportProject = (imported: FamilyProject) => {
    const unique: FamilyProject = {
      ...imported,
      id: 'imp_' + Date.now().toString(36),
    };
    setProjects((prev) => [unique, ...prev]);
    setActiveProjectId(unique.id);
    setSelectedPersonId(null);
    setHighlightedKinshipPath(null);
    setActiveTab('tree');
  };

  const handleDeleteProject = (id: string) => {
    const target = projects.find((p) => p.id === id);
    if (!target || !isProjectAdmin(user?.email, target.accessRole)) return;
    const result = deleteProjectFromList(projects, id, activeProject?.id ?? id);
    setProjects(result.projects);
    setActiveProjectId(result.activeProjectId);
    if (user) {
      void deleteCloudProject(user.id, id).catch(() => {
        // Ignore background cloud delete error gracefully
      });
    }
    setSelectedPersonId(null);
    setHighlightedKinshipPath(null);
  };

  const handleAcceptPendingInvite = async (invite: ProjectCollaborator) => {
    if (!user) return;
    const res = await acceptProjectInviteByToken(invite.inviteToken);
    await performCloudSync(user.id, user.email);
    setActiveProjectId(`shared-${res.projectId}`);
    setActiveTab('tree');
  };

  const modalProps = useMemo(() => {
    if (!modalState.open || !activeProject) {
      return {
        isOpen: false,
        mode: 'create' as const,
        title: '',
        subtitle: undefined,
        initialPerson: null,
        defaultGender: 'male' as Gender,
        canEditStructure: true,
        canEditNarrative: true,
      };
    }
    if (modalState.kind === 'root') {
      return {
        isOpen: true,
        mode: 'create' as const,
        title: 'افزودن عضو جدید به شجره‌نامه',
        subtitle: 'مشخصات و زندگی‌نامه عضو را وارد کنید',
        initialPerson: null,
        defaultGender: 'male' as Gender,
        canEditStructure: true,
        canEditNarrative: true,
      };
    }
    if (modalState.kind === 'edit') {
      const canEditStructure = activePermissions.canEditPersonStructure(
        activeProject.people,
        modalState.person.id
      );
      const canEditNarrative = activePermissions.canEditPersonNarrative(
        activeProject.people,
        modalState.person.id
      );
      return {
        isOpen: true,
        mode: 'edit' as const,
        title: canEditStructure
          ? `ویرایش پرونده ${modalState.person.fullName}`
          : `ثبت خاطرات و تصویر ${modalState.person.fullName}`,
        subtitle: canEditStructure
          ? 'تغییرات بلافاصله در نمودار و کتاب اعمال می‌شود'
          : 'تغییرات عکس و زندگی‌نامه به‌صورت ابری ذخیره می‌شود',
        initialPerson: modalState.person,
        defaultGender: modalState.person.gender,
        canEditStructure,
        canEditNarrative,
      };
    }
    const target = activeProject.people.find((p) => p.id === modalState.targetId);
    const relationLabels = {
      child: `افزودن فرزند برای ${target?.fullName ?? ''}`,
      spouse: `افزودن همسر برای ${target?.fullName ?? ''}`,
      parent: `افزودن والد برای ${target?.fullName ?? ''}`,
    };
    const defaultGender: Gender =
      modalState.relation === 'spouse'
        ? target?.gender === 'male'
          ? 'female'
          : 'male'
        : 'male';

    let defaultFatherId = '';
    let defaultMotherId = '';
    let defaultSpouseIds: string[] = [];
    let defaultChildIds: string[] = [];

    if (target && modalState.relation === 'child') {
      if (target.gender === 'male') defaultFatherId = target.id;
      else defaultMotherId = target.id;
      if (target.spouseIds.length === 1) {
        const sp = activeProject.people.find((p) => p.id === target.spouseIds[0]);
        if (sp) {
          if (sp.gender === 'male' && !defaultFatherId) defaultFatherId = sp.id;
          if (sp.gender === 'female' && !defaultMotherId) defaultMotherId = sp.id;
        }
      }
    } else if (target && modalState.relation === 'spouse') {
      defaultSpouseIds = [target.id];
    } else if (target && modalState.relation === 'parent') {
      defaultChildIds = [target.id];
    }

    return {
      isOpen: true,
      mode: 'create' as const,
      title: relationLabels[modalState.relation],
      subtitle: 'پیوند خانوادگی به‌صورت خودکار ثبت می‌شود (قابل ویرایش در زیر)',
      initialPerson: null,
      defaultGender,
      defaultFatherId,
      defaultMotherId,
      defaultSpouseIds,
      defaultChildIds,
      canEditStructure: true,
      canEditNarrative: true,
    };
  }, [modalState, activeProject, activePermissions]);

  if (shareHashLoading) {
    return (
      <div
        dir="rtl"
        className="min-h-[100dvh] w-full flex flex-col items-center justify-center px-6 bg-gradient-to-b from-emerald-950 via-emerald-950 to-stone-950 text-ivory-50"
      >
        <div className="w-20 h-20 rounded-3xl p-1 bg-gradient-to-br from-gold-400 via-gold-500 to-emerald-700 shadow-2xl mb-5">
          <div className="w-full h-full rounded-[20px] overflow-hidden bg-emerald-950">
            <img src="./icon.svg" alt="شجره‌نگار" className="w-full h-full object-cover" />
          </div>
        </div>
        <h1 className="text-xl font-black tracking-tight text-ivory-50 mb-2">شجره‌نگار</h1>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-900/70 border border-gold-400/35 text-xs font-bold text-gold-300">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>در حال باز کردن شجره‌نامه اشتراک‌گذاری‌شده...</span>
        </div>
      </div>
    );
  }

  // 1. Initial session verification screen — zero family data mounted
  if (!isSharedReadOnly && authChecking) {
    return (
      <div
        dir="rtl"
        className="min-h-[100dvh] w-full flex flex-col items-center justify-center px-6 bg-gradient-to-b from-emerald-950 via-emerald-950 to-stone-950 text-ivory-50"
      >
        <div className="w-20 h-20 rounded-3xl p-1 bg-gradient-to-br from-gold-400 via-gold-500 to-emerald-700 shadow-2xl mb-5">
          <div className="w-full h-full rounded-[20px] overflow-hidden bg-emerald-950">
            <img src="./icon.svg" alt="شجره‌نگار" className="w-full h-full object-cover" />
          </div>
        </div>
        <h1 className="text-xl font-black tracking-tight text-ivory-50 mb-2">شجره‌نگار</h1>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-900/70 border border-gold-400/35 text-xs font-bold text-gold-300">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>در حال بررسی نشست امن...</span>
        </div>
      </div>
    );
  }

  // 2. Mandatory full-screen Login Gate — zero family data in DOM when unauthenticated
  if (!isSharedReadOnly && !user) {
    return (
      <>
        <AuthGateScreen
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          hasPendingInvite={Boolean(pendingInviteToken)}
          isOnline={isOnline}
          onContinueOffline={handleContinueOffline}
          onRegisterBackHandler={handleRegisterAuthGateBack}
        />
        <UpdateBanner />
      </>
    );
  }

  // 2.5. Quick PIN Lock Screen — zero family data in DOM while locked
  if (!isSharedReadOnly && isPinLocked && user) {
    return (
      <PinLockScreen
        userId={user.id}
        userEmail={user.email ?? null}
        onUnlock={() => setIsPinLocked(false)}
        onForgotPinSignOut={handleFullSignOutAndLock}
      />
    );
  }

  // 3. Authenticated initial cloud sync screen (fresh device with empty local cache)
  if (!activeProject) {
    return (
      <div
        dir="rtl"
        className="min-h-[100dvh] w-full flex flex-col items-center justify-center px-6 bg-gradient-to-b from-emerald-950 via-emerald-950 to-stone-950 text-ivory-50"
      >
        <div className="w-20 h-20 rounded-3xl p-1 bg-gradient-to-br from-gold-400 via-gold-500 to-emerald-700 shadow-2xl mb-5">
          <div className="w-full h-full rounded-[20px] overflow-hidden bg-emerald-950">
            <img src="./icon.svg" alt="شجره‌نگار" className="w-full h-full object-cover" />
          </div>
        </div>
        <h1 className="text-xl font-black tracking-tight text-ivory-50 mb-2">شجره‌نگار</h1>
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-900/70 border border-gold-400/35 text-xs font-bold text-gold-300">
          <ShieldCheck className="w-4 h-4" />
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>در حال بازیابی امن شجره‌نامه‌های شما...</span>
        </div>
      </div>
    );
  }

  const consistencyIssueCount = activeProject.people.length > 0 ? analyzeTreeConsistency(activeProject.people).counts.total : 0;

  const activeBranchRootPerson = activeProject.branchRootId
    ? activeProject.people.find((p) => p.id === activeProject.branchRootId)
    : null;

  return (
    <div className="min-h-[100dvh] bg-ivory-50 dark:bg-stone-950 text-stone-800 dark:text-stone-100">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        projectName={activeProject.name}
        memberCount={activeProject.people.length}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        userEmail={isOfflineLocalUser(user) ? null : (user?.email ?? null)}
        syncStatus={syncStatus}
        onOpenAuth={() => {
          setForcePasswordChange(false);
          setAuthModalOpen(true);
        }}
        onOpenCollaborators={() => setCollaboratorsModalOpen(true)}
        onOpenActivityLog={() => setActivityLogModalOpen(true)}
        onQuickLock={() => void handleQuickLock()}
        isLocking={isLocking}
        accessRole={activeProject.accessRole ?? 'owner'}
        pendingInviteCount={pendingInvites.length}
        isOnline={isOnline}
        isOfflineMode={isOfflineLocalUser(user)}
        pendingSyncCount={pendingSyncCount}
        issueCount={consistencyIssueCount}
        todayReminderCount={solarRemindersSummary.today.length}
        upcomingReminderCount={solarRemindersSummary.upcoming7.length}
        onOpenReminders={() => {
          setInsightsInitialSubTab('reminders');
          setActiveTab('insights');
        }}
        onOpenShareLink={!isSharedReadOnly ? () => setShareLinkModalOpen(true) : undefined}
        isReadOnlyShared={isSharedReadOnly}
      />

      {isSharedReadOnly && (
        <div className="no-print bg-gradient-to-l from-emerald-900 via-emerald-800 to-emerald-900 text-ivory-50 border-b border-gold-400/50 px-3 sm:px-6 py-2.5 shadow-sm">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-2 font-bold">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gold-500/20 border border-gold-400/50 text-gold-300 text-[11px] font-extrabold">
                حالت فقط‌خواندنی
              </span>
              <span>
                حالت فقط‌خواندنی — شجره‌نامه اشتراک‌گذاری‌شده: {activeProject.name}
              </span>
              {sharedPayload && sharedPayload.maskedCount > 0 && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-emerald-100">
                  اطلاعات {toPersianDigits(sharedPayload.maskedCount)} نفر در قید حیات محافظت‌شده است
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleExitSharedMode}
              className="px-3.5 py-1.5 rounded-xl bg-gold-500 hover:bg-gold-600 text-emerald-950 text-xs font-extrabold shadow-sm transition-colors"
            >
              خروج و ورود به برنامه من
            </button>
          </div>
        </div>
      )}

      {storageWarning && (
        <div className="no-print max-w-5xl mx-auto px-3 sm:px-6 pt-3">
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center justify-between gap-2">
            <span>{storageWarning}</span>
            <button
              type="button"
              onClick={() => setStorageWarning(null)}
              className="p-1 rounded-lg hover:bg-amber-200/50 dark:hover:bg-amber-900/50 shrink-0"
              aria-label="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Pending invite banner for guests arriving via ?invite= link */}
      {pendingInviteToken && !user && (
        <div className="no-print bg-emerald-900 text-ivory-50 px-4 py-2.5 text-xs sm:text-sm">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <Mail className="w-4 h-4 text-gold-400 shrink-0" />
              <span>
                شما به همکاری در یک شجره‌نامه خانوادگی دعوت شده‌اید. برای پیوستن، با ایمیل وارد
                شوید یا ثبت‌نام کنید.
              </span>
            </div>
            <button
              onClick={() => {
                setForcePasswordChange(false);
                setAuthModalOpen(true);
              }}
              className="px-3.5 py-1.5 rounded-xl bg-gold-500 hover:bg-gold-600 text-emerald-950 text-xs font-extrabold"
            >
              ورود با ایمیل و پذیرش دعوت
            </button>
          </div>
        </div>
      )}

      {/* Invite result toast */}
      {inviteNotice && (
        <div
          className={`no-print px-4 py-2.5 text-xs sm:text-sm font-semibold border-b ${
            inviteNotice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
            <span>{inviteNotice.text}</span>
            <button
              onClick={() => setInviteNotice(null)}
              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Shared project role & branch indicator bar */}
      {!isSharedReadOnly && activeProject.accessRole && activeProject.accessRole !== 'owner' && (
        <div className="no-print bg-ivory-100/90 dark:bg-stone-900/90 border-b border-ivory-300 dark:border-stone-800 px-4 py-1.5 text-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${ROLE_META[activeProject.accessRole].badgeClass}`}
              >
                پروژه مشترک • {ROLE_META[activeProject.accessRole].label}
              </span>
              {activeBranchRootPerson && (
                <span className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-300 font-semibold">
                  <GitBranch className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  محدوده ویرایش: شاخه {activeBranchRootPerson.fullName} و فرزندانش
                </span>
              )}
            </div>
            <button
              onClick={() => setCollaboratorsModalOpen(true)}
              className="text-[11px] font-bold text-emerald-800 dark:text-emerald-400 hover:underline"
            >
              جزئیات دسترسی
            </button>
          </div>
        </div>
      )}

      <main>
        {activeTab === 'tree' && (
          <TreeCanvas
            people={activeProject.people}
            selectedId={selectedPersonId}
            onSelect={setSelectedPersonId}
            onEditPerson={(person) => setModalState({ open: true, kind: 'edit', person })}
            onAddRootPerson={() => setModalState({ open: true, kind: 'root' })}
            onAddRelative={(targetId, relation) =>
              setModalState({ open: true, kind: 'relative', targetId, relation })
            }
            onDeletePerson={(person) => setModalState({ open: true, kind: 'edit', person })}
            focusRequest={focusRequest}
            highlightedKinshipPath={highlightedKinshipPath}
            onClearHighlightedPath={() => setHighlightedKinshipPath(null)}
            activeClanFilter={treeClanFilter}
            onClanFilterChange={setTreeClanFilter}
            onOpenKinship={(initialId) => setKinshipModal({ open: true, initialId })}
            onOpenBatchAdd={!isSharedReadOnly ? (initialParentId) => setBatchAddModal({ open: true, initialParentId }) : undefined}
            onOpenShareLink={!isSharedReadOnly ? () => setShareLinkModalOpen(true) : undefined}
            onOpenPoster={() => setPosterModalOpen(true)}
            projectId={activeProject.id}
            projectTitle={activeProject.name}
            permissions={activePermissions}
          />
        )}

        {activeTab === 'directory' && (
          <MembersDirectory
            people={activeProject.people}
            onEditPerson={(person) => setModalState({ open: true, kind: 'edit', person })}
            onJumpToTree={(personId) => {
              setActiveTab('tree');
              setFocusRequest({ personId, nonce: Date.now() });
            }}
            onAddRootPerson={() => setModalState({ open: true, kind: 'root' })}
            onOpenKinship={() => setKinshipModal({ open: true, initialId: selectedPersonId })}
            onOpenCsvImport={() => setActiveTab('projects')}
            onOpenBatchAdd={() => setBatchAddModal({ open: true, initialParentId: selectedPersonId })}
            onDeletePerson={isProjectAdmin(user?.email, activeProject.accessRole) ? handleDeletePerson : undefined}
            projectTitle={activeProject.name}
            permissions={activePermissions}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsView
            initialSubTab={insightsInitialSubTab}
            onFilterClanInTree={(clanKey) => {
              setTreeClanFilter(clanKey);
              setActiveTab('tree');
            }}
            people={activeProject.people}
            onEditPerson={(person) => setModalState({ open: true, kind: 'edit', person })}
            onJumpToTree={(personId) => {
              setActiveTab('tree');
              setFocusRequest({ personId, nonce: Date.now() });
            }}
            canEditPerson={(personId) =>
              activePermissions.canOpenPersonEditor(activeProject.people, personId)
            }
          />
        )}

        {activeTab === 'memories' && (
          <MemoriesView
            people={activeProject.people}
            gallery={activeProject.gallery ?? []}
            onAddGalleryItem={handleAddGalleryItem}
            onDeleteGalleryItem={handleDeleteGalleryItem}
            onJumpToTree={(personId) => {
              setActiveTab('tree');
              setFocusRequest({ personId, nonce: Date.now() });
            }}
            canEditGallery={activePermissions.canAddGalleryItem}
          />
        )}

        {activeTab === 'book' && (
          <BookStudio
            people={activeProject.people}
            gallery={activeProject.gallery ?? []}
            settings={activeProject.bookSettings}
            onUpdateSettings={(next) => {
              if (isSharedReadOnly) {
                setSharedProject((prev) => (prev ? { ...prev, bookSettings: next } : prev));
                return;
              }
              handleUpdateBookSettings(next);
            }}
            onOpenMigrationMap={() => {
              setInsightsInitialSubTab('map');
              setActiveTab('insights');
            }}
            onOpenPoster={() => setPosterModalOpen(true)}
          />
        )}

        {activeTab === 'projects' && (
          <ProjectsManager
            projects={projects}
            activeProjectId={activeProject.id}
            onSelectProject={(id) => {
              setActiveProjectId(id);
              setSelectedPersonId(null);
              setHighlightedKinshipPath(null);
            }}
            onCreateBlank={handleCreateBlankProject}
            onImportProject={handleImportProject}
            onDeleteProject={handleDeleteProject}
            canDeleteProjects={isProjectAdmin(user?.email, 'owner')}
            onRenameProject={handleRenameProject}
            onClearProject={handleClearProject}
            onCsvImportPeople={(mergedPeople) => {
              if (!activePermissions.canImportCsv) return;
              mutateActiveProject((proj) => ({ ...proj, people: mergedPeople }));
            }}
            userId={user?.id ?? null}
            userEmail={user?.email ?? null}
            onPinConfigChange={() => setPinConfigVersion((v) => v + 1)}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            onOpenAuth={() => {
              setForcePasswordChange(false);
              setAuthModalOpen(true);
            }}
            onSyncNow={async () => {
              if (user) await performCloudSync(user.id, user.email);
            }}
            pendingInvites={pendingInvites}
            onAcceptInvite={handleAcceptPendingInvite}
            onOpenCollaborators={(projId) => {
              if (projId && projId !== activeProject.id) {
                setActiveProjectId(projId);
              }
              setCollaboratorsModalOpen(true);
            }}
            onOpenActivityLog={(projId) => {
              if (projId && projId !== activeProject.id) {
                setActiveProjectId(projId);
              }
              setActivityLogModalOpen(true);
            }}
            canImportCsv={activePermissions.canImportCsv}
          />
        )}
      </main>

      <PersonModal
        {...modalProps}
        people={activeProject.people}
        userId={user?.id ?? null}
        userEmail={user?.email ?? null}
        onClose={() => setModalState({ open: false })}
        onSubmit={handleModalSubmit}
        onDelete={
          modalState.open &&
          modalState.kind === 'edit' &&
          isProjectAdmin(user?.email, activeProject.accessRole) &&
          activePermissions.canDeletePerson(activeProject.people, modalState.person.id)
            ? () => handleDeletePerson(modalState.person)
            : undefined
        }
      />

      <QuickBatchAddModal
        isOpen={batchAddModal.open}
        people={activeProject.people}
        initialParentId={batchAddModal.initialParentId}
        onClose={() => setBatchAddModal({ open: false })}
        onSubmit={({
          rows,
          fatherId,
          motherId,
          linkParentsAsSpouses,
          surname,
        }: {
          rows: BatchChildRow[];
          fatherId: string | null;
          motherId: string | null;
          linkParentsAsSpouses: boolean;
          surname?: string;
        }) => {
          if (!activePermissions.canAddRootPerson) return;
          const result = batchAddChildren(activeProject.people, rows, {
            fatherId,
            motherId,
            linkParentsAsSpouses,
            surname,
          });
          if (result.created.length === 0) return;
          const namesPreview = result.created
            .slice(0, 3)
            .map((p) => p.fullName)
            .join('، ');
          mutateActiveProject(
            (proj) => ({ ...proj, people: result.people }),
            {
              actionType: 'member_added',
              detail: `افزودن گروهی ${toPersianDigits(result.created.length)} عضو (${namesPreview})`,
            }
          );
          setSelectedPersonId(result.created[0].id);
          showToast(`${toPersianDigits(result.created.length)} عضو جدید با موفقیت ثبت شدند.`);
        }}
      />

      <KinshipModal
        isOpen={kinshipModal.open}
        people={activeProject.people}
        initialPersonAId={kinshipModal.initialId}
        onClose={() => setKinshipModal({ open: false })}
        onHighlightPath={(path) => {
          setHighlightedKinshipPath(path);
          setActiveTab('tree');
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setForcePasswordChange(false);
        }}
        user={isOfflineLocalUser(user) ? null : user}
        forcePasswordChange={forcePasswordChange}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        projectCount={projects.length}
        onSyncNow={async () => {
          if (user) await performCloudSync(user.id, user.email);
        }}
        onSignOut={handleFullSignOutAndLock}
        onPinConfigChange={() => setPinConfigVersion((v) => v + 1)}
      />

      <ActivityLogModal
        isOpen={activityLogModalOpen}
        onClose={() => setActivityLogModalOpen(false)}
        project={activeProject}
        isSignedIn={Boolean(user)}
        onOpenAuth={() => {
          setForcePasswordChange(false);
          setAuthModalOpen(true);
        }}
        onRestoreSnapshot={handleRestoreSnapshot}
      />

      <CollaboratorsModal
        isOpen={collaboratorsModalOpen}
        onClose={() => setCollaboratorsModalOpen(false)}
        user={user}
        project={activeProject}
        onProjectCloudIdResolved={(localId, resolvedCloudId) => {
          setProjects((prev) =>
            prev.map((p) => (p.id === localId ? { ...p, cloudId: resolvedCloudId } : p))
          );
        }}
        onOpenAuth={() => {
          setForcePasswordChange(false);
          setAuthModalOpen(true);
        }}
      />

      {!isSharedReadOnly && (
        <ShareLinkModal
          isOpen={shareLinkModalOpen}
          onClose={() => setShareLinkModalOpen(false)}
          project={activeProject}
        />
      )}

      <PosterModal
        isOpen={posterModalOpen}
        onClose={() => setPosterModalOpen(false)}
        project={activeProject}
        people={activeProject.people}
      />

      <UpdateBanner />

      {exitToast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed left-1/2 -translate-x-1/2 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 px-4 py-2.5 rounded-2xl bg-stone-900/95 text-white text-xs font-bold shadow-xl border border-stone-700 whitespace-nowrap"
        >
          {exitToast}
        </div>
      )}
    </div>
  );
};

export default App;
