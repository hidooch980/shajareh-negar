import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { createSampleProject } from '../data/sampleFamily';
import { escapeXml, generateEpubBytes } from '../utils/epubExport';

describe('epubExport (v8.0 RTL Persian EPUB 3)', () => {
  it('escapes XML special characters safely', () => {
    expect(escapeXml('علی & <سارا> "خاندان" \'نیک\'')).toBe(
      'علی &amp; &lt;سارا&gt; &quot;خاندان&quot; &apos;نیک&apos;'
    );
  });

  it('generates a valid standards-compliant RTL EPUB 3 archive', async () => {
    const sample = createSampleProject();
    // Inject special XML characters in a bio to test escaping
    sample.people[0].biography = 'خاطره <مهم> & "ارزشمند" خاندان';

    const bytes = await generateEpubBytes(sample.people, sample.bookSettings, sample.gallery);
    expect(bytes.byteLength).toBeGreaterThan(1000);

    // Check raw ZIP header: first entry must be uncompressed "mimetype" with "application/epub+zip"
    const headerAscii = new TextDecoder('ascii').decode(bytes.subarray(0, 80));
    expect(headerAscii).toContain('mimetypeapplication/epub+zip');

    const loaded = await JSZip.loadAsync(bytes);
    const mimetype = await loaded.file('mimetype')?.async('string');
    expect(mimetype).toBe('application/epub+zip');

    const containerXml = await loaded.file('META-INF/container.xml')?.async('string');
    expect(containerXml).toContain('OEBPS/content.opf');

    const opf = await loaded.file('OEBPS/content.opf')?.async('string');
    expect(opf).toContain('version="3.0"');
    expect(opf).toContain('<dc:language>fa</dc:language>');
    expect(opf).toContain('page-progression-direction="rtl"');
    expect(opf).toContain(escapeXml(sample.bookSettings.title));

    const nav = await loaded.file('OEBPS/nav.xhtml')?.async('string');
    expect(nav).toContain('epub:type="toc"');
    expect(nav).toContain('dir="rtl"');

    const chapter0 = await loaded.file('OEBPS/chapter-0.xhtml')?.async('string');
    expect(chapter0).toContain('xml:lang="fa"');
    expect(chapter0).toContain(escapeXml(sample.people[0].fullName));
    expect(chapter0).toContain('&lt;مهم&gt; &amp; &quot;ارزشمند&quot;');
  });
});
