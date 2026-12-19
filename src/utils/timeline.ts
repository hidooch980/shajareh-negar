import { GalleryItem, Person } from '../types/family';
import { toPersianDigits } from './persian';

export type TimelineEventType = 'birth' | 'death' | 'photo';

export interface TimelineEvent {
  id: string;
  year: number;
  yearLabel: string;
  dateLabel: string;
  type: TimelineEventType;
  title: string;
  subtitle?: string;
  personId?: string;
  galleryItemId?: string;
}

const PERSIAN_TO_LATIN: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function extractNumericYear(dateStr?: string): number | null {
  if (!dateStr) return null;
  const normalized = dateStr.replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_TO_LATIN[ch] ?? ch);
  const match = normalized.match(/(\d{4})/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
}

export function buildTimeline(
  people: Person[],
  gallery: GalleryItem[] = []
): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const p of people) {
    const birthYear = extractNumericYear(p.birthDate);
    if (birthYear !== null) {
      events.push({
        id: `birth_${p.id}`,
        year: birthYear,
        yearLabel: toPersianDigits(birthYear),
        dateLabel: toPersianDigits(p.birthDate ?? birthYear),
        type: 'birth',
        title: `تولد ${p.fullName}`,
        subtitle: p.birthPlace ? `زادگاه: ${p.birthPlace}` : undefined,
        personId: p.id,
      });
    }

    if (!p.isAlive) {
      const deathYear = extractNumericYear(p.deathDate);
      if (deathYear !== null) {
        events.push({
          id: `death_${p.id}`,
          year: deathYear,
          yearLabel: toPersianDigits(deathYear),
          dateLabel: toPersianDigits(p.deathDate ?? deathYear),
          type: 'death',
          title: `درگذشت ${p.fullName}`,
          subtitle: p.deathPlace ? `محل وفات: ${p.deathPlace}` : undefined,
          personId: p.id,
        });
      }
    }
  }

  for (const item of gallery) {
    const photoYear = extractNumericYear(item.date);
    if (photoYear !== null) {
      events.push({
        id: `photo_${item.id}`,
        year: photoYear,
        yearLabel: toPersianDigits(photoYear),
        dateLabel: toPersianDigits(item.date ?? photoYear),
        type: 'photo',
        title: item.title,
        subtitle: item.description,
        galleryItemId: item.id,
      });
    }
  }

  const orderWeight: Record<TimelineEventType, number> = {
    birth: 0,
    photo: 1,
    death: 2,
  };

  return events.sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if (orderWeight[a.type] !== orderWeight[b.type]) {
      return orderWeight[a.type] - orderWeight[b.type];
    }
    return a.title.localeCompare(b.title, 'fa');
  });
}
