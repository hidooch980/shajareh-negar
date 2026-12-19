import { Person, TreeLayout } from '../types/family';
import { formatLifespan, getInitials } from './persian';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateTreeSvgString(
  layout: TreeLayout,
  title = 'شجره‌نامه خانوادگی'
): string {
  const headerHeight = 64;
  const totalWidth = Math.ceil(layout.width);
  const totalHeight = Math.ceil(layout.height + headerHeight);

  const edgePaths = layout.edges
    .map(
      (e) =>
        `<path d="${e.path}" fill="none" stroke="#8A7650" stroke-width="2" stroke-linecap="round" opacity="0.85" />`
    )
    .join('\n    ');

  const spouseLines = layout.spouseLinks
    .map(
      (s) =>
        `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="#C49A45" stroke-width="2.5" stroke-dasharray="4 3" />`
    )
    .join('\n    ');

  const nodeCards = layout.nodes
    .map((n) => {
      const p: Person = n.person;
      const isMale = p.gender === 'male';
      const accent = isMale ? '#0F5C48' : '#9B4D5E';
      const badgeBg = isMale ? '#E6F2EE' : '#F8EAED';
      const lifespan = formatLifespan(p.birthDate, p.deathDate, p.isAlive);
      const initials = getInitials(p.fullName);
      const cx = n.x + n.width - 30;
      const cy = n.y + n.height / 2;

      return `<g>
      <rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="12" fill="#FFFFFF" stroke="${accent}" stroke-width="1.6" />
      <rect x="${n.x}" y="${n.y}" width="${n.width}" height="6" rx="3" fill="${accent}" />
      <circle cx="${cx}" cy="${cy}" r="20" fill="${badgeBg}" stroke="${accent}" stroke-width="1.2" />
      <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="${accent}">${escapeXml(initials)}</text>
      <text x="${n.x + n.width - 58}" y="${n.y + 38}" text-anchor="end" font-size="13" font-weight="700" fill="#1C1917">${escapeXml(p.fullName)}</text>
      ${
        p.nickname
          ? `<text x="${n.x + n.width - 58}" y="${n.y + 57}" text-anchor="end" font-size="10.5" fill="#78716C">${escapeXml(p.nickname)}</text>`
          : ''
      }
      <text x="${n.x + n.width - 58}" y="${n.y + (p.nickname ? 76 : 62)}" text-anchor="end" font-size="10.5" fill="#57534E">${escapeXml(lifespan)}</text>
      ${
        !p.isAlive
          ? `<circle cx="${n.x + 14}" cy="${n.y + 20}" r="4" fill="#A8A29E" />`
          : `<circle cx="${n.x + 14}" cy="${n.y + 20}" r="4" fill="#10B981" />`
      }
    </g>`;
    })
    .join('\n    ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" dir="rtl">
  <defs>
    <style>
      text { font-family: 'Vazirmatn', Tahoma, Arial, sans-serif; }
    </style>
  </defs>
  <rect width="100%" height="100%" fill="#FDFBF7" />
  <rect x="12" y="12" width="${totalWidth - 24}" height="${totalHeight - 24}" rx="16" fill="none" stroke="#C49A45" stroke-width="1.5" opacity="0.6" />
  <text x="${totalWidth / 2}" y="48" text-anchor="middle" font-size="22" font-weight="800" fill="#094335">${escapeXml(title)}</text>
  <g transform="translate(0, ${headerHeight})">
    ${edgePaths}
    ${spouseLines}
    ${nodeCards}
  </g>
</svg>`;
}

export function downloadSvgFile(svgContent: string, filename: string): void {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadTreePng(
  layout: TreeLayout,
  title = 'شجره‌نامه خانوادگی',
  filename = 'shajareh-tree.png'
): Promise<void> {
  const svgContent = generateTreeSvgString(layout, title);
  const headerHeight = 64;
  const totalWidth = Math.ceil(layout.width);
  const totalHeight = Math.ceil(layout.height + headerHeight);
  const scale = Math.min(2, 3200 / Math.max(totalWidth, totalHeight, 1));

  const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('تبدیل نمودار به تصویر PNG ناموفق بود.'));
    };
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(totalWidth * scale);
      canvas.height = Math.round(totalHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('مرورگر از خروجی PNG پشتیبانی نمی‌کند.'));
        return;
      }
      ctx.fillStyle = '#FDFBF7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, totalWidth, totalHeight);
      URL.revokeObjectURL(url);

      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('ساخت فایل PNG ناموفق بود.'));
          return;
        }
        const pngUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(pngUrl);
        resolve();
      }, 'image/png');
    };
    img.src = url;
  });
}
