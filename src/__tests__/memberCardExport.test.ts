import { describe, expect, it } from 'vitest';
import { generateMemberCardSvg, wrapPersianText } from '../utils/memberCardExport';
import { createBlankPerson } from '../utils/treeOps';

describe('memberCardExport — 1080x1350 Persian RTL heritage card', () => {
  it('generates valid RTL SVG markup with XML escaping, metadata, and relationships', () => {
    const father = createBlankPerson({
      fullName: 'محمد <بزرگ> & شرکا',
      gender: 'male',
    });
    const spouse = createBlankPerson({
      fullName: 'زهرا کریمی',
      gender: 'female',
    });
    const subject = createBlankPerson({
      fullName: 'علی "نادری" & پسران',
      nickname: 'استاد <قلم>',
      gender: 'male',
      birthDate: '1345',
      birthPlace: 'شیراز',
      occupation: 'خوشنویس',
      biography: 'این یک متن نمونه برای آزمایش شکست خطوط در کارت یادگاری عضو خاندان است.',
      parentIds: [father.id],
      spouseIds: [spouse.id],
    });
    spouse.spouseIds = [subject.id];

    const child = createBlankPerson({
      fullName: 'سارا نادری',
      gender: 'female',
      parentIds: [subject.id, spouse.id],
    });

    const svg = generateMemberCardSvg(
      subject,
      [father, spouse, subject, child],
      'خاندان <نادری> & یاران'
    );

    expect(svg).toContain('viewBox="0 0 1080 1350"');
    expect(svg).toContain('dir="rtl"');
    expect(svg).toContain('ساخته‌شده با شجره‌نگار');

    // XML escaping verified
    expect(svg).toContain('علی &quot;نادری&quot; &amp; پسران');
    expect(svg).toContain('استاد &lt;قلم&gt;');
    expect(svg).toContain('خاندان &lt;نادری&gt; &amp; یاران');
    expect(svg).not.toContain('<قلم>');

    // Metadata & relationships included
    expect(svg).toContain('زادگاه: شیراز');
    expect(svg).toContain('پیشه: خوشنویس');
    expect(svg).toContain('زهرا کریمی');
    expect(svg).toContain('۱ فرزند');
  });

  it('wraps long Persian biography cleanly with ellipsis', () => {
    const longText = Array(30).fill('خاطره').join(' ');
    const lines = wrapPersianText(longText, 24, 3);
    expect(lines).toHaveLength(3);
    expect(lines[2].endsWith('…')).toBe(true);
  });
});
