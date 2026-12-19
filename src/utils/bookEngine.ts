import { BookSettings, GalleryItem, Person } from '../types/family';
import { computeGenerations } from './treeOps';
import { formatLifespan, generationLabel, persianCompare } from './persian';
import { buildTimeline, TimelineEvent } from './timeline';

export interface TocEntry {
  title: string;
  subtitle?: string;
  pageNumber: number;
}

export interface IndexEntry {
  personId: string;
  fullName: string;
  nickname?: string;
  generationLabel: string;
  lifespan: string;
  pageNumber: number;
}

export type BookPage =
  | { kind: 'cover'; pageNumber: number }
  | { kind: 'preface'; pageNumber: number }
  | { kind: 'toc'; pageNumber: number; entries: TocEntry[] }
  | { kind: 'tree'; pageNumber: number }
  | {
      kind: 'chapter';
      pageNumber: number;
      generation: number;
      chapterTitle: string;
      isChapterStart: boolean;
      members: Person[];
    }
  | {
      kind: 'timeline';
      pageNumber: number;
      events: TimelineEvent[];
      partIndex: number;
      totalParts: number;
    }
  | {
      kind: 'gallery';
      pageNumber: number;
      items: GalleryItem[];
      partIndex: number;
      totalParts: number;
    }
  | { kind: 'index'; pageNumber: number; entries: IndexEntry[]; partIndex: number; totalParts: number };

export interface CompiledBook {
  pages: BookPage[];
  toc: TocEntry[];
  index: IndexEntry[];
  personPageMap: Record<string, number>;
}

export function compileBook(
  people: Person[],
  settings: BookSettings,
  gallery: GalleryItem[] = []
): CompiledBook {
  const genMap = computeGenerations(people);
  const byGen = new Map<number, Person[]>();
  let maxGen = 0;

  for (const p of people) {
    const g = genMap.get(p.id) ?? 0;
    if (g > maxGen) maxGen = g;
    const arr = byGen.get(g) ?? [];
    arr.push(p);
    byGen.set(g, arr);
  }

  for (const [g, list] of byGen.entries()) {
    byGen.set(
      g,
      [...list].sort((a, b) => persianCompare(a.fullName, b.fullName))
    );
  }

  const membersPerPage = settings.pageSize === 'A5' ? 2 : 3;
  const indexPerPage = settings.pageSize === 'A5' ? 14 : 22;
  const eventsPerPage = settings.pageSize === 'A5' ? 10 : 14;
  const photosPerPage = settings.pageSize === 'A5' ? 2 : 4;

  const pages: BookPage[] = [];
  const toc: TocEntry[] = [];
  const personPageMap: Record<string, number> = {};

  let pageCounter = 0;

  if (settings.includeCover) {
    pageCounter += 1;
    pages.push({ kind: 'cover', pageNumber: pageCounter });
  }

  if (settings.includePreface) {
    pageCounter += 1;
    pages.push({ kind: 'preface', pageNumber: pageCounter });
    toc.push({
      title: 'شناسنامه و مقدمه',
      subtitle: 'سخن گردآورنده و پیشینه خاندان',
      pageNumber: pageCounter,
    });
  }

  let tocPageIndex = -1;
  if (settings.includeToc) {
    pageCounter += 1;
    tocPageIndex = pages.length;
    pages.push({ kind: 'toc', pageNumber: pageCounter, entries: [] });
  }

  if (settings.includeTreeDiagram) {
    pageCounter += 1;
    pages.push({ kind: 'tree', pageNumber: pageCounter });
    toc.push({
      title: 'نمودار جامع شجره‌نامه',
      subtitle: 'نمای تصویری پیوندهای خاندان',
      pageNumber: pageCounter,
    });
  }

  if (settings.includeChapters && people.length > 0) {
    for (let g = 0; g <= maxGen; g++) {
      const members = byGen.get(g) ?? [];
      if (members.length === 0) continue;

      const chapterTitle = `فصل ${generationLabel(g)}`;
      let firstPageOfChapter = 0;

      for (let i = 0; i < members.length; i += membersPerPage) {
        pageCounter += 1;
        if (i === 0) firstPageOfChapter = pageCounter;
        const chunk = members.slice(i, i + membersPerPage);
        for (const m of chunk) {
          personPageMap[m.id] = pageCounter;
        }
        pages.push({
          kind: 'chapter',
          pageNumber: pageCounter,
          generation: g,
          chapterTitle,
          isChapterStart: i === 0,
          members: chunk,
        });
      }

      toc.push({
        title: chapterTitle,
        subtitle: `${members.length} عضو`,
        pageNumber: firstPageOfChapter,
      });
    }
  }

  // Chronological Timeline chapter
  if (settings.includeTimeline) {
    const events = buildTimeline(people, gallery);
    if (events.length > 0) {
      const totalParts = Math.ceil(events.length / eventsPerPage);
      let firstTimelinePage = 0;
      for (let part = 0; part < totalParts; part++) {
        pageCounter += 1;
        if (part === 0) firstTimelinePage = pageCounter;
        pages.push({
          kind: 'timeline',
          pageNumber: pageCounter,
          events: events.slice(part * eventsPerPage, (part + 1) * eventsPerPage),
          partIndex: part + 1,
          totalParts,
        });
      }
      toc.push({
        title: 'خط زمانی خاندان',
        subtitle: `${events.length} رویداد تاریخی ثبت‌شده`,
        pageNumber: firstTimelinePage,
      });
    }
  }

  // Family Photo Gallery chapter
  if (settings.includeGallery && gallery.length > 0) {
    const totalParts = Math.ceil(gallery.length / photosPerPage);
    let firstGalleryPage = 0;
    for (let part = 0; part < totalParts; part++) {
      pageCounter += 1;
      if (part === 0) firstGalleryPage = pageCounter;
      pages.push({
        kind: 'gallery',
        pageNumber: pageCounter,
        items: gallery.slice(part * photosPerPage, (part + 1) * photosPerPage),
        partIndex: part + 1,
        totalParts,
      });
    }
    toc.push({
      title: 'گالری تصاویر خاندان',
      subtitle: `${gallery.length} تصویر یادگاری`,
      pageNumber: firstGalleryPage,
    });
  }

  const sortedAll = [...people].sort((a, b) => persianCompare(a.fullName, b.fullName));
  const indexEntries: IndexEntry[] = sortedAll.map((p) => {
    const g = genMap.get(p.id) ?? 0;
    return {
      personId: p.id,
      fullName: p.fullName,
      nickname: p.nickname,
      generationLabel: generationLabel(g),
      lifespan: formatLifespan(p.birthDate, p.deathDate, p.isAlive),
      pageNumber: personPageMap[p.id] ?? 0,
    };
  });

  if (settings.includeIndex && indexEntries.length > 0) {
    const totalParts = Math.ceil(indexEntries.length / indexPerPage);
    let firstIndexPage = 0;
    for (let part = 0; part < totalParts; part++) {
      pageCounter += 1;
      if (part === 0) firstIndexPage = pageCounter;
      const chunk = indexEntries.slice(part * indexPerPage, (part + 1) * indexPerPage);
      pages.push({
        kind: 'index',
        pageNumber: pageCounter,
        entries: chunk,
        partIndex: part + 1,
        totalParts,
      });
    }
    toc.push({
      title: 'نمایه الفبایی اعضا',
      subtitle: 'فهرست نام‌ها به ترتیب حروف الفبا',
      pageNumber: firstIndexPage,
    });
  }

  if (tocPageIndex !== -1) {
    const tocPage = pages[tocPageIndex];
    if (tocPage.kind === 'toc') {
      tocPage.entries = toc;
    }
  }

  return {
    pages,
    toc,
    index: indexEntries,
    personPageMap,
  };
}
