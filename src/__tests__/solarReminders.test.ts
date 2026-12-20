import { describe, expect, it } from 'vitest';
import { Person } from '../types/family';
import {
  buildSolarReminders,
  computeDaysUntilJalali,
  getTodayJalali,
  gregorianToJalali,
  isJalaliLeapYear,
  parseSolarMonthDay,
} from '../utils/solarReminders';

function makePerson(overrides: Partial<Person> & { id: string; fullName: string }): Person {
  return {
    gender: 'male',
    isAlive: true,
    parentIds: [],
    spouseIds: [],
    ...overrides,
  };
}

describe('solarReminders — Solar Hijri Reminders Calendar (v9.4.0)', () => {
  it('converts known Gregorian dates to exact Jalali dates offline', () => {
    // Nowruz 1405 = 2026-03-21
    expect(gregorianToJalali(2026, 3, 21)).toEqual({ year: 1405, month: 1, day: 1 });
    // 1986-07-03 = 1365/04/12
    expect(gregorianToJalali(1986, 7, 3)).toEqual({ year: 1365, month: 4, day: 12 });
    // 2026-12-20 = 1405/09/29
    expect(getTodayJalali(new Date(2026, 11, 20))).toEqual({ year: 1405, month: 9, day: 29 });
  });

  it('parses Persian digits, Jalali slashes/hyphens, month names, and Gregorian auto-conversion', () => {
    expect(parseSolarMonthDay('1365/04/12')).toEqual({ year: 1365, month: 4, day: 12 });
    expect(parseSolarMonthDay('۱۳۶۵/۴/۱۲')).toEqual({ year: 1365, month: 4, day: 12 });
    expect(parseSolarMonthDay('1365-04-12')).toEqual({ year: 1365, month: 4, day: 12 });
    expect(parseSolarMonthDay('1986-07-03')).toEqual({ year: 1365, month: 4, day: 12 });
    expect(parseSolarMonthDay('۱۲ تیر ۱۳۶۵')).toEqual({ year: 1365, month: 4, day: 12 });
    expect(parseSolarMonthDay('۰۴/۱۲')).toEqual({ month: 4, day: 12 });
    // Year-only or invalid strings return null
    expect(parseSolarMonthDay('1365')).toBeNull();
    expect(parseSolarMonthDay('1365/13/45')).toBeNull();
    expect(parseSolarMonthDay('')).toBeNull();
  });

  it('computes today, tomorrow, year-wrap, and Esfand 30 countdowns accurately', () => {
    const today = { year: 1405, month: 9, day: 29 }; // 29 Azar 1405 (non-leap)
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(isJalaliLeapYear(1405)).toBe(false);

    // Same day => 0
    expect(computeDaysUntilJalali(today, 9, 29)).toEqual({ daysUntil: 0, occurrenceYear: 1405 });
    // Tomorrow (30 Azar) => 1
    expect(computeDaysUntilJalali(today, 9, 30)).toEqual({ daysUntil: 1, occurrenceYear: 1405 });
    // Next month (1 Dey) => 2
    expect(computeDaysUntilJalali(today, 10, 1)).toEqual({ daysUntil: 2, occurrenceYear: 1405 });
    // Past date wraps to next Jalali year (1406)
    const wrapped = computeDaysUntilJalali(today, 9, 28);
    expect(wrapped.occurrenceYear).toBe(1406);
    expect(wrapped.daysUntil).toBe(364);
    // Esfand 30 in non-leap 1405 safely clamps to Esfand 29
    const esfand30 = computeDaysUntilJalali({ year: 1405, month: 12, day: 28 }, 12, 30);
    expect(esfand30).toEqual({ daysUntil: 1, occurrenceYear: 1405 });
  });

  it('builds birthday & death anniversary reminders, counts years, and groups by 12 months', () => {
    const today = { year: 1405, month: 9, day: 29 };
    const people: Person[] = [
      makePerson({ id: 'p1', fullName: 'احمد ملازهی', isAlive: true, birthDate: '۱۳۶۵/۰۹/۲۹' }),
      makePerson({ id: 'p2', fullName: 'مریم ملازهی', isAlive: true, birthDate: '1375-10-05' }),
      makePerson({ id: 'p3', fullName: 'حاج کریم ملازهی', isAlive: false, birthDate: '1310/01/01', deathDate: '1395/10/01' }),
      makePerson({ id: 'p4', fullName: 'سارا ملازهی', isAlive: true, birthDate: '1986-07-03' }), // 1365/04/12 (Tir)
      makePerson({ id: 'p5', fullName: 'بدون تاریخ کامل', isAlive: true, birthDate: '1360' }),
    ];

    const report = buildSolarReminders(people, today);

    // Today has Ahmad's 40th birthday
    expect(report.today).toHaveLength(1);
    expect(report.today[0].person.id).toBe('p1');
    expect(report.today[0].eventType).toBe('birthday');
    expect(report.today[0].yearsCount).toBe(40);
    expect(report.today[0].daysUntil).toBe(0);

    // Upcoming 30 days: p1 (0d), p3 death anniversary (2d, 10th), p2 birthday (6d, 30th)
    expect(report.upcoming30.map((e) => e.person.id)).toEqual(['p1', 'p3', 'p2']);
    expect(report.upcoming30[1].eventType).toBe('anniversary');
    expect(report.upcoming30[1].yearsCount).toBe(10);
    expect(report.upcoming30[1].daysUntil).toBe(2);
    expect(report.upcoming30[2].daysUntil).toBe(6);

    // Deceased person's birthDate is NOT added as a birthday; only deathDate as anniversary
    expect(report.allEvents.filter((e) => e.person.id === 'p3')).toHaveLength(1);
    // Year-only person is skipped
    expect(report.allEvents.find((e) => e.person.id === 'p5')).toBeUndefined();

    // 12 months grouping
    expect(report.byMonth).toHaveLength(12);
    expect(report.byMonth[0].monthName).toBe('فروردین');
    expect(report.byMonth[11].monthName).toBe('اسفند');
    // Month 4 (Tir) has Sara (converted from 1986-07-03 => 12 Tir)
    expect(report.byMonth[3].monthName).toBe('تیر');
    expect(report.byMonth[3].events).toHaveLength(1);
    expect(report.byMonth[3].events[0].person.id).toBe('p4');
    expect(report.byMonth[3].events[0].jalaliDay).toBe(12);
    // Month 10 (Dey) has p3 (1 Dey) before p2 (5 Dey)
    expect(report.byMonth[9].events.map((e) => e.person.id)).toEqual(['p3', 'p2']);
  });
});
