import React, { useEffect, useMemo, useState } from 'react';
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
import { Header } from './components/Header';
import { TreeCanvas } from './components/TreeCanvas';
import { MembersDirectory } from './components/MembersDirectory';
import { MemoriesView } from './components/MemoriesView';
import { BookStudio } from './components/BookStudio';
import { ProjectsManager } from './components/ProjectsManager';
import { PersonFormValues, PersonModal } from './components/PersonModal';
import { KinshipModal } from './components/KinshipModal';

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
    </div>
  );
};

export default App;
