import JSZip from 'jszip';
import { saveBlobFile } from './fileDownload';
import { BookSettings, GalleryItem, Person } from '../types/family';
import { compileBook } from './bookEngine';
import { computeGenerations, getChildrenOf, getFamilyStats, getParentsOf, getSpousesOf } from './treeOps';
import {
  formatLifespan,
  generationLabel,
  persianCompare,
  toPersianDigits,
} from './persian';

export function escapeXml(input: string | undefined | null): string {
  if (!input) return '';
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapXhtml(title: string, bodyHtml: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="fa" lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css" />
</head>
<body dir="rtl">
${bodyHtml}
</body>
</html>`;
}

const EPUB_STYLES_CSS = `
@charset "UTF-8";
html, body {
  direction: rtl;
  text-align: right;
  font-family: "Vazirmatn", "Tahoma", "B Nazanin", serif;
  line-height: 1.9;
  color: #1c1917;
  background-color: #fdfbf7;
  margin: 0;
  padding: 0;
}
body {
  padding: 1.25em 1.4em;
}
h1, h2, h3, h4 {
  color: #064e3b;
  font-weight: 800;
  line-height: 1.45;
}
.cover-box {
  border: 3px double #b8860b;
  padding: 2.2em 1.5em;
  text-align: center;
  background: #064e3b;
  color: #fef9ef;
  border-radius: 12px;
}
.cover-box h1 {
  color: #f3d28b;
  font-size: 2em;
  margin: 0.4em 0;
}
.cover-subtitle {
  color: #e7e5e4;
  font-size: 1.05em;
  margin-bottom: 1.4em;
}
.cover-meta {
  margin-top: 2em;
  font-size: 0.92em;
  color: #fde68a;
}
.opening-box {
  border: 2px solid #d4af37;
  padding: 2.4em 1.4em;
  text-align: center;
  border-radius: 12px;
  background: #faf5ea;
}
.opening-phrase {
  font-size: 1.6em;
  color: #064e3b;
  font-weight: 800;
  margin-bottom: 1.2em;
}
.opening-poem {
  font-size: 1.05em;
  color: #44403c;
  white-space: pre-line;
  line-height: 2.1;
}
.chapter-header {
  border-bottom: 2px solid #c49a45;
  padding-bottom: 0.45em;
  margin-bottom: 1.1em;
}
.chapter-sub {
  font-size: 0.88em;
  color: #78716c;
  margin-top: 0.2em;
}
.person-card {
  border: 1px solid #e7e0d2;
  border-right: 4px solid #065f46;
  border-radius: 8px;
  padding: 0.9em 1em;
  margin-bottom: 1em;
  background: #ffffff;
  page-break-inside: avoid;
}
.person-name {
  font-size: 1.15em;
  font-weight: 800;
  color: #064e3b;
  margin: 0 0 0.25em 0;
}
.person-meta {
  font-size: 0.86em;
  color: #57534e;
  margin: 0.2em 0;
}
.person-relations {
  font-size: 0.86em;
  color: #292524;
  background: #f8f5ee;
  border-radius: 6px;
  padding: 0.45em 0.65em;
  margin-top: 0.55em;
}
.person-bio {
  font-size: 0.94em;
  color: #292524;
  margin-top: 0.55em;
  white-space: pre-line;
}
.stat-grid {
  width: 100%;
  border-collapse: collapse;
  margin: 1em 0;
}
.stat-grid th, .stat-grid td {
  border: 1px solid #d6cfc0;
  padding: 0.55em 0.75em;
  text-align: right;
}
.stat-grid th {
  background: #f3ede0;
  color: #064e3b;
}
.memorial-item {
  border-bottom: 1px dashed #d6cfc0;
  padding: 0.5em 0;
}
.index-list {
  list-style: none;
  padding: 0;
  margin: 0;
}
.index-list li {
  border-bottom: 1px dotted #d6cfc0;
  padding: 0.35em 0;
  font-size: 0.92em;
}
`;

interface EpubChapter {
  id: string;
  href: string;
  title: string;
  xhtml: string;
}

export function buildEpubZip(
  people: Person[],
  settings: BookSettings,
  gallery: GalleryItem[] = []
): JSZip {
  const zip = new JSZip();

  // 1. Per EPUB 3 spec: mimetype MUST be first and MUST be stored uncompressed
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>`
  );

  // 3. Stylesheet
  zip.file('OEBPS/styles.css', EPUB_STYLES_CSS.trim());

  const compiled = compileBook(people, settings, gallery);
  const familyStats = getFamilyStats(people);
  const genMap = computeGenerations(people);
  const chapters: EpubChapter[] = [];

  const bookTitle = settings.title?.trim() || 'شجره‌نامه خاندان';
  const bookSubtitle = settings.subtitle?.trim() || '';
  const bookAuthor = settings.author?.trim() || 'گردآورنده شجره‌نگار';
  const familyName = settings.familyName?.trim() || bookTitle;
  const pubYear = settings.publicationYear?.trim() || '';

  // Chapter 1: Cover
  if (settings.includeCover) {
    const coverBody = `<section class="cover-box">
  <p style="font-size:0.9em;letter-spacing:0.05em;">میراث مکتوب خاندان</p>
  <h1>${escapeXml(bookTitle)}</h1>
  ${bookSubtitle ? `<p class="cover-subtitle">${escapeXml(bookSubtitle)}</p>` : ''}
  <p style="font-size:1.1em;font-weight:700;">خاندان ${escapeXml(familyName)}</p>
  <div class="cover-meta">
    <p>گردآورنده: ${escapeXml(bookAuthor)}</p>
    ${pubYear ? `<p>سال تدوین: ${escapeXml(toPersianDigits(pubYear))}</p>` : ''}
    <p>شامل ${escapeXml(toPersianDigits(people.length))} عضو در ${escapeXml(toPersianDigits(compiled.stats.generationsCount))} نسل</p>
  </div>
</section>`;
    chapters.push({
      id: 'cover',
      href: 'cover.xhtml',
      title: 'جلد کتاب',
      xhtml: wrapXhtml(bookTitle, coverBody),
    });
  }

  // Chapter 2: Opening Bismillah / Poem
  if (settings.includeOpeningPage !== false) {
    const openingPhrase = settings.openingPhrase?.trim() || 'به‌نام خداوند جان و خرد';
    const openingPoem =
      settings.openingPoem?.trim() ||
      'درخت دوستی بنشان که کام دل به بار آرد\nنهال دشمنی برکن که رنج بی‌شمار آرد';
    const openingBody = `<section class="opening-box">
  <p class="opening-phrase">${escapeXml(openingPhrase)}</p>
  <p class="opening-poem">${escapeXml(openingPoem)}</p>
  <p style="margin-top:2em;font-size:0.9em;color:#78716c;">تقدیم به همه نسل‌های گذشته، امروز و آینده خاندان ${escapeXml(familyName)}</p>
</section>`;
    chapters.push({
      id: 'opening',
      href: 'opening.xhtml',
      title: 'سرآغاز و تقدیم‌نامه',
      xhtml: wrapXhtml('سرآغاز و تقدیم‌نامه', openingBody),
    });
  }

  // Chapter 3: Preface & Colophon
  if (settings.includePreface) {
    const prefaceText =
      settings.preface?.trim() ||
      `این کتاب الکترونیکی با هدف حفظ نام، یاد و پیوندهای خویشاوندی خاندان ${familyName} گردآوری و تدوین شده است.`;
    const prefaceBody = `<section>
  <div class="chapter-header">
    <h2>پیشگفتار و شناسنامه کتاب</h2>
    <p class="chapter-sub">یادداشت گردآورنده</p>
  </div>
  <p style="white-space:pre-line;">${escapeXml(prefaceText)}</p>
  <hr style="border:none;border-top:1px solid #d6cfc0;margin:1.6em 0;" />
  <p class="person-meta"><strong>عنوان:</strong> ${escapeXml(bookTitle)}</p>
  <p class="person-meta"><strong>گردآورنده:</strong> ${escapeXml(bookAuthor)}</p>
  ${pubYear ? `<p class="person-meta"><strong>سال تدوین:</strong> ${escapeXml(toPersianDigits(pubYear))}</p>` : ''}
  <p class="person-meta"><strong>تهیه‌شده با:</strong> نرم‌افزار فارسی شجره‌نگار</p>
</section>`;
    chapters.push({
      id: 'preface',
      href: 'preface.xhtml',
      title: 'پیشگفتار و شناسنامه',
      xhtml: wrapXhtml('پیشگفتار و شناسنامه', prefaceBody),
    });
  }

  // Chapter 4+: Generational Chapters
  if (settings.includeChapters && people.length > 0) {
    const grouped = new Map<number, Person[]>();
    for (const p of people) {
      const g = genMap.get(p.id) ?? 0;
      const list = grouped.get(g) ?? [];
      list.push(p);
      grouped.set(g, list);
    }
    const sortedGens = [...grouped.keys()].sort((a, b) => a - b);

    for (const g of sortedGens) {
      const members = [...(grouped.get(g) ?? [])].sort((a, b) =>
        persianCompare(a.fullName, b.fullName)
      );
      const label = generationLabel(g);
      const cardsHtml = members
        .map((p) => {
          const parents = getParentsOf(people, p);
          const spouses = getSpousesOf(people, p);
          const children = getChildrenOf(people, p.id);
          const lifespan = formatLifespan(p.birthDate, p.deathDate, p.isAlive);

          const relLines: string[] = [];
          if (parents.length > 0) {
            relLines.push(
              `<strong>والدین:</strong> ${escapeXml(parents.map((x) => x.fullName).join(' و '))}`
            );
          }
          if (spouses.length > 0) {
            relLines.push(
              `<strong>همسر:</strong> ${escapeXml(spouses.map((x) => x.fullName).join('، '))}`
            );
          }
          if (children.length > 0) {
            relLines.push(
              `<strong>فرزندان:</strong> ${escapeXml(children.map((x) => x.fullName).join('، '))}`
            );
          }

          const metaBits: string[] = [lifespan];
          if (p.birthPlace) metaBits.push(`زادگاه: ${p.birthPlace}`);
          if (p.residence) metaBits.push(`محل سکونت: ${p.residence}`);
          if (p.clan) metaBits.push(`طایفه: ${p.clan}`);
          if (p.subBranch) metaBits.push(`تیره: ${p.subBranch}`);
          if (p.occupation) metaBits.push(`پیشه: ${p.occupation}`);

          return `  <article class="person-card" id="person-${escapeXml(p.id)}">
    <h3 class="person-name">${escapeXml(p.fullName)}${p.nickname ? ` <span style="font-weight:400;font-size:0.85em;color:#78716c;">(${escapeXml(p.nickname)})</span>` : ''}</h3>
    <p class="person-meta">${escapeXml(metaBits.join(' • '))}</p>
    ${relLines.length > 0 ? `<div class="person-relations">${relLines.join('<br />')}</div>` : ''}
    ${p.biography ? `<p class="person-bio">${escapeXml(p.biography)}</p>` : ''}
  </article>`;
        })
        .join('\n');

      const chapterBody = `<section>
  <div class="chapter-header">
    <h2>فصل ${escapeXml(label)}</h2>
    <p class="chapter-sub">${escapeXml(toPersianDigits(members.length))} عضو ثبت‌شده در این نسل</p>
  </div>
${cardsHtml}
</section>`;

      chapters.push({
        id: `gen-${g}`,
        href: `chapter-${g}.xhtml`,
        title: `فصل ${label}`,
        xhtml: wrapXhtml(`فصل ${label}`, chapterBody),
      });
    }
  }

  // Memorial & Family Stats chapter
  const includeMemorial = settings.includeMemorialPage !== false;
  const includeStats = settings.includeStatsPage !== false;
  if (includeMemorial || includeStats) {
    const deceased = people
      .filter((p) => !p.isAlive)
      .sort((a, b) => persianCompare(a.fullName, b.fullName));

    const statsSection = includeStats
      ? `  <h3>آمار و نمای کلی خاندان</h3>
  <table class="stat-grid">
    <tbody>
      <tr><th>تعداد کل اعضای ثبت‌شده</th><td>${escapeXml(toPersianDigits(compiled.stats.totalMembers))} نفر</td></tr>
      <tr><th>تعداد نسل‌ها</th><td>${escapeXml(toPersianDigits(compiled.stats.generationsCount))} نسل</td></tr>
      <tr><th>اعضای در قید حیات</th><td>${escapeXml(toPersianDigits(compiled.stats.livingCount))} نفر</td></tr>
      <tr><th>درگذشتگان</th><td>${escapeXml(toPersianDigits(compiled.stats.deceasedCount))} نفر</td></tr>
      <tr><th>پیوندهای زناشویی ثبت‌شده</th><td>${escapeXml(toPersianDigits(familyStats.couplesCount))} پیوند</td></tr>
    </tbody>
  </table>`
      : '';

    const memorialSection =
      includeMemorial && deceased.length > 0
        ? `  <h3 style="margin-top:1.5em;">یادبود درگذشتگان خاندان</h3>
  <p class="chapter-sub">یاد و نام رفتگان خاندان گرامی باد</p>
  ${deceased
    .map(
      (p) =>
        `<div class="memorial-item"><strong>${escapeXml(p.fullName)}</strong> — ${escapeXml(
          formatLifespan(p.birthDate, p.deathDate, false)
        )}${p.deathPlace ? ` • ${escapeXml(p.deathPlace)}` : ''}</div>`
    )
    .join('\n  ')}`
        : '';

    if (statsSection || memorialSection) {
      const memBody = `<section>
  <div class="chapter-header">
    <h2>آمار خاندان و یادبود درگذشتگان</h2>
  </div>
${statsSection}
${memorialSection}
</section>`;
      chapters.push({
        id: 'memorial-stats',
        href: 'memorial-stats.xhtml',
        title: 'آمار خاندان و یادبود درگذشتگان',
        xhtml: wrapXhtml('آمار خاندان و یادبود درگذشتگان', memBody),
      });
    }
  }

  // Alphabetical Index chapter
  if (settings.includeIndex && people.length > 0) {
    const sortedAll = [...people].sort((a, b) => persianCompare(a.fullName, b.fullName));
    const itemsHtml = sortedAll
      .map((p) => {
        const g = genMap.get(p.id) ?? 0;
        const life = formatLifespan(p.birthDate, p.deathDate, p.isAlive);
        return `    <li><strong>${escapeXml(p.fullName)}</strong> — ${escapeXml(generationLabel(g))} (${escapeXml(life)})</li>`;
      })
      .join('\n');

    const indexBody = `<section>
  <div class="chapter-header">
    <h2>نمایه الفبایی اعضا</h2>
    <p class="chapter-sub">فهرست کامل ${escapeXml(toPersianDigits(sortedAll.length))} عضو به ترتیب حروف الفبا</p>
  </div>
  <ul class="index-list">
${itemsHtml}
  </ul>
</section>`;
    chapters.push({
      id: 'index',
      href: 'index.xhtml',
      title: 'نمایه الفبایی اعضا',
      xhtml: wrapXhtml('نمایه الفبایی اعضا', indexBody),
    });
  }

  // Ensure at least one chapter exists so EPUB spine is never empty
  if (chapters.length === 0) {
    chapters.push({
      id: 'empty',
      href: 'chapter-0.xhtml',
      title: bookTitle,
      xhtml: wrapXhtml(bookTitle, `<section><h1>${escapeXml(bookTitle)}</h1><p>هنوز عضوی در این شجره‌نامه ثبت نشده است.</p></section>`),
    });
  }

  // Add chapter files to OEBPS/
  for (const ch of chapters) {
    zip.file(`OEBPS/${ch.href}`, ch.xhtml);
  }

  // 4. OEBPS/nav.xhtml (EPUB 3 Table of Contents)
  const navItems = chapters
    .map((ch) => `      <li><a href="${escapeXml(ch.href)}">${escapeXml(ch.title)}</a></li>`)
    .join('\n');
  const navXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="fa" lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>فهرست مطالب</title>
  <link rel="stylesheet" type="text/css" href="styles.css" />
</head>
<body dir="rtl">
  <nav epub:type="toc" id="toc">
    <h1>فهرست مطالب</h1>
    <ol>
${navItems}
    </ol>
  </nav>
</body>
</html>`;
  zip.file('OEBPS/nav.xhtml', navXhtml);

  // 5. OEBPS/content.opf (EPUB 3 package document with RTL page progression)
  const bookUid = `urn:uuid:shajareh-negar-${Date.now().toString(36)}`;
  const modifiedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const manifestItems = [
    '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />',
    '    <item id="css" href="styles.css" media-type="text/css" />',
    ...chapters.map(
      (ch) =>
        `    <item id="${escapeXml(ch.id)}" href="${escapeXml(ch.href)}" media-type="application/xhtml+xml" />`
    ),
  ].join('\n');

  const spineItems = chapters
    .map((ch) => `    <itemref idref="${escapeXml(ch.id)}" />`)
    .join('\n');

  const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="fa" dir="rtl">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(bookUid)}</dc:identifier>
    <dc:title>${escapeXml(bookTitle)}</dc:title>
    <dc:creator>${escapeXml(bookAuthor)}</dc:creator>
    <dc:language>fa</dc:language>
    <meta property="dcterms:modified">${escapeXml(modifiedIso)}</meta>
  </metadata>
  <manifest>
${manifestItems}
  </manifest>
  <spine page-progression-direction="rtl">
${spineItems}
  </spine>
</package>`;
  zip.file('OEBPS/content.opf', contentOpf);

  return zip;
}

export async function generateEpubBytes(
  people: Person[],
  settings: BookSettings,
  gallery: GalleryItem[] = []
): Promise<Uint8Array> {
  const zip = buildEpubZip(people, settings, gallery);
  return zip.generateAsync({
    type: 'uint8array',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function generateEpubBlob(
  people: Person[],
  settings: BookSettings,
  gallery: GalleryItem[] = []
): Promise<Blob> {
  const bytes = await generateEpubBytes(people, settings, gallery);
  return new Blob([bytes as BlobPart], { type: 'application/epub+zip' });
}

export async function downloadProjectEpub(
  people: Person[],
  settings: BookSettings,
  gallery: GalleryItem[] = []
): Promise<string> {
  const blob = await generateEpubBlob(people, settings, gallery);
  const safeName = (settings.familyName || settings.title || 'shajareh-negar')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '-')
    .slice(0, 60);
  const filename = `${safeName || 'shajareh-negar'}.epub`;
  await saveBlobFile(blob, filename, { title: settings.title || 'کتاب شجره‌نامه' });
  return filename;
}
