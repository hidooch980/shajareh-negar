import React, { useMemo } from 'react';
import { Download, FileText, Printer, Sliders } from 'lucide-react';
import { BookSettings, CoverTheme, PageSize, Person } from '../types/family';
import { compileBook } from '../utils/bookEngine';
import { computeTreeLayout } from '../utils/layoutEngine';
import { downloadSvgFile, generateTreeSvgString } from '../utils/svgExport';
import { toPersianDigits } from '../utils/persian';
import { BookPages } from './BookPages';

interface BookStudioProps {
  people: Person[];
  settings: BookSettings;
  onUpdateSettings: (next: BookSettings) => void;
}

const COVER_THEMES: { id: CoverTheme; name: string; desc: string; swatch: string }[] = [
  {
    id: 'classic-gold',
    name: 'کلاسیک زرکوب',
    desc: 'زمردی عمیق با قاب طلایی',
    swatch: 'bg-[#042A22] border-[#C49A45]',
  },
  {
    id: 'persian-heritage',
    name: 'سنتی ایرانی',
    desc: 'کاغذ کاهی، فیروزه‌ای و اخرایی',
    swatch: 'bg-[#FAF3E3] border-[#0E6B6B]',
  },
  {
    id: 'modern-minimal',
    name: 'مدرن مینیمال',
    desc: 'سفید editorial با تایپوگرافی شاخص',
    swatch: 'bg-white border-stone-900',
  },
];

const PAGE_SIZES: { id: PageSize; label: string; mm: string }[] = [
  { id: 'A4', label: 'A4 (استاندارد)', mm: '210mm 297mm' },
  { id: 'B5', label: 'B5 (وزیری)', mm: '176mm 250mm' },
  { id: 'A5', label: 'A5 (رقعی)', mm: '148mm 210mm' },
];

export const BookStudio: React.FC<BookStudioProps> = ({
  people,
  settings,
  onUpdateSettings,
}) => {
  const layout = useMemo(() => computeTreeLayout(people), [people]);
  const compiled = useMemo(() => compileBook(people, settings), [people, settings]);

  const update = <K extends keyof BookSettings>(key: K, value: BookSettings[K]) => {
    onUpdateSettings({ ...settings, [key]: value });
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleDownloadSvg = () => {
    const svg = generateTreeSvgString(layout, settings.title || 'شجره‌نامه');
    downloadSvgFile(svg, `shajareh-${settings.familyName || 'tree'}.svg`);
  };

  const selectedPageSizeMm =
    PAGE_SIZES.find((s) => s.id === settings.pageSize)?.mm ?? '210mm 297mm';

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 pb-24 md:pb-10">
      {/* Dynamic @page rule matching selected paper size */}
      <style>{`@media print { @page { size: ${selectedPageSizeMm}; margin: 0; } }`}</style>

      {/* Top action banner (hidden in print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-6 p-4 rounded-2xl bg-gradient-to-l from-emerald-900 to-emerald-950 text-white shadow-md">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold flex items-center gap-2">
            <FileText className="w-5 h-5 text-gold-400" />
            استودیو کتاب و خروجی چاپی PDF
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/80 mt-1">
            تعداد کل صفحات کتاب: {toPersianDigits(compiled.pages.length)} صفحه ({settings.pageSize})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadSvg}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold border border-white/20 transition-colors"
          >
            <Download className="w-4 h-4" />
            دانلود تصویر SVG شجره‌نامه
          </button>
          <button
            onClick={handlePrintPdf}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-600 text-emerald-950 text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
          >
            <Printer className="w-4 h-4" />
            چاپ / ذخیره کتاب PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Sidebar (hidden in print) */}
        <aside className="no-print lg:col-span-4 space-y-4 bg-white dark:bg-stone-900 p-4 sm:p-5 rounded-3xl border border-ivory-300 dark:border-stone-800 shadow-xs">
          <div className="flex items-center gap-2 pb-2 border-b border-ivory-200 dark:border-stone-800">
            <Sliders className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
            <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
              تنظیمات و صفحه‌آرایی کتاب
            </h3>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                عنوان کتاب
              </label>
              <input
                type="text"
                value={settings.title}
                onChange={(e) => update('title', e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                زیرعنوان
              </label>
              <input
                type="text"
                value={settings.subtitle}
                onChange={(e) => update('subtitle', e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                  نام خاندان
                </label>
                <input
                  type="text"
                  value={settings.familyName}
                  onChange={(e) => update('familyName', e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                  سال تدوین
                </label>
                <input
                  type="text"
                  value={settings.publicationYear}
                  onChange={(e) => update('publicationYear', e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                گردآورنده / نویسنده
              </label>
              <input
                type="text"
                value={settings.author}
                onChange={(e) => update('author', e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                مقدمه و تقدیم‌نامه
              </label>
              <textarea
                rows={3}
                value={settings.preface}
                onChange={(e) => update('preface', e.target.value)}
                className="w-full px-3 py-2 text-xs leading-relaxed rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
              />
            </div>

            {/* Cover theme selector */}
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">
                قالب جلد کتاب
              </label>
              <div className="space-y-2">
                {COVER_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => update('coverTheme', t.id)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-right transition-all ${
                      settings.coverTheme === t.id
                        ? 'border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 ring-1 ring-emerald-700'
                        : 'border-ivory-300 dark:border-stone-700 hover:bg-ivory-50 dark:hover:bg-stone-800'
                    }`}
                  >
                    <span className={`w-8 h-8 rounded-lg border-2 shrink-0 ${t.swatch}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-stone-900 dark:text-stone-100">
                        {t.name}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400">
                        {t.desc}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Page size selector */}
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">
                قطع کاغذ کتاب
              </label>
              <div className="grid grid-cols-3 gap-2">
                {PAGE_SIZES.map((sz) => (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => update('pageSize', sz.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-colors ${
                      settings.pageSize === sz.id
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-ivory-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                    }`}
                  >
                    {sz.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Section toggles */}
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-2">
                بخش‌های کتاب
              </label>
              <div className="space-y-1.5 text-xs">
                {(
                  [
                    ['includeCover', 'جلد کتاب'],
                    ['includePreface', 'شناسنامه و مقدمه'],
                    ['includeToc', 'فهرست مطالب'],
                    ['includeTreeDiagram', 'نمودار کل شجره‌نامه'],
                    ['includeChapters', 'فصل‌بندی نسل‌ها با عکس و زندگی‌نامه'],
                    ['includeIndex', 'نمایه الفبایی اعضا'],
                  ] as [keyof BookSettings, string][]
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-2 rounded-xl bg-ivory-50 dark:bg-stone-950 border border-ivory-200 dark:border-stone-800 cursor-pointer"
                  >
                    <span className="font-medium text-stone-700 dark:text-stone-200">
                      {label}
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(settings[key])}
                      onChange={(e) => update(key, e.target.checked as never)}
                      className="w-4 h-4 accent-emerald-800 rounded"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Live Multi-Page Preview & Print Target */}
        <section className="lg:col-span-8 print-only-book">
          <div className="no-print mb-3 flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <span>پیش‌نمایش زنده صفحات کتاب (برای خروجی PDF دکمه بالا را بزنید)</span>
            <span>{toPersianDigits(compiled.pages.length)} صفحه</span>
          </div>

          <div className="overflow-x-auto pb-6">
            <div className="book-preview-scaler flex flex-col items-center gap-6 min-w-fit mx-auto">
              <BookPages
                pages={compiled.pages}
                people={people}
                settings={settings}
                layout={layout}
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
