import { FamilyProject, Person, TreeLayout } from '../types/family';
import { computeTreeLayout } from './layoutEngine';
import { saveBlobFile } from './fileDownload';
import { formatLifespan, getInitials, toPersianDigits } from './persian';
import { formatJalaliDatePersian, getTodayJalali } from './solarReminders';

export type PosterPaperSize = 'A3' | 'A1' | 'AUTO';
export type PosterOrientation = 'landscape' | 'portrait';
export type PosterTheme = 'royal' | 'emerald' | 'minimal';

export interface PosterOptions {
  paperSize: PosterPaperSize;
  orientation: PosterOrientation;
  theme: PosterTheme;
  title?: string;
  subtitle?: string;
  showDates?: boolean;
  showClan?: boolean;
  showFooter?: boolean;
  dateLabel?: string;
}

export interface PosterDimensions {
  widthMm: number;
  heightMm: number;
  viewBoxWidth: number;
  viewBoxHeight: number;
  cssPageSize: string;
}

export interface WallPosterResult {
  svg: string;
  dimensions: PosterDimensions;
  memberCount: number;
  generationCount: number;
}

interface PosterThemePalette {
  id: PosterTheme;
  label: string;
  desc: string;
  bg: string;
  frameOuter: string;
  frameInner: string;
  cornerAccent: string;
  bannerBg: string;
  bannerBorder: string;
  titleColor: string;
  subtitleColor: string;
  edgeColor: string;
  marriageColor: string;
  cardBg: string;
  cardBorderMale: string;
  cardBorderFemale: string;
  avatarBgMale: string;
  avatarBgFemale: string;
  nameColor: string;
  metaColor: string;
  clanBg: string;
  clanText: string;
  footerBg: string;
  footerText: string;
}

export const POSTER_THEMES: Record<PosterTheme, PosterThemePalette> = {
  royal: {
    id: 'royal',
    label: 'سلطنتی لاجوردی و طلایی',
    desc: 'زمینه لاجوردی اصیل با تذهیب و قاب طلایی',
    bg: '#0B1A38',
    frameOuter: '#D8B15B',
    frameInner: '#8F7338',
    cornerAccent: '#F3D28B',
    bannerBg: '#122650',
    bannerBorder: '#D8B15B',
    titleColor: '#F8E5B0',
    subtitleColor: '#CBD8EE',
    edgeColor: '#D8B15B',
    marriageColor: '#F3D28B',
    cardBg: '#FFFDF8',
    cardBorderMale: '#1E3A6D',
    cardBorderFemale: '#8A3B5E',
    avatarBgMale: '#E8EEF8',
    avatarBgFemale: '#F7E7EF',
    nameColor: '#111827',
    metaColor: '#4B5563',
    clanBg: '#FEF3C7',
    clanText: '#92400E',
    footerBg: '#102247',
    footerText: '#D8B15B',
  },
  emerald: {
    id: 'emerald',
    label: 'زمردی ایرانی',
    desc: 'کاغذ کرم اصیل با قاب زمردی و زرکوب',
    bg: '#FAF6EC',
    frameOuter: '#0B4F3E',
    frameInner: '#C49A45',
    cornerAccent: '#C49A45',
    bannerBg: '#06372C',
    bannerBorder: '#C49A45',
    titleColor: '#F3D28B',
    subtitleColor: '#D6EBE3',
    edgeColor: '#7C6948',
    marriageColor: '#C49A45',
    cardBg: '#FFFFFF',
    cardBorderMale: '#0F5C48',
    cardBorderFemale: '#9B4D5E',
    avatarBgMale: '#E6F2EE',
    avatarBgFemale: '#F8EAED',
    nameColor: '#1C1917',
    metaColor: '#57534E',
    clanBg: '#E6F4F1',
    clanText: '#0F5C48',
    footerBg: '#F1E9D6',
    footerText: '#0B4F3E',
  },
  minimal: {
    id: 'minimal',
    label: 'مدرن مینیمال',
    desc: 'سفید یکدست و کم‌مصرف برای چاپ اقتصادی',
    bg: '#FFFFFF',
    frameOuter: '#1F2937',
    frameInner: '#9CA3AF',
    cornerAccent: '#374151',
    bannerBg: '#F9FAFB',
    bannerBorder: '#D1D5DB',
    titleColor: '#111827',
    subtitleColor: '#4B5563',
    edgeColor: '#6B7280',
    marriageColor: '#374151',
    cardBg: '#FFFFFF',
    cardBorderMale: '#1F2937',
    cardBorderFemale: '#7C2D52',
    avatarBgMale: '#F3F4F6',
    avatarBgFemale: '#FDF2F8',
    nameColor: '#111827',
    metaColor: '#4B5563',
    clanBg: '#F3F4F6',
    clanText: '#374151',
    footerBg: '#F9FAFB',
    footerText: '#4B5563',
  },
};

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateText(str: string, maxChars: number): string {
  const trimmed = str.trim();
  if (trimmed.length <= maxChars) return trimmed;
  return trimmed.slice(0, Math.max(1, maxChars - 1)) + '…';
}

export function getPosterDimensions(
  paperSize: PosterPaperSize,
  orientation: PosterOrientation,
  layout?: TreeLayout
): PosterDimensions {
  if (paperSize === 'A3') {
    const widthMm = orientation === 'landscape' ? 420 : 297;
    const heightMm = orientation === 'landscape' ? 297 : 420;
    const pxPerMm = 4;
    return {
      widthMm,
      heightMm,
      viewBoxWidth: widthMm * pxPerMm,
      viewBoxHeight: heightMm * pxPerMm,
      cssPageSize: widthMm + 'mm ' + heightMm + 'mm',
    };
  }

  if (paperSize === 'A1') {
    const widthMm = orientation === 'landscape' ? 841 : 594;
    const heightMm = orientation === 'landscape' ? 594 : 841;
    const pxPerMm = 3;
    return {
      widthMm,
      heightMm,
      viewBoxWidth: widthMm * pxPerMm,
      viewBoxHeight: heightMm * pxPerMm,
      cssPageSize: widthMm + 'mm ' + heightMm + 'mm',
    };
  }

  const rawW = Math.max(960, Math.ceil((layout?.width ?? 900) + 180));
  const rawH = Math.max(680, Math.ceil((layout?.height ?? 560) + 320));
  const widthMm = Math.max(210, Math.round(rawW / 3.78));
  const heightMm = Math.max(148, Math.round(rawH / 3.78));
  return {
    widthMm,
    heightMm,
    viewBoxWidth: rawW,
    viewBoxHeight: rawH,
    cssPageSize: widthMm + 'mm ' + heightMm + 'mm',
  };
}

function renderCornerOrnament(x: number, y: number, color: string): string {
  return (
    '<g transform="translate(' + x + ', ' + y + ')">' +
    '<polygon points="0,-12 12,0 0,12 -12,0" fill="none" stroke="' + color + '" stroke-width="2" />' +
    '<polygon points="0,-6 6,0 0,6 -6,0" fill="' + color + '" opacity="0.85" />' +
    '</g>'
  );
}

export function buildWallPosterSvg(
  project: FamilyProject,
  people: Person[],
  options: PosterOptions
): WallPosterResult {
  const palette = POSTER_THEMES[options.theme] ?? POSTER_THEMES.royal;
  const layout = computeTreeLayout(people);
  const dimensions = getPosterDimensions(options.paperSize, options.orientation, layout);
  const { viewBoxWidth: W, viewBoxHeight: H, widthMm, heightMm } = dimensions;

  const showDates = options.showDates !== false;
  const showClan = options.showClan !== false;
  const showFooter = options.showFooter !== false;
  const dateLabel = options.dateLabel ?? formatJalaliDatePersian(getTodayJalali());
  const generationCount = people.length > 0 ? layout.maxGeneration + 1 : 0;

  const defaultTitle = project.name.includes('شجره‌نامه')
    ? project.name
    : 'شجره‌نامه خاندان ' + project.name;
  const title = options.title?.trim() || defaultTitle;
  const subtitle =
    options.subtitle?.trim() ||
    toPersianDigits(people.length) +
      ' عضو • ' +
      toPersianDigits(generationCount) +
      ' نسل • ' +
      dateLabel;

  const outerPad = Math.round(Math.min(W, H) * 0.022);
  const innerPad = outerPad + 10;
  const headerH = Math.round(Math.min(138, Math.max(96, H * 0.1)));
  const footerH = showFooter ? Math.round(Math.min(54, Math.max(38, H * 0.042))) : 0;

  const safeTop = innerPad + headerH + 22;
  const safeBottom = H - innerPad - footerH - 22;
  const safeLeft = innerPad + 26;
  const safeRight = W - innerPad - 26;
  const availW = Math.max(100, safeRight - safeLeft);
  const availH = Math.max(100, safeBottom - safeTop);

  let treeContent = '';
  if (people.length === 0 || layout.nodes.length === 0) {
    treeContent =
      '<g>' +
      '<text x="' + W / 2 + '" y="' + (safeTop + safeBottom) / 2 + '" text-anchor="middle" font-size="24" font-weight="700" fill="' + palette.subtitleColor + '">هنوز عضوی در این شجره‌نامه ثبت نشده است</text>' +
      '</g>';
  } else {
    const scaleX = availW / Math.max(1, layout.width);
    const scaleY = availH / Math.max(1, layout.height);
    const scale = Math.min(1.65, scaleX, scaleY);
    const scaledW = layout.width * scale;
    const scaledH = layout.height * scale;
    const tx = Math.round((safeLeft + (availW - scaledW) / 2) * 10) / 10;
    const ty = Math.round((safeTop + (availH - scaledH) / 2) * 10) / 10;

    const edgePaths = layout.edges
      .map(
        (e) =>
          '<path d="' + e.path + '" fill="none" stroke="' + palette.edgeColor + '" stroke-width="2.2" stroke-linecap="round" opacity="0.9" />'
      )
      .join('\n      ');

    const spouseLines = layout.spouseLinks
      .map((s) => {
        const isEnded = s.status === 'divorced' || s.status === 'widowed';
        const dash = isEnded ? 'stroke-dasharray="5 4"' : 'stroke-dasharray="4 3"';
        if (s.path) {
          return '<path d="' + s.path + '" fill="none" stroke="' + palette.marriageColor + '" stroke-width="2.4" ' + dash + ' />';
        }
        return '<line x1="' + s.x1 + '" y1="' + s.y1 + '" x2="' + s.x2 + '" y2="' + s.y2 + '" stroke="' + palette.marriageColor + '" stroke-width="2.4" ' + dash + ' />';
      })
      .join('\n      ');

    const nodeCards = layout.nodes
      .map((n) => {
        const p = n.person;
        const isMale = p.gender === 'male';
        const accent = isMale ? palette.cardBorderMale : palette.cardBorderFemale;
        const avatarBg = isMale ? palette.avatarBgMale : palette.avatarBgFemale;
        const initials = getInitials(p.fullName);
        const displayName = truncateText(p.fullName, 22);
        const lifespan = showDates ? formatLifespan(p.birthDate, p.deathDate, p.isAlive) : '';
        const clanLabel =
          showClan && p.clan
            ? truncateText(p.subBranch ? p.clan + ' / ' + p.subBranch : p.clan, 20)
            : '';
        const cx = n.x + n.width - 28;
        const cy = n.y + n.height / 2 + 2;
        const textX = n.x + n.width - 54;

        const parts = [
          '<g>',
          '  <rect x="' + n.x + '" y="' + n.y + '" width="' + n.width + '" height="' + n.height + '" rx="12" fill="' + palette.cardBg + '" stroke="' + accent + '" stroke-width="1.8" />',
          '  <rect x="' + n.x + '" y="' + n.y + '" width="' + n.width + '" height="6" rx="3" fill="' + accent + '" />',
          '  <circle cx="' + cx + '" cy="' + cy + '" r="19" fill="' + avatarBg + '" stroke="' + accent + '" stroke-width="1.2" />',
          '  <text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" font-size="12.5" font-weight="800" fill="' + accent + '">' + escapeXml(initials) + '</text>',
          '  <text x="' + textX + '" y="' + (n.y + 34) + '" text-anchor="end" font-size="12.5" font-weight="800" fill="' + palette.nameColor + '">' + escapeXml(displayName) + '</text>',
        ];
        if (lifespan) {
          parts.push(
            '  <text x="' + textX + '" y="' + (n.y + 56) + '" text-anchor="end" font-size="10.2" font-weight="500" fill="' + palette.metaColor + '">' + escapeXml(lifespan) + '</text>'
          );
        }
        if (clanLabel) {
          parts.push(
            '  <rect x="' + (n.x + 12) + '" y="' + (n.y + 68) + '" width="' + Math.max(52, n.width - 66) + '" height="20" rx="10" fill="' + palette.clanBg + '" />',
            '  <text x="' + (textX - 4) + '" y="' + (n.y + 81.5) + '" text-anchor="end" font-size="9.2" font-weight="700" fill="' + palette.clanText + '">' + escapeXml(clanLabel) + '</text>'
          );
        }
        parts.push(
          '  <circle cx="' + (n.x + 14) + '" cy="' + (n.y + 20) + '" r="4" fill="' + (p.isAlive ? '#10B981' : '#9CA3AF') + '" />',
          '</g>'
        );
        return parts.join('\n      ');
      })
      .join('\n      ');

    treeContent =
      '<g transform="translate(' + tx + ', ' + ty + ') scale(' + Math.round(scale * 1000) / 1000 + ')">\n' +
      '      ' + edgePaths + '\n' +
      '      ' + spouseLines + '\n' +
      '      ' + nodeCards + '\n' +
      '    </g>';
  }

  const bannerX = innerPad + 24;
  const bannerY = innerPad + 14;
  const bannerW = W - (innerPad + 24) * 2;
  const titleFontSize = Math.round(Math.min(38, Math.max(24, headerH * 0.34)));
  const subtitleFontSize = Math.round(Math.min(18, Math.max(13, headerH * 0.16)));

  const paperLabel = options.paperSize === 'AUTO' ? 'استاندارد' : options.paperSize;
  const footerSvg = showFooter
    ? '<g>\n' +
      '    <rect x="' + (innerPad + 24) + '" y="' + (H - innerPad - footerH - 8) + '" width="' + (W - (innerPad + 24) * 2) + '" height="' + footerH + '" rx="10" fill="' + palette.footerBg + '" opacity="0.92" />\n' +
      '    <text x="' + W / 2 + '" y="' + (H - innerPad - footerH / 2 - 3) + '" text-anchor="middle" font-size="13.5" font-weight="700" fill="' + palette.footerText + '">تولید شده با شجره‌نگار • چاپ ' + paperLabel + ' (' + toPersianDigits(widthMm) + ' × ' + toPersianDigits(heightMm) + ' میلی‌متر) • ' + escapeXml(dateLabel) + '</text>\n' +
      '  </g>'
    : '';

  const svg = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + widthMm + 'mm" height="' + heightMm + 'mm" dir="rtl">',
    '  <defs>',
    '    <style>',
    "      text { font-family: 'Vazirmatn', 'Vazir', Tahoma, Arial, sans-serif; }",
    '    </style>',
    '  </defs>',
    '  <rect width="' + W + '" height="' + H + '" fill="' + palette.bg + '" />',
    '  <rect x="' + outerPad + '" y="' + outerPad + '" width="' + (W - outerPad * 2) + '" height="' + (H - outerPad * 2) + '" rx="18" fill="none" stroke="' + palette.frameOuter + '" stroke-width="4" />',
    '  <rect x="' + innerPad + '" y="' + innerPad + '" width="' + (W - innerPad * 2) + '" height="' + (H - innerPad * 2) + '" rx="12" fill="none" stroke="' + palette.frameInner + '" stroke-width="1.8" opacity="0.85" />',
    '  ' + renderCornerOrnament(innerPad, innerPad, palette.cornerAccent),
    '  ' + renderCornerOrnament(W - innerPad, innerPad, palette.cornerAccent),
    '  ' + renderCornerOrnament(innerPad, H - innerPad, palette.cornerAccent),
    '  ' + renderCornerOrnament(W - innerPad, H - innerPad, palette.cornerAccent),
    '  <g>',
    '    <rect x="' + bannerX + '" y="' + bannerY + '" width="' + bannerW + '" height="' + headerH + '" rx="14" fill="' + palette.bannerBg + '" stroke="' + palette.bannerBorder + '" stroke-width="2" />',
    '    <text x="' + W / 2 + '" y="' + (bannerY + Math.round(headerH * 0.48)) + '" text-anchor="middle" font-size="' + titleFontSize + '" font-weight="900" fill="' + palette.titleColor + '">' + escapeXml(title) + '</text>',
    '    <text x="' + W / 2 + '" y="' + (bannerY + Math.round(headerH * 0.8)) + '" text-anchor="middle" font-size="' + subtitleFontSize + '" font-weight="600" fill="' + palette.subtitleColor + '">' + escapeXml(subtitle) + '</text>',
    '  </g>',
    '  ' + treeContent,
    footerSvg ? '  ' + footerSvg : '',
    '</svg>',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    svg,
    dimensions,
    memberCount: people.length,
    generationCount,
  };
}

export async function downloadWallPosterSvg(svg: string, filename: string): Promise<void> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  await saveBlobFile(blob, filename.endsWith('.svg') ? filename : filename + '.svg', {
    title: 'پوستر برداری شجره‌نامه (SVG)',
  });
}

export async function downloadWallPosterPng(
  svg: string,
  dimensions: PosterDimensions,
  filename: string
): Promise<void> {
  const targetMaxDim = 4200;
  const aspect = dimensions.viewBoxWidth / Math.max(1, dimensions.viewBoxHeight);
  let width = Math.min(targetMaxDim, Math.max(2400, dimensions.viewBoxWidth * 2));
  let height = Math.round(width / aspect);
  if (height > targetMaxDim) {
    height = targetMaxDim;
    width = Math.round(height * aspect);
  }

  const rasterSvg = svg
    .replace(/width="[^"]+mm"/, 'width="' + width + '"')
    .replace(/height="[^"]+mm"/, 'height="' + height + '"');

  const blob = new Blob([rasterSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('PNG_RENDER_FAILED'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PNG_BLOB_FAILED'))),
        'image/png',
        0.96
      );
    });

    await saveBlobFile(pngBlob, filename.endsWith('.png') ? filename : filename + '.png', {
      title: 'پوستر شجره‌نامه باکیفیت (PNG)',
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function printWallPosterPdf(svg: string, dimensions: PosterDimensions): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const STYLE_ID = 'shajareh-poster-print-style';
  const ROOT_ID = 'shajareh-poster-print-root';

  document.getElementById(STYLE_ID)?.remove();
  document.getElementById(ROOT_ID)?.remove();

  const styleEl = document.createElement('style');
  styleEl.id = STYLE_ID;
  styleEl.textContent = [
    '@media screen { #' + ROOT_ID + ' { display: none !important; } }',
    '@media print {',
    '  @page { size: ' + dimensions.cssPageSize + '; margin: 0; }',
    '  html, body { margin: 0 !important; padding: 0 !important; width: ' + dimensions.widthMm + 'mm !important; height: ' + dimensions.heightMm + 'mm !important; overflow: hidden !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }',
    '  body > *:not(#' + ROOT_ID + ') { display: none !important; }',
    '  #' + ROOT_ID + ' { display: block !important; width: ' + dimensions.widthMm + 'mm !important; height: ' + dimensions.heightMm + 'mm !important; margin: 0 !important; padding: 0 !important; }',
    '  #' + ROOT_ID + ' svg { width: 100% !important; height: 100% !important; display: block !important; }',
    '}',
  ].join('\n');

  const rootEl = document.createElement('div');
  rootEl.id = ROOT_ID;
  rootEl.innerHTML = svg;

  document.head.appendChild(styleEl);
  document.body.appendChild(rootEl);

  const cleanup = () => {
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(ROOT_ID)?.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);
  window.setTimeout(cleanup, 60_000);
  window.print();
}
