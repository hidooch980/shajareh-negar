import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AppTab, BookSettings, FamilyProject, GalleryItem, Gender, Person } from './types/family';
import { createSampleProject } from './data/sampleFamily';
import {
  createEmptyProject,
  loadActiveProjectId,
  loadProjectsFromStorage,
  loadThemePreference,
  saveActiveProjectId,
  saveProjectsToStorage,
  saveThemePreference,
} from './utils/storage';
import {
  addParent,
  createPersonWithRelations,
  deletePerson,
  updatePersonWithRelations,
} from './utils/treeOps';
import { supabase } from './lib/supabase';
import {
  CloudSyncStatus,
  deleteCloudProject,
  fetchCloudProjects,
  mergeProjectsByTimestamp,
  upsertCloudProjects,
} from './utils/cloudSync';
import { Header } from './components/Header';
import { TreeCanvas } from './components/TreeCanvas';
import { MembersDirectory } from './components/MembersDirectory';
import { MemoriesView } from './components/MemoriesView';
import { BookStudio } from './components/BookStudio';
import { ProjectsManager } from './components/ProjectsManager';
import { PersonFormValues, PersonModal } from './components/PersonModal';
import { KinshipModal } from './components/KinshipModal';
import { AuthModal } from './components/AuthModal';

type ModalState =
  | { open: false }
  | { open: true; kind: 'root' }
  | { open: true; kind: 'edit'; person: Person }
  | { open: true; kind: 'relative'; targetId: string; relation: 'child' | 'spouse' | 'parent' };

export const App: React.FC = () => {
  const [projects, setProjects] = useState<FamilyProject[]>(() =>
    loadProjectsFromStorage([createSampleProject()])
  );
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const saved = loadActiveProjectId();
    return saved ?? projects[0]?.id ?? '';
  });
  const [activeTab, setActiveTab] = useState<AppTab>('tree');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [modalState, setModalState] = useState<ModalState>({ open: false });
  const [focusRequest, setFocusRequest] = useState<{ personId: string; nonce: number } | null>(
    null
  );
  const [kinshipModal, setKinshipModal] = useState<{ open: boolean; initialId?: string | null }>({
    open: false,
  });
  const [highlightedPathIds, setHighlightedPathIds] = useState<string[] | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => loadThemePreference() === 'dark');

  // Supabase Auth & Cloud Sync state
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [forcePasswordChange, setForcePasswordChange] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('idle');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const projectsRef = useRef<FamilyProject[]>(projects);
  projectsRef.current = projects;
  const skipNextAutoSyncRef = useRef(false);
  const hasInitialSyncCompletedRef = useRef(false);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0],
    [projects, activeProjectId]
  );

  useEffect(() => {
    saveProjectsToStorage(projects);
  }, [projects]);

  useEffect(() => {
    if (activeProject?.id) {
      saveActiveProjectId(activeProject.id);
    }
  }, [activeProject?.id]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    saveThemePreference(darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const performCloudSync = useCallback(async (userId: string) => {
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const cloudProjects = await fetchCloudProjects(userId);
      const { merged, toUpload } = mergeProjectsByTimestamp(projectsRef.current, cloudProjects);

      if (toUpload.length > 0) {
        await upsertCloudProjects(userId, toUpload);
      }

      skipNextAutoSyncRef.current = true;
      setProjects(merged.length > 0 ? merged : [createSampleProject()]);
      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
      hasInitialSyncCompletedRef.current = true;
    } catch {
      setSyncStatus('error');
      setSyncError('همگام‌سازی ابری انجام نشد. اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
    }
  }, []);

  // Listen to Supabase Auth session & recovery events
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const currentUser = data.session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        void performCloudSync(currentUser.id);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);

      if (event === 'PASSWORD_RECOVERY') {
        setForcePasswordChange(true);
        setAuthModalOpen(true);
      }

      if (nextUser && (event === 'SIGNED_IN' || event === 'USER_UPDATED')) {
        void performCloudSync(nextUser.id);
      } else if (!nextUser) {
        hasInitialSyncCompletedRef.current = false;
        setSyncStatus('idle');
        setLastSyncedAt(null);
        setSyncError(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [performCloudSync]);

  // Debounced automatic cloud sync on project edits while signed in
  useEffect(() => {
    if (!user || !hasInitialSyncCompletedRef.current) return;
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await upsertCloudProjects(user.id, projectsRef.current);
        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());
      } catch {
        setSyncStatus('error');
        setSyncError('ذخیره خودکار در ابر با خطا مواجه شد.');
      }
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [projects, user]);

  const mutateActiveProject = (updater: (proj: FamilyProject) => FamilyProject) => {
    if (!activeProject) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  const handleModalSubmit = (values: PersonFormValues) => {
    if (!activeProject || !modalState.open) return;

    const cleanFields = {
      fullName: values.fullName,
      nickname: values.nickname || undefined,
      gender: values.gender,
      birthDate: values.birthDate || undefined,
      birthPlace: values.birthPlace || undefined,
      isAlive: values.isAlive,
      deathDate: values.isAlive ? undefined : values.deathDate || undefined,
      deathPlace: values.isAlive ? undefined : values.deathPlace || undefined,
      occupation: values.occupation || undefined,
      photo: values.photo,
      biography: values.biography || undefined,
    };

    if (modalState.kind === 'edit') {
      mutateActiveProject((proj) => ({
        ...proj,
        people: updatePersonWithRelations(
          proj.people,
          modalState.person.id,
          cleanFields,
          values.fatherId || null,
          values.motherId || null,
          values.spouseIds
        ),
      }));
    } else if (modalState.kind === 'relative' && modalState.relation === 'parent') {
      let createdId = '';
      mutateActiveProject((proj) => {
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
        return { ...proj, people: withExtra };
      });
      if (createdId) setSelectedPersonId(createdId);
    } else {
      let createdId = '';
      mutateActiveProject((proj) => {
        const res = createPersonWithRelations(
          proj.people,
          cleanFields,
          values.fatherId || null,
          values.motherId || null,
          values.spouseIds
        );
        createdId = res.newPerson.id;
        return { ...proj, people: res.people };
      });
      if (createdId) setSelectedPersonId(createdId);
    }

    setModalState({ open: false });
  };

  const handleDeletePerson = (person: Person) => {
    mutateActiveProject((proj) => ({
      ...proj,
      people: deletePerson(proj.people, person.id),
    }));
    if (selectedPersonId === person.id) setSelectedPersonId(null);
    setModalState({ open: false });
  };

  const handleUpdateBookSettings = (nextSettings: BookSettings) => {
    mutateActiveProject((proj) => ({ ...proj, bookSettings: nextSettings }));
  };

  const handleAddGalleryItem = (item: GalleryItem) => {
    mutateActiveProject((proj) => ({
      ...proj,
      gallery: [item, ...(proj.gallery ?? [])],
    }));
  };

  const handleDeleteGalleryItem = (id: string) => {
    mutateActiveProject((proj) => ({
      ...proj,
      gallery: (proj.gallery ?? []).filter((g) => g.id !== id),
    }));
  };

  const handleCreateBlankProject = (name: string) => {
    const fresh = createEmptyProject(name);
    setProjects((prev) => [fresh, ...prev]);
    setActiveProjectId(fresh.id);
    setSelectedPersonId(null);
    setHighlightedPathIds(null);
    setActiveTab('tree');
  };

  const handleLoadSample = () => {
    const sample = createSampleProject();
    sample.id = 'sample_' + Date.now().toString(36);
    setProjects((prev) => [sample, ...prev]);
    setActiveProjectId(sample.id);
    setSelectedPersonId(null);
    setHighlightedPathIds(null);
    setActiveTab('tree');
  };

  const handleImportProject = (imported: FamilyProject) => {
    const unique: FamilyProject = {
      ...imported,
      id: 'imp_' + Date.now().toString(36),
    };
    setProjects((prev) => [unique, ...prev]);
    setActiveProjectId(unique.id);
    setSelectedPersonId(null);
    setHighlightedPathIds(null);
    setActiveTab('tree');
  };

  const handleDeleteProject = (id: string) => {
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (next.length === 0) return [createSampleProject()];
      if (activeProjectId === id) {
        setActiveProjectId(next[0].id);
      }
      return next;
    });
    if (user) {
      void deleteCloudProject(user.id, id).catch(() => {
        // Ignore background cloud delete error gracefully
      });
    }
    setSelectedPersonId(null);
    setHighlightedPathIds(null);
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
      };
    }
    if (modalState.kind === 'edit') {
      return {
        isOpen: true,
        mode: 'edit' as const,
        title: `ویرایش پرونده ${modalState.person.fullName}`,
        subtitle: 'تغییرات بلافاصله در نمودار و کتاب اعمال می‌شود',
        initialPerson: modalState.person,
        defaultGender: modalState.person.gender,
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
    };
  }, [modalState, activeProject]);

  if (!activeProject) return null;

  return (
    <div className="min-h-screen bg-ivory-50 dark:bg-stone-950 text-stone-800 dark:text-stone-100">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        projectName={activeProject.name}
        memberCount={activeProject.people.length}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        userEmail={user?.email ?? null}
        syncStatus={syncStatus}
        onOpenAuth={() => {
          setForcePasswordChange(false);
          setAuthModalOpen(true);
        }}
      />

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
            onDeletePerson={(person) => {
              if (window.confirm(`آیا از حذف «${person.fullName}» مطمئن هستید؟`)) {
                handleDeletePerson(person);
              }
            }}
            focusRequest={focusRequest}
            highlightedPathIds={highlightedPathIds}
            onClearHighlightedPath={() => setHighlightedPathIds(null)}
            onOpenKinship={(initialId) => setKinshipModal({ open: true, initialId })}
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
          />
        )}

        {activeTab === 'book' && (
          <BookStudio
            people={activeProject.people}
            gallery={activeProject.gallery ?? []}
            settings={activeProject.bookSettings}
            onUpdateSettings={handleUpdateBookSettings}
          />
        )}

        {activeTab === 'projects' && (
          <ProjectsManager
            projects={projects}
            activeProjectId={activeProject.id}
            onSelectProject={(id) => {
              setActiveProjectId(id);
              setSelectedPersonId(null);
              setHighlightedPathIds(null);
            }}
            onCreateBlank={handleCreateBlankProject}
            onLoadSample={handleLoadSample}
            onImportProject={handleImportProject}
            onDeleteProject={handleDeleteProject}
            onCsvImportPeople={(mergedPeople) => {
              mutateActiveProject((proj) => ({ ...proj, people: mergedPeople }));
            }}
            userEmail={user?.email ?? null}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            onOpenAuth={() => {
              setForcePasswordChange(false);
              setAuthModalOpen(true);
            }}
            onSyncNow={async () => {
              if (user) await performCloudSync(user.id);
            }}
          />
        )}
      </main>

      <PersonModal
        {...modalProps}
        people={activeProject.people}
        onClose={() => setModalState({ open: false })}
        onSubmit={handleModalSubmit}
        onDelete={
          modalState.open && modalState.kind === 'edit'
            ? () => handleDeletePerson(modalState.person)
            : undefined
        }
      />

      <KinshipModal
        isOpen={kinshipModal.open}
        people={activeProject.people}
        initialPersonAId={kinshipModal.initialId}
        onClose={() => setKinshipModal({ open: false })}
        onHighlightPath={(pathIds) => {
          setHighlightedPathIds(pathIds);
          setActiveTab('tree');
          if (pathIds[0]) {
            setFocusRequest({ personId: pathIds[0], nonce: Date.now() });
          }
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setForcePasswordChange(false);
        }}
        user={user}
        forcePasswordChange={forcePasswordChange}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        projectCount={projects.length}
        onSyncNow={async () => {
          if (user) await performCloudSync(user.id);
        }}
      />
    </div>
  );
};

export default App;
