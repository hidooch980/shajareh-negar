import { describe, expect, it } from 'vitest';
import {
  formatDurationSec,
  isCloudAudioUrl,
  MAX_VOICE_FILE_BYTES,
  validateAudioFile,
} from '../utils/voiceMemories';
import {
  ACTION_TYPE_META,
  buildActivitySummary,
  formatActivityTimestamp,
} from '../utils/auditLog';
import { validateProjectPayload } from '../utils/storage';

describe('voiceMemories validation & helpers', () => {
  it('validates cloud HTTPS audio URLs for printable book QR codes', () => {
    expect(
      isCloudAudioUrl(
        'https://yonnpxrijajcittwlwtf.supabase.co/storage/v1/object/public/voice-memories/u1/p1.webm'
      )
    ).toBe(true);
    expect(isCloudAudioUrl('http://example.com/audio.mp3')).toBe(false);
    expect(isCloudAudioUrl('blob:https://example.com/1234')).toBe(false);
    expect(isCloudAudioUrl('data:audio/webm;base64,AAAA')).toBe(false);
    expect(isCloudAudioUrl('')).toBe(false);
    expect(isCloudAudioUrl(undefined)).toBe(false);
  });

  it('validates audio file size and MIME types', () => {
    expect(validateAudioFile({ size: 500_000, type: 'audio/mpeg', name: 'story.mp3' }).ok).toBe(
      true
    );
    expect(
      validateAudioFile({ size: 200_000, type: 'audio/webm;codecs=opus', name: 'clip.webm' }).ok
    ).toBe(true);
    expect(validateAudioFile({ size: 0, type: 'audio/mpeg', name: 'empty.mp3' }).ok).toBe(false);
    expect(
      validateAudioFile({ size: MAX_VOICE_FILE_BYTES + 1, type: 'audio/mpeg', name: 'huge.mp3' }).ok
    ).toBe(false);
    expect(validateAudioFile({ size: 1024, type: 'application/pdf', name: 'doc.pdf' }).ok).toBe(
      false
    );
  });

  it('formats recording duration in Persian digits', () => {
    expect(formatDurationSec(0)).toBe('۰۰:۰۰');
    expect(formatDurationSec(65)).toBe('۰۱:۰۵');
    expect(formatDurationSec(undefined)).toBe('');
  });
});

describe('auditLog helpers & backward-compatible v6 storage validation', () => {
  it('builds Persian activity summaries for all action types', () => {
    expect(buildActivitySummary('member_added', 'حاج کریم')).toContain('حاج کریم');
    expect(buildActivitySummary('voice_added', 'مادربزرگ گوهر')).toContain('خاطره صوتی');
    expect(buildActivitySummary('snapshot_restored', 'نسخه دیروز')).toContain('بازگردانی');
    expect(Object.keys(ACTION_TYPE_META)).toHaveLength(8);
    expect(formatActivityTimestamp('2026-12-19T18:00:00Z')).not.toBe('');
    expect(formatActivityTimestamp('invalid-date')).toBe('');
  });

  it('preserves voiceMemories and fills v6 BookSettings defaults for legacy projects', () => {
    const legacyPayload = {
      id: 'legacy_1',
      name: 'خاندان قدیمی',
      people: [
        {
          id: 'p1',
          fullName: 'میرزا احمد',
          gender: 'male',
          isAlive: false,
          parentIds: [],
          spouseIds: [],
          voiceMemories: [
            {
              id: 'vm1',
              title: 'خاطره بازار قدیم',
              audioUrl: 'https://example.supabase.co/storage/v1/object/public/voice-memories/a.mp3',
              recordedAt: '2026-12-19T12:00:00Z',
              durationSec: 42,
            },
          ],
        },
      ],
      bookSettings: {
        title: 'کتاب قدیمی',
      },
    };

    const parsed = validateProjectPayload(legacyPayload);
    expect(parsed).not.toBeNull();
    expect(parsed?.people[0].voiceMemories).toHaveLength(1);
    expect(parsed?.people[0].voiceMemories?.[0].title).toBe('خاطره بازار قدیم');
    expect(parsed?.bookSettings.includeOpeningPage).toBe(true);
    expect(parsed?.bookSettings.duplexGutter).toBe(true);
    expect(parsed?.bookSettings.keepsakePagesCount).toBe(2);
    expect(parsed?.bookSettings.headingFont).toBe('vazirmatn');
  });
});
