import { BookSettings, GalleryItem, Person } from '../types/family';
import { computeGenerations } from './treeOps';
import { extractYear, formatLifespan, generationLabel, persianCompare } from './persian';
import { buildTimeline, TimelineEvent } from './timeline';
import { isCloudAudioUrl } from './voiceMemories';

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

export interface FamilyBookStats {
  totalMembers: number;
  generationsCount: number;
  livingCount: number;
  deceasedCount: number;
  maleCount: number;
  femaleCount: number;
  topBirthPlaces: { place: string; count: number }[];
  oldestAncestors: {
    id: string;
    fullName: string;
    birthYear: string;
    lifespan: string;
    birthPlace?: string;
  }[];
  membersWithVoiceCount: number;
}

export type BookPage =
  | { kind: 'cover'; pageNumber: number }
  | { kind: 'opening'; pageNumber: number }
  | { kind: 'preface'; pageNumber: number }
  | { kind: 'toc'; pageNumber: number; entries: TocEntry[] }
  | { kind: 'tree'; pageNumber: number }
  | { kind: 'stats'; pageNumber: number; stats: FamilyBookStats }
  | {
      kind: 'chapter';
      pageNumber: number;
      generation: number;
      chapterTitle: string;
      isChapterStart: boolean;
      members: Person[];
    }
  | {
      kind: 'memorial';
      pageNumber: number;
      deceased: Person[];
      partIndex: number;
      totalParts: number;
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
  | { kind: 'index'; pageNumber: number; entries: IndexEntry[]; partIndex: number; totalParts: number }
  | { kind: 'keepsake'; pageNumber: number; keepsakeIndex: number; totalKeepsake: number };

export interface CompiledBook {
  pages: BookPage[];
  toc: TocEntry[];
  index: IndexEntry[];
  personPageMap: Record<string, number>;
  stats: FamilyBookStats;
}

function parseNumericYear(dateStr?: string): number | null {
  if (!dateStr) return null;
  const ascii = dateStr.replace(/[۰-۹]/g, (ch) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)));
  const match = ascii.match(/(\d{4})/);
  if (!match) return null;
  const yr = Number(match[1]);
  return Number.isFinite(yr) ? yr : null;
}

export function getDuplexGutterSide(
  pageNumber: number,
  duplexGutter: boolean | undefined
): 'none' | 'odd' | 'even' {
  if (!duplexGutter) return 'none';
  return pageNumber % 2 === 1 ? 'odd' : 'even';
}

export function computeFamilyBookStats(people: Person[]): FamilyBookStats {
  const genMap = computeGenerations(people);
  let maxGen = -1;
  let livingCount = 0;
  let deceasedCount = 0;
  let maleCount = 0;
  let femaleCount = 0;
  let membersWithVoiceCount = 0;
  const placeCounts = new Map<string, number>();

  for (const p of people) {
    const g = genMap.get(p.id) ?? 0;
    if (g > maxGen) maxGen = g;
    if (p.isAlive) livingCount += 1;
    else deceasedCount += 1;
    if (p.gender === 'male') maleCount += 1;
    else femaleCount += 1;

    if (p.voiceMemories?.some((v) => isCloudAudioUrl(v.audioUrl) || Boolean(v.audioUrl))) {
      membersWithVoiceCount += 1;
    }

    const place = p.birthPlace?.trim();
    if (place) {
      placeCounts.set(place, (placeCounts.get(place) ?? 0) + 1);
    }
  }

  const topBirthPlaces = [...placeCounts.entries()]
    .sort((a, b) => b[1] - a[1] || persianCompare(a[0], b[0]))
    .slice(0, 6)
    .map(([place, count]) => ({ place, count }));

  const oldestAncestors = people
    .map((p) => ({
      person: p,
      yearNum: parseNumericYear(p.birthDate),
    }))
    .filter((item): item is { person: Person; yearNum: number } => item.yearNum !== null)
    .sort((a, b) => a.yearNum - b.yearNum || persianCompare(a.person.fullName, b.person.fullName))
    .slice(0, 5)
    .map(({ person }) => ({
      id: person.id,
      fullName: person.fullName,
      birthYear: extractYear(person.birthDate),
      lifespan: formatLifespan(person.birthDate, person.deathDate, person.isAlive),
      birthPlace: person.birthPlace,
    }));

  return {
    totalMembers: people.length,
    generationsCount: people.length === 0 ? 0 : maxGen + 1,
    livingCount,
    deceasedCount,
    maleCount,
    femaleCount,
    topBirthPlaces,
    oldestAncestors,
    membersWithVoiceCount,
  };
}

export function compileBook(
  people: Person[],
  settings: BookSettings,
  gallery: GalleryItem[] = []
): CompiledBook {
  const genMap = computeGenerations(people);
  const stats = computeFamilyBookStats(people);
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
  const memorialPerPage = settings.pageSize === 'A5' ? 4 : 6;
  const indexPerPage = settings.pageSize === 'A5' ? 14 : 22;
  const eventsPerPage = settings.pageSize === 'A5' ? 10 : 14;
  const photosPerPage = settings.pageSize === 'A5' ? 2 : 4;

  const includeOpeningPage = settings.includeOpeningPage ?? true;
  const includeStatsPage = settings.includeStatsPage ?? true;
  const includeMemorialPage = settings.includeMemorialPage ?? true;
  const keepsakePagesCount = settings.keepsakePagesCount ?? 2;

  const pages: BookPage[] = [];
  const toc: TocEntry[] = [];
  const personPageMap: Record<string, number> = {};

  let pageCounter = 0;

  if (settings.includeCover) {
    pageCounter += 1;
    pages.push({ kind: 'cover', pageNumber: pageCounter });
  }

  if (includeOpeningPage) {
    pageCounter += 1;
    pages.push({ kind: 'opening', pageNumber: pageCounter });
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

  if (includeStatsPage && people.length > 0) {
    pageCounter += 1;
    pages.push({ kind: 'stats', pageNumber: pageCounter, stats });
    toc.push({
      title: 'آمار و پراکندگی خاندان',
      subtitle: 'نسل‌ها، زادگاه‌ها و پیشکسوتان تبار',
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

  // Memorial chapter for deceased ancestors/members
  if (includeMemorialPage) {
    const deceased = people
      .filter((p) => !p.isAlive)
      .sort((a, b) => {
        const ya = parseNumericYear(a.birthDate) ?? 9999;
        const yb = parseNumericYear(b.birthDate) ?? 9999;
        return ya - yb || persianCompare(a.fullName, b.fullName);
      });
    if (deceased.length > 0) {
      const totalParts = Math.ceil(deceased.length / memorialPerPage);
      let firstMemorialPage = 0;
      for (let part = 0; part < totalParts; part++) {
        pageCounter += 1;
        if (part === 0) firstMemorialPage = pageCounter;
        pages.push({
          kind: 'memorial',
          pageNumber: pageCounter,
          deceased: deceased.slice(part * memorialPerPage, (part + 1) * memorialPerPage),
          partIndex: part + 1,
          totalParts,
        });
      }
      toc.push({
        title: 'یادبود درگذشتگان خاندان',
        subtitle: `${deceased.length} بزرگوار جاودان‌یاد`,
        pageNumber: firstMemorialPage,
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

  // Handwritten family keepsake & signature pages at the end of the book
  if (keepsakePagesCount > 0) {
    let firstKeepsakePage = 0;
    for (let k = 1; k <= keepsakePagesCount; k++) {
      pageCounter += 1;
      if (k === 1) firstKeepsakePage = pageCounter;
      pages.push({
        kind: 'keepsake',
        pageNumber: pageCounter,
        keepsakeIndex: k,
        totalKeepsake: keepsakePagesCount,
      });
    }
    toc.push({
      title: 'یادگاری و دست‌خط اعضای خانواده',
      subtitle: `${keepsakePagesCount} صفحه برای ثبت یادگاری پس از چاپ`,
      pageNumber: firstKeepsakePage,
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
    stats,
  };
}
