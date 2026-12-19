const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number | undefined | null): string {
  if (input === undefined || input === null) return '';
  return String(input).replace(/[0-9]/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function extractYear(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const match = trimmed.match(/([0-9۰-۹]{4})/);
  if (match) return toPersianDigits(match[1]);
  return toPersianDigits(trimmed);
}

export function formatLifespan(birthDate?: string, deathDate?: string, isAlive = true): string {
  const b = extractYear(birthDate);
  const d = extractYear(deathDate);
  if (!b && !d) return isAlive ? 'در قید حیات' : 'درگذشته';
  if (isAlive) {
    return b ? `متولد ${b}` : 'در قید حیات';
  }
  if (b && d) return `${b} – ${d}`;
  if (d) return `درگذشته ${d}`;
  return `${b} – ؟`;
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '؟';
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}‌${parts[parts.length - 1][0]}`;
}

const GENERATION_ORDINALS = [
  'اول',
  'دوم',
  'سوم',
  'چهارم',
  'پنجم',
  'ششم',
  'هفتم',
  'هشتم',
  'نهم',
  'دهم',
];

export function generationLabel(gen: number): string {
  if (gen >= 0 && gen < GENERATION_ORDINALS.length) {
    return `نسل ${GENERATION_ORDINALS[gen]}`;
  }
  return `نسل ${toPersianDigits(gen + 1)}`;
}

export function persianCompare(a: string, b: string): number {
  return a.localeCompare(b, 'fa');
}
