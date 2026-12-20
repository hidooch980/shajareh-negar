import { Person } from '../types/family';
import { saveBlobFile } from './fileDownload';
import { formatLifespan, getInitials, toPersianDigits } from './persian';
import { getChildrenOf, getParentsOf, getSpousesOf } from './treeOps';
import { buildPatronymicChain } from './smartSearch';

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;

export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Word-wraps a Persian/RTL text string into at most maxLines lines,
 * adding an ellipsis if truncated.
 */
export function wrapPersianText(text: string, maxCharsPerLine = 46, maxLines = 5): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word.slice(0, maxCharsPerLine));
        current = word.slice(maxCharsPerLine);
      }
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] =
          last.length >= maxCharsPerLine - 1
            ? `${last.slice(0, maxCharsPerLine - 1)}…`
            : `${last}…`;
        return lines;
      }
    }
  }

  if (current) {
    if (lines.length < maxLines) {
      lines.push(current);
    } else {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] =
        last.length >= maxCharsPerLine - 1
          ? `${last.slice(0, maxCharsPerLine - 1)}…`
          : `${last}…`;
    }
  }
  return lines;
}

/**
 * Generates a 1080×1350 (4:5 portrait) Persian RTL heritage member card as SVG markup.
 */
export function generateMemberCardSvg(
  person: Person,
  people: Person[],
  projectTitle = 'شجره‌نامه خانوادگی'
): string {
  const isMale = person.gender === 'male';
  const accent = isMale ? '#0F5C48' : '#8C3B50';
  const accentSoft = isMale ? '#E6F2EE' : '#F8EAED';
  const gold = '#C49A45';
  const emeraldDark = '#094335';

  const parents = getParentsOf(people, person);
  const father = parents.find((p) => p.gender === 'male');
  const mother = parents.find((p) => p.gender === 'female');
  const spouses = getSpousesOf(people, person);
  const children = getChildrenOf(people, person.id);

  const lifespan = formatLifespan(person.birthDate, person.deathDate, person.isAlive);
  const patronymicChain = buildPatronymicChain(person, people);
  const initials = getInitials(person.fullName);

  // Build metadata pills (dates/places/occupation)
  const metaItems: string[] = [];
  if (person.birthPlace) metaItems.push(`زادگاه: ${person.birthPlace}`);
  if (person.residence) metaItems.push(`محل سکونت: ${person.residence}`);
  if (!person.isAlive && person.deathPlace) metaItems.push(`آرامگاه: ${person.deathPlace}`);
  if (person.occupation) metaItems.push(`پیشه: ${person.occupation}`);

  // Build relationship summary lines
  const relationRows: { label: string; value: string }[] = [];
  if (father) relationRows.push({ label: 'پدر', value: father.fullName });
  if (mother) relationRows.push({ label: 'مادر', value: mother.fullName });
  if (spouses.length > 0) {
    relationRows.push({
      label: spouses.length > 1 ? 'همسران' : 'همسر',
      value: spouses.map((s) => s.fullName).join('، '),
    });
  }
  if (children.length > 0) {
    relationRows.push({
      label: 'فرزندان',
      value: `${toPersianDigits(children.length)} فرزند`,
    });
  }

  const bioLines = person.biography ? wrapPersianText(person.biography, 44, 5) : [];

  // Avatar block (centered at y = 315, r = 112)
  const avatarY = 315;
  const avatarR = 112;
  const hasPhoto = Boolean(person.photo && person.photo.startsWith('data:image/'));
  const avatarMarkup = hasPhoto
    ? `<g>
        <circle cx="540" cy="${avatarY}" r="${avatarR + 8}" fill="none" stroke="${gold}" stroke-width="3.5" />
        <image href="${escapeXml(person.photo!)}" x="${540 - avatarR}" y="${avatarY - avatarR}" width="${avatarR * 2}" height="${avatarR * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatarClip)" />
        <circle cx="540" cy="${avatarY}" r="${avatarR}" fill="none" stroke="${accent}" stroke-width="3" />
      </g>`
    : `<g>
        <circle cx="540" cy="${avatarY}" r="${avatarR + 8}" fill="none" stroke="${gold}" stroke-width="3.5" />
        <circle cx="540" cy="${avatarY}" r="${avatarR}" fill="${accentSoft}" stroke="${accent}" stroke-width="3" />
        <text x="540" y="${avatarY + 26}" text-anchor="middle" font-size="68" font-weight="800" fill="${accent}">${escapeXml(initials)}</text>
      </g>`;

  // Name, patronymic chain & nickname positions
  const nameY = 500;
  let cursorY = nameY;
  const chainY = patronymicChain ? (cursorY += 42) : cursorY;
  const nickY = person.nickname ? (cursorY += 42) : cursorY;
  const lifespanY = cursorY + 46;
  const metaStartY = lifespanY + 44;

  const metaMarkup = metaItems
    .slice(0, 3)
    .map((item, idx) => {
      const y = metaStartY + idx * 40;
      return `<text x="540" y="${y}" text-anchor="middle" font-size="25" font-weight="600" fill="#44403C">${escapeXml(item)}</text>`;
    })
    .join('\n  ');

  const relBoxY = metaStartY + Math.min(metaItems.length, 3) * 40 + 26;
  const relBoxHeight = relationRows.length > 0 ? 44 + relationRows.length * 46 : 0;

  const relMarkup =
    relationRows.length > 0
      ? `<g>
      <rect x="96" y="${relBoxY}" width="888" height="${relBoxHeight}" rx="24" fill="#FFFFFF" stroke="#E7DEC8" stroke-width="2" />
      ${relationRows
        .map((row, idx) => {
          const y = relBoxY + 50 + idx * 46;
          return `<text x="944" y="${y}" text-anchor="end" font-size="25" font-weight="800" fill="${emeraldDark}">${escapeXml(row.label)}:</text>
      <text x="820" y="${y}" text-anchor="end" font-size="25" font-weight="600" fill="#292524">${escapeXml(row.value)}</text>`;
        })
        .join('\n      ')}
    </g>`
      : '';

  const bioStartY = relBoxY + (relBoxHeight > 0 ? relBoxHeight + 36 : 16);
  const maxBioBottom = CARD_HEIGHT - 135;
  const availableBioLines = Math.max(0, Math.floor((maxBioBottom - bioStartY - 30) / 40));
  const shownBioLines = bioLines.slice(0, Math.min(bioLines.length, Math.max(1, availableBioLines)));

  const bioMarkup =
    shownBioLines.length > 0 && bioStartY + 60 < maxBioBottom
      ? `<g>
      <line x1="220" y1="${bioStartY}" x2="860" y2="${bioStartY}" stroke="${gold}" stroke-width="1.5" opacity="0.55" />
      ${shownBioLines
        .map((line, idx) => {
          const y = bioStartY + 46 + idx * 40;
          return `<text x="540" y="${y}" text-anchor="middle" font-size="24" font-weight="500" fill="#57534E">${escapeXml(line)}</text>`;
        })
        .join('\n      ')}
    </g>`
      : '';

  // Subtle geometric heritage corner ornaments
  const cornerOrnaments = `
    <g stroke="${gold}" stroke-width="2.5" fill="none" opacity="0.85">
      <path d="M 62 110 L 62 62 L 110 62" />
      <path d="M 74 96 L 74 74 L 96 74" />
      <path d="M 1018 110 L 1018 62 L 970 62" />
      <path d="M 1006 96 L 1006 74 L 984 74" />
      <path d="M 62 1240 L 62 1288 L 110 1288" />
      <path d="M 74 1254 L 74 1276 L 96 1276" />
      <path d="M 1018 1240 L 1018 1288 L 970 1288" />
      <path d="M 1006 1254 L 1006 1276 L 984 1276" />
    </g>`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" dir="rtl">
  <defs>
    <style>
      text { font-family: 'Vazirmatn', Tahoma, Arial, sans-serif; }
    </style>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FDFBF7" />
      <stop offset="100%" stop-color="#F6F0E2" />
    </linearGradient>
    <clipPath id="avatarClip">
      <circle cx="540" cy="${avatarY}" r="${avatarR}" />
    </clipPath>
  </defs>

  <!-- Background -->
  <rect width="100%" height="100%" fill="url(#bgGrad)" />

  <!-- Emerald & Gold double heritage border -->
  <rect x="34" y="34" width="${CARD_WIDTH - 68}" height="${CARD_HEIGHT - 68}" rx="34" fill="none" stroke="${emeraldDark}" stroke-width="5" />
  <rect x="48" y="48" width="${CARD_WIDTH - 96}" height="${CARD_HEIGHT - 96}" rx="26" fill="none" stroke="${gold}" stroke-width="2" />
  ${cornerOrnaments}

  <!-- Top family tree title badge -->
  <rect x="260" y="92" width="560" height="58" rx="29" fill="${emeraldDark}" />
  <rect x="266" y="98" width="548" height="46" rx="23" fill="none" stroke="${gold}" stroke-width="1.5" opacity="0.8" />
  <text x="540" y="130" text-anchor="middle" font-size="25" font-weight="800" fill="#FDFBF7">${escapeXml(projectTitle)}</text>

  <!-- Portrait / Initials Emblem -->
  ${avatarMarkup}

  <!-- Member Name, Patronymic Chain & Nickname -->
  <text x="540" y="${nameY}" text-anchor="middle" font-size="50" font-weight="800" fill="#1C1917">${escapeXml(person.fullName)}</text>
  ${
    patronymicChain
      ? `<text x="540" y="${chainY}" text-anchor="middle" font-size="25" font-weight="700" fill="${emeraldDark}">${escapeXml(patronymicChain)}</text>`
      : ''
  }
  ${
    person.nickname
      ? `<text x="540" y="${nickY}" text-anchor="middle" font-size="30" font-weight="700" fill="#9A7228">${escapeXml(person.nickname)}</text>`
      : ''
  }

  <!-- Lifespan badge -->
  <text x="540" y="${lifespanY}" text-anchor="middle" font-size="28" font-weight="700" fill="${accent}">${escapeXml(lifespan)}</text>

  <!-- Metadata -->
  ${metaMarkup}

  <!-- Relationship summary -->
  ${relMarkup}

  <!-- Biography excerpt -->
  ${bioMarkup}

  <!-- Footer -->
  <line x1="140" y1="${CARD_HEIGHT - 106}" x2="940" y2="${CARD_HEIGHT - 106}" stroke="${gold}" stroke-width="1.5" opacity="0.45" />
  <text x="540" y="${CARD_HEIGHT - 68}" text-anchor="middle" font-size="22" font-weight="700" fill="#78716C">ساخته‌شده با شجره‌نگار</text>
</svg>`;
}

/**
 * Renders the 1080×1350 heritage member card to PNG and triggers native share or file download.
 */
export async function exportMemberCardPng(
  person: Person,
  people: Person[],
  projectTitle = 'شجره‌نامه خانوادگی'
): Promise<void> {
  const svgContent = generateMemberCardSvg(person, people, projectTitle);
  const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تبدیل کارت یادگاری به تصویر PNG ناموفق بود.'));
    };
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = CARD_WIDTH;
      canvas.height = CARD_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('مرورگر از خروجی تصویر PNG پشتیبانی نمی‌کند.'));
        return;
      }
      ctx.fillStyle = '#FDFBF7';
      ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
      ctx.drawImage(img, 0, 0, CARD_WIDTH, CARD_HEIGHT);
      URL.revokeObjectURL(url);

      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('ساخت فایل PNG کارت یادگاری ناموفق بود.'));
          return;
        }
        const safeName =
          person.fullName
            .trim()
            .replace(/[^\p{L}\p{N}_-]+/gu, '-')
            .replace(/^-+|-+$/g, '') || 'member';
        const filename = `shajareh-card-${safeName}.png`;
        void saveBlobFile(blob, filename, {
          title: `کارت یادگاری ${person.fullName}`,
        })
          .then(() => resolve())
          .catch((err) => reject(err));
      }, 'image/png');
    };
    img.src = url;
  });
}
