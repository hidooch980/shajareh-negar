import { Person } from '../types/family';
import { persianCompare, toPersianDigits } from './persian';

export interface JalaliDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export interface ParsedSolarDate {
  year?: number;
  month: number; // 1..12
  day: number; // 1..31
}

export type ReminderEventType = 'birthday' | 'anniversary';

export interface SolarReminderEvent {
  id: string;
  person: Person;
  eventType: ReminderEventType;
  jalaliMonth: number;
  jalaliDay: number;
  jalaliMonthName: string;
  sourceYear?: number;
  occurrenceYear: number;
  /** Age turning on birthday, or Nth anniversary for death anniversary */
  yearsCount?: number;
  daysUntil: number;
  persianDateLabel: string;
}

export interface SolarReminderMonthGroup {
  month: number; // 1..12
  monthName: string;
  events: SolarReminderEvent[];
}

export interface SolarRemindersReport {
  todayJalali: JalaliDate;
  today: SolarReminderEvent[];
  upcoming7: SolarReminderEvent[];
  upcoming30: SolarReminderEvent[];
  byMonth: SolarReminderMonthGroup[];
  allEvents: SolarReminderEvent[];
}

export const JALALI_MONTH_NAMES: readonly string[] = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

const PERSIAN_MONTH_MAP: Record<string, number> = {
  فروردین: 1,
  فروردين: 1,
  اردیبهشت: 2,
  ارديبهشت: 2,
  خرداد: 3,
  تیر: 4,
  تير: 4,
  مرداد: 5,
  شهریور: 6,
  شهريور: 6,
  مهر: 7,
  آبان: 8,
  ابان: 8,
  آذر: 9,
  اذر: 9,
  دی: 10,
  دي: 10,
  بهمن: 11,
  اسفند: 12,
};

function toAsciiDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/**
 * Exact Gregorian-to-Jalali (Solar Hijri) conversion (Borkowski / Jalaali algorithm).
 * Works 100% offline with zero Intl dependencies across Node, browsers & Android WebView.
 */
export function gregorianToJalali(gy: number, gm: number, gd: number): JalaliDate {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    g_d_m[gm - 1];

  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }

  let jm: number;
  let jd: number;
  if (days < 186) {
    jm = 1 + Math.floor(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.floor((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }

  return { year: jy, month: jm, day: jd };
}

/**
 * Checks whether a Solar Hijri (Jalali) year is a leap year (Esfand has 30 days).
 * Uses the standard 33-year Birashk/Iranian cycle (exact for 1244..1472 SH).
 */
export function isJalaliLeapYear(jy: number): boolean {
  const mod = ((jy % 33) + 33) % 33;
  return mod === 1 || mod === 5 || mod === 9 || mod === 13 || mod === 17 || mod === 22 || mod === 26 || mod === 30;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function daysInJalaliYear(jy: number): number {
  return isJalaliLeapYear(jy) ? 366 : 365;
}

/** 0-based day index within a Jalali year (Farvardin 1 => 0). */
export function dayOfJalaliYear(jm: number, jd: number): number {
  if (jm <= 6) {
    return (jm - 1) * 31 + (jd - 1);
  }
  return 6 * 31 + (jm - 7) * 30 + (jd - 1);
}

/** Returns today's date in Solar Hijri (Jalali). */
export function getTodayJalali(now: Date = new Date()): JalaliDate {
  return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function formatJalaliDatePersian(date: { year?: number; month: number; day: number }): string {
  const monthName = JALALI_MONTH_NAMES[date.month - 1] ?? '';
  const dayStr = toPersianDigits(date.day);
  if (date.year !== undefined) {
    return `${dayStr} ${monthName} ${toPersianDigits(date.year)}`;
  }
  return `${dayStr} ${monthName}`;
}

function isValidMonthDay(month: number, day: number, isGregorian: boolean): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  if (isGregorian) {
    const maxGreg = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    return day <= maxGreg;
  }
  if (month <= 6) return day <= 31;
  return day <= 30;
}

/**
 * Parses a Persian/Jalali (or Gregorian) date string into { year?, month, day } in Solar Hijri.
 * Supports:
 * - "1365/04/12", "۱۳۶۵/۴/۱۲", "1365-04-12", "1365.4.12"
 * - "1986-07-03", "1986/07/03" (Gregorian year > 1700 => automatically converted to Jalali!)
 * - "12/04/1365" (DD/MM/YYYY)
 * - "12 تیر 1365" or "۱۲ تیر" (Persian month name)
 * - "04/12" (MM/DD without year)
 * Returns null if no valid month & day can be extracted (e.g. year-only "1365").
 */
export function parseSolarMonthDay(dateStr?: string): ParsedSolarDate | null {
  if (!dateStr) return null;
  const trimmed = toAsciiDigits(dateStr).trim();
  if (!trimmed) return null;

  // 1. YYYY/MM/DD or YYYY-MM-DD or YYYY.MM.DD
  const ymdMatch = trimmed.match(/^(\d{4})[\s/\-.]+(\d{1,2})[\s/\-.]+(\d{1,2})$/);
  if (ymdMatch) {
    const year = Number.parseInt(ymdMatch[1], 10);
    const month = Number.parseInt(ymdMatch[2], 10);
    const day = Number.parseInt(ymdMatch[3], 10);
    if (year > 1700 && year <= 2200) {
      if (!isValidMonthDay(month, day, true)) return null;
      return gregorianToJalali(year, month, day);
    }
    if (year >= 1000 && year <= 1600) {
      if (!isValidMonthDay(month, day, false)) return null;
      return { year, month, day };
    }
    return null;
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[\s/\-.]+(\d{1,2})[\s/\-.]+(\d{4})$/);
  if (dmyMatch) {
    const day = Number.parseInt(dmyMatch[1], 10);
    const month = Number.parseInt(dmyMatch[2], 10);
    const year = Number.parseInt(dmyMatch[3], 10);
    if (year > 1700 && year <= 2200) {
      if (!isValidMonthDay(month, day, true)) return null;
      return gregorianToJalali(year, month, day);
    }
    if (year >= 1000 && year <= 1600) {
      if (!isValidMonthDay(month, day, false)) return null;
      return { year, month, day };
    }
    return null;
  }

  // 3. Persian month name format: "12 تیر 1365" or "12 تیر"
  const tokens = trimmed.replace(/[،,]/g, ' ').split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    const m = PERSIAN_MONTH_MAP[tokens[i]];
    if (!m) continue;
    const prevNum = i > 0 && /^\d{1,2}$/.test(tokens[i - 1]) ? Number.parseInt(tokens[i - 1], 10) : null;
    const nextNum = i + 1 < tokens.length && /^\d{1,2}$/.test(tokens[i + 1]) ? Number.parseInt(tokens[i + 1], 10) : null;
    const day = prevNum ?? nextNum;
    if (day !== null && isValidMonthDay(m, day, false)) {
      const yearToken = tokens.find((t) => /^\d{4}$/.test(t));
      const year = yearToken ? Number.parseInt(yearToken, 10) : undefined;
      return { year, month: m, day };
    }
  }

  // 4. MM/DD or MM-DD (no year)
  const mdMatch = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})$/);
  if (mdMatch) {
    const month = Number.parseInt(mdMatch[1], 10);
    const day = Number.parseInt(mdMatch[2], 10);
    if (isValidMonthDay(month, day, false)) {
      return { month, day };
    }
  }

  return null;
}

/**
 * Computes days from `today` until the next occurrence of `(targetMonth, targetDay)`.
 * Handles Esfand 30 safely in non-leap years (maps to Esfand 29).
 */
export function computeDaysUntilJalali(
  today: JalaliDate,
  targetMonth: number,
  targetDay: number
): { daysUntil: number; occurrenceYear: number } {
  const todayDoy = dayOfJalaliYear(today.month, today.day);
  const clampedDayThisYear = Math.min(targetDay, jalaliMonthLength(today.year, targetMonth));
  const targetThisYearDoy = dayOfJalaliYear(targetMonth, clampedDayThisYear);

  if (targetThisYearDoy >= todayDoy) {
    return {
      daysUntil: targetThisYearDoy - todayDoy,
      occurrenceYear: today.year,
    };
  }

  const nextYear = today.year + 1;
  const clampedDayNextYear = Math.min(targetDay, jalaliMonthLength(nextYear, targetMonth));
  const targetNextYearDoy = dayOfJalaliYear(targetMonth, clampedDayNextYear);
  return {
    daysUntil: daysInJalaliYear(today.year) - todayDoy + targetNextYearDoy,
    occurrenceYear: nextYear,
  };
}

/**
 * Builds the full Solar Hijri reminders report:
 * - Living people with valid birthDate => 'birthday'
 * - Deceased people with valid deathDate => 'anniversary'
 */
export function buildSolarReminders(
  people: Person[],
  todayJalali: JalaliDate = getTodayJalali()
): SolarRemindersReport {
  const allEvents: SolarReminderEvent[] = [];

  for (const person of people) {
    if (person.isAlive) {
      const parsed = parseSolarMonthDay(person.birthDate);
      if (parsed) {
        const { daysUntil, occurrenceYear } = computeDaysUntilJalali(
          todayJalali,
          parsed.month,
          parsed.day
        );
        const yearsCount =
          parsed.year !== undefined && occurrenceYear >= parsed.year
            ? occurrenceYear - parsed.year
            : undefined;
        allEvents.push({
          id: `birthday-${person.id}`,
          person,
          eventType: 'birthday',
          jalaliMonth: parsed.month,
          jalaliDay: parsed.day,
          jalaliMonthName: JALALI_MONTH_NAMES[parsed.month - 1],
          sourceYear: parsed.year,
          occurrenceYear,
          yearsCount,
          daysUntil,
          persianDateLabel: `${toPersianDigits(parsed.day)} ${JALALI_MONTH_NAMES[parsed.month - 1]}`,
        });
      }
    } else {
      const parsed = parseSolarMonthDay(person.deathDate);
      if (parsed) {
        const { daysUntil, occurrenceYear } = computeDaysUntilJalali(
          todayJalali,
          parsed.month,
          parsed.day
        );
        const yearsCount =
          parsed.year !== undefined && occurrenceYear >= parsed.year
            ? occurrenceYear - parsed.year
            : undefined;
        allEvents.push({
          id: `anniversary-${person.id}`,
          person,
          eventType: 'anniversary',
          jalaliMonth: parsed.month,
          jalaliDay: parsed.day,
          jalaliMonthName: JALALI_MONTH_NAMES[parsed.month - 1],
          sourceYear: parsed.year,
          occurrenceYear,
          yearsCount,
          daysUntil,
          persianDateLabel: `${toPersianDigits(parsed.day)} ${JALALI_MONTH_NAMES[parsed.month - 1]}`,
        });
      }
    }
  }

  allEvents.sort((a, b) => {
    if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
    if (a.eventType !== b.eventType) return a.eventType === 'birthday' ? -1 : 1;
    return persianCompare(a.person.fullName, b.person.fullName);
  });

  const today = allEvents.filter((e) => e.daysUntil === 0);
  const upcoming7 = allEvents.filter((e) => e.daysUntil <= 7);
  const upcoming30 = allEvents.filter((e) => e.daysUntil <= 30);

  const byMonth: SolarReminderMonthGroup[] = JALALI_MONTH_NAMES.map((monthName, idx) => {
    const month = idx + 1;
    const events = allEvents
      .filter((e) => e.jalaliMonth === month)
      .sort((a, b) => {
        if (a.jalaliDay !== b.jalaliDay) return a.jalaliDay - b.jalaliDay;
        if (a.eventType !== b.eventType) return a.eventType === 'birthday' ? -1 : 1;
        return persianCompare(a.person.fullName, b.person.fullName);
      });
    return { month, monthName, events };
  });

  return {
    todayJalali,
    today,
    upcoming7,
    upcoming30,
    byMonth,
    allEvents,
  };
}
