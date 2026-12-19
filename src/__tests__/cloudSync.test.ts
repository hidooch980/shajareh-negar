import { describe, expect, it } from 'vitest';
import {
  evaluatePasswordStrength,
  mergeProjectsByTimestamp,
  translateAuthError,
} from '../utils/cloudSync';
import { createEmptyProject } from '../utils/storage';

describe('cloudSync utilities', () => {
  describe('evaluatePasswordStrength', () => {
    it('rejects short or letter-only / digit-only passwords', () => {
      expect(evaluatePasswordStrength('abc12').isValid).toBe(false);
      expect(evaluatePasswordStrength('abcdefgh').isValid).toBe(false);
      expect(evaluatePasswordStrength('12345678').isValid).toBe(false);
      expect(evaluatePasswordStrength('abc12').hints.length).toBeGreaterThan(0);
    });

    it('accepts valid passwords with >= 8 chars, letters and digits', () => {
      const medium = evaluatePasswordStrength('family1234');
      expect(medium.isValid).toBe(true);
      expect(medium.score).toBeGreaterThanOrEqual(2);

      const strong = evaluatePasswordStrength('Shajareh#2026!');
      expect(strong.isValid).toBe(true);
      expect(strong.score).toBe(4);
      expect(strong.label).toBe('بسیار قوی');
    });
  });

  describe('translateAuthError', () => {
    it('translates common Supabase auth errors into natural Persian', () => {
      expect(translateAuthError('Invalid login credentials')).toContain('اشتباه');
      expect(translateAuthError('Email not confirmed')).toContain('تأیید');
      expect(translateAuthError('User already registered')).toContain('قبلاً');
      expect(translateAuthError('Email rate limit exceeded')).toContain('صبر کنید');
      expect(translateAuthError('Password should be at least 6 characters')).toContain('رمز عبور');
      expect(translateAuthError('Failed to fetch')).toContain('اینترنت');
    });

    it('returns a safe Persian fallback for unknown errors', () => {
      expect(translateAuthError('something unexpected')).toContain('احراز هویت');
    });
  });

  describe('mergeProjectsByTimestamp', () => {
    it('keeps newer project on conflict and schedules local-only/newer-local projects for upload', () => {
      const p1Local = {
        ...createEmptyProject('خاندان الف - جدیدتر محلی'),
        id: 'proj_1',
        updatedAt: '2026-12-19T12:00:00.000Z',
      };
      const p1Cloud = {
        ...createEmptyProject('خاندان الف - قدیمی‌تر ابری'),
        id: 'proj_1',
        updatedAt: '2026-12-19T10:00:00.000Z',
      };

      const p2Local = {
        ...createEmptyProject('خاندان ب - قدیمی‌تر محلی'),
        id: 'proj_2',
        updatedAt: '2026-12-18T08:00:00.000Z',
      };
      const p2Cloud = {
        ...createEmptyProject('خاندان ب - جدیدتر ابری'),
        id: 'proj_2',
        updatedAt: '2026-12-19T11:00:00.000Z',
      };

      const p3LocalOnly = {
        ...createEmptyProject('خاندان ج - فقط محلی'),
        id: 'proj_3',
        updatedAt: '2026-12-19T09:00:00.000Z',
      };

      const p4CloudOnly = {
        ...createEmptyProject('خاندان د - فقط ابری'),
        id: 'proj_4',
        updatedAt: '2026-12-19T13:00:00.000Z',
      };

      const { merged, toUpload } = mergeProjectsByTimestamp(
        [p1Local, p2Local, p3LocalOnly],
        [p1Cloud, p2Cloud, p4CloudOnly]
      );

      expect(merged.map((p) => p.id)).toEqual(['proj_4', 'proj_1', 'proj_2', 'proj_3']);
      expect(merged.find((p) => p.id === 'proj_1')?.name).toBe('خاندان الف - جدیدتر محلی');
      expect(merged.find((p) => p.id === 'proj_2')?.name).toBe('خاندان ب - جدیدتر ابری');
      expect(toUpload.map((p) => p.id).sort()).toEqual(['proj_1', 'proj_3']);
    });
  });
});
