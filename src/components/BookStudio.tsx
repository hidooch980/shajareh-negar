import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookDown,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Frame,
  GitBranch,
  Hourglass,
  Image as ImageIcon,
  FileText,
  Layers,
  MapPin,
  Palette,
  Printer,
  Sliders,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { BookSettings, CoverTheme, GalleryItem, PageSize, Person } from '../types/family';
import { compileBook } from '../utils/bookEngine';
import { computeTreeLayout } from '../utils/layoutEngine';
import { downloadSvgFile, downloadTreePng, generateTreeSvgString } from '../utils/svgExport';
import { downloadProjectEpub } from '../utils/epubExport';
import { isNativeAndroidPlatform } from '../utils/nativeAndroid';
import { toPersianDigits } from '../utils/persian';
import { BookPages } from './BookPages';
import { ReportKind, ReportsStudio } from './ReportsStudio';

type StudioMode = 'book' | ReportKind;

interface BookStudioProps {
  people: Person[];
  gallery: GalleryItem[];
  settings: BookSettings;
  onUpdateSettings: (next: BookSettings) => void;
  onOpenMigrationMap?: () => void;
  onOpenPoster?: () => void;
}

const COVER_THEMES: { id: CoverTheme; name: string; desc: string; swatch: string }[] = [
  {
    id: 'classic-gold',
    name: 'زمردی ایرانی',
    desc: 'زمردی عمیق با قاب زرکوب',
    swatch: 'bg-[#042A22] border-[#C49A45]',
  },
  {
    id: 'persian-heritage',
    name: 'سنتی ایرانی',
    desc: 'کاغذ کاهی، فیروزه‌ای و اخرایی',
    swatch: 'bg-[#FAF3E3] border-[#0E6B6B]',
  },
  {
    id: 'lapis-tazhib',
    name: 'سلطنتی لاجوردی و طلایی',
    desc: 'آبی لاجوردی اصیل با تذهیب طلایی',
    swatch: 'bg-[#0E224A] border-[#F3D28B]',
  },
  {
    id: 'vintage-album',
    name: 'آلبوم خاطرات',
    desc: 'سپیا و کاهی نوستالژیک',
    swatch: 'bg-[#F4ECDD] border-[#8B3A2B]',
  },
  {
    id: 'modern-minimal',
    name: 'مدرن مینیمال',
    desc: 'سفید editorial با تایپوگرافی شاخص',
    swatch: 'bg-white border-stone-900',
  },
];

// Approximate CSS pixel dimensions at 96dpi for responsive scaling on Android & narrow screens
const PAGE_SIZES: { id: PageSize; label: string; mm: string; pxW: number; pxH: number }[] = [
  { id: 'A4', label: 'A4 (استاندارد)', mm: '210mm 297mm', pxW: 794, pxH: 1123 },
  { id: 'B5', label: 'B5 (وزیری)', mm: '176mm 250mm', pxW: 665, pxH: 945 },
  { id: 'A5', label: 'A5 (رقعی)', mm: '148mm 210mm', pxW: 559, pxH: 794 },
];

export const BookStudio: React.FC<BookStudioProps> = ({
  people,
  gallery,
  settings,
  onUpdateSettings,
  onOpenMigrationMap,
  onOpenPoster,
}) => {
  const layout = useMemo(() => computeTreeLayout(people), [people]);
  const compiled = useMemo(() => compileBook(people, settings, gallery), [people, settings, gallery]);

  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(360);
  const [studioMode, setStudioMode] = useState<StudioMode>('book');
  const [mobileSection, setMobileSection] = useState<'preview' | 'settings'>('preview');
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [epubExporting, setEpubExporting] = useState(false);
  const [epubNotice, setEpubNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Measure preview container width so pages fit Android screens with zero horizontal overflow
  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setContainerWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mobileSection]);

  // Clamp activePageIndex when page count changes
  useEffect(() => {
    if (activePageIndex >= compiled.pages.length) {
      setActivePageIndex(Math.max(0, compiled.pages.length - 1));
    }
  }, [compiled.pages.length, activePageIndex]);

  const update = <K extends keyof BookSettings>(key: K, value: BookSettings[K]) => {
    onUpdateSettings({ ...settings, [key]: value });
  };

  const handlePrintPdf = () => {
    if (isNativeAndroidPlatform()) {
      setEpubNotice({
        type: 'ok',
        text: 'چاپ مستقیم PDF در اپلیکیشن اندروید توسط سیستم‌عامل محدود است. می‌توانید همینجا خروجی کتاب الکترونیکی (EPUB) بگیرید یا نسخه وب را در مرورگر کروم باز کرده و با کیفیت A4/A5 ذخیره PDF کنید.',
      });
      return;
    }
    window.print();
  };

  const handleDownloadEpub = async () => {
    if (epubExporting) return;
    setEpubExporting(true);
    setEpubNotice(null);
    try {
      const filename = await downloadProjectEpub(people, settings, gallery);
      setEpubNotice({
        type: 'ok',
        text: `کتاب الکترونیکی EPUB (${filename}) با موفقیت ساخته و دانلود شد.`,
      });
    } catch (err) {
      setEpubNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'خطا در ساخت فایل کتاب الکترونیکی EPUB.',
      });
    } finally {
      setEpubExporting(false);
    }
  };

  const handleDownloadSvg = () => {
    const svg = generateTreeSvgString(layout, settings.title || 'شجره‌نامه');
    void downloadSvgFile(svg, `shajareh-${settings.familyName || 'tree'}.svg`);
  };

  const handleDownloadPng = async () => {
    try {
      await downloadTreePng(
        layout,
        settings.title || 'شجره‌نامه',
        `shajareh-${settings.familyName || 'tree'}.png`
      );
    } catch {
      // Fallback to SVG if canvas blocked
      handleDownloadSvg();
    }
  };

  const sizeMeta = PAGE_SIZES.find((s) => s.id === settings.pageSize) ?? PAGE_SIZES[0];
  const previewScale = Math.min(1, Math.max(0.28, (containerWidth - 8) / sizeMeta.pxW));
  const scaledW = Math.round(sizeMeta.pxW * previewScale);
  const scaledH = Math.round(sizeMeta.pxH * previewScale);

  const visiblePages =
    viewMode === 'single' && compiled.pages.length > 0
      ? [compiled.pages[Math.min(activePageIndex, compiled.pages.length - 1)]]
      : compiled.pages;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-10">
      {/* Dynamic @page rule matching selected paper size */}
      <style>{`@media print { @page { size: ${sizeMeta.mm}; margin: 0; } }`}</style>

      {/* Unified 5-Mode Studio Switcher (hidden on print) */}
      <div className="no-print mb-4 sm:mb-5">
        <div className="p-1.5 rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 shadow-sm flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'book', label: 'کتاب خاندان (طراحی جدید)', icon: BookOpen },
              { id: 'hourglass', label: 'گزارش ساعت‌شنی', icon: Hourglass },
              { id: 'lineage', label: 'نسب‌نامه خطی', icon: GitBranch },
              { id: 'geography', label: 'گزارش شهرها و سکونت', icon: MapPin },
              { id: 'roster', label: 'دفتر یادبود و اعضا', icon: Sparkles },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = studioMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStudioMode(id)}
                className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all shrink-0 ${
                  active
                    ? 'bg-gradient-to-l from-emerald-800 to-emerald-900 text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-ivory-100 dark:hover:bg-stone-800'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : 'text-emerald-700 dark:text-emerald-400'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {studioMode !== 'book' ? (
        <ReportsStudio kind={studioMode} people={people} settings={settings} onOpenMigrationMap={onOpenMigrationMap} />
      ) : (
        <>
      {/* 1-Tap Persian Heritage Quick Theme Bar (hidden on print) */}
      <div className="no-print mb-4 p-3 rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs font-extrabold text-stone-800 dark:text-stone-100">
          <Palette className="w-4 h-4 text-amber-600 shrink-0" />
          <span>انتخاب سریع طرح جلد کتاب:</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              {
                id: 'lapis-tazhib' as CoverTheme,
                label: 'سلطنتی لاجوردی',
                dot: 'bg-[#0E224A] border-[#F3D28B]',
              },
              {
                id: 'classic-gold' as CoverTheme,
                label: 'زمردی ایرانی',
                dot: 'bg-[#042A22] border-[#D8B36A]',
              },
              {
                id: 'modern-minimal' as CoverTheme,
                label: 'مدرن مینیمال',
                dot: 'bg-[#FCFBF9] border-stone-900',
              },
            ]
          ).map((t) => {
            const selected = settings.coverTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => update('coverTheme', t.id)}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-extrabold transition-all ${
                  selected
                    ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-600/40'
                    : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
                }`}
              >
                <span className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 ${t.dot}`} />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Top action banner (hidden in print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-6 p-4 rounded-2xl bg-gradient-to-l from-emerald-900 to-emerald-950 text-white shadow-md">
        <div>
          <h2 className="text-base sm:text-xl font-extrabold flex items-center gap-2">
            <FileText className="w-5 h-5 text-gold-400 shrink-0" />
            استودیو کتاب و خروجی چاپی PDF
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/80 mt-1">
            {toPersianDigits(compiled.pages.length)} صفحه ({settings.pageSize}) • آماده ذخیره PDF در موبایل و دسکتاپ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintPdf}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-600 text-emerald-950 text-xs sm:text-sm font-extrabold shadow-sm transition-colors"
          >
            <Printer className="w-4 h-4" />
            چاپ / ذخیره PDF
          </button>
          <button
            type="button"
            disabled={epubExporting}
            onClick={() => void handleDownloadEpub()}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold border border-gold-400/40 shadow-sm transition-colors"
          >
            <BookDown className="w-4 h-4 text-gold-300" />
            {epubExporting ? 'در حال ساخت EPUB...' : 'دانلود کتاب الکترونیکی (EPUB)'}
          </button>
          <button
            onClick={handleDownloadPng}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold border border-white/25 transition-colors"
          >
            <ImageIcon className="w-4 h-4" />
            تصویر PNG
          </button>
          <button
            onClick={handleDownloadSvg}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold border border-white/20 transition-colors"
          >
            <Download className="w-4 h-4" />
            فایل SVG
          </button>
          {onOpenPoster && (
            <button
              type="button"
              onClick={onOpenPoster}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gold-500/25 hover:bg-gold-500/35 text-gold-200 text-xs sm:text-sm font-extrabold border border-gold-400/45 transition-colors"
            >
              <Frame className="w-4 h-4" />
              پوستر دیواری A3/A1
            </button>
          )}
        </div>
      </div>

      {epubNotice && (
        <div
          className={`no-print mb-4 px-4 py-2.5 rounded-2xl text-xs font-bold border ${
            epubNotice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
          }`}
        >
          {epubNotice.text}
        </div>
      )}

      {/* Android/Mobile switcher between Preview and Settings */}
      <div className="no-print lg:hidden grid grid-cols-2 gap-1.5 p-1 mb-4 rounded-2xl bg-ivory-200/80 dark:bg-stone-900 border border-ivory-300 dark:border-stone-800">
        <button
          type="button"
          onClick={() => setMobileSection('preview')}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
            mobileSection === 'preview'
              ? 'bg-emerald-800 text-white shadow-sm'
              : 'text-stone-600 dark:text-stone-300'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          پیش‌نمایش کتاب ({toPersianDigits(compiled.pages.length)})
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('settings')}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold transition-all ${
            mobileSection === 'settings'
              ? 'bg-emerald-800 text-white shadow-sm'
              : 'text-stone-600 dark:text-stone-300'
          }`}
        >
          <Sliders className="w-4 h-4" />
          تنظیمات و جلد کتاب
        </button>
      </div>

      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Sidebar */}
        <aside
          className={`lg:col-span-4 space-y-4 bg-white dark:bg-stone-900 p-4 sm:p-5 rounded-3xl border border-ivory-300 dark:border-stone-800 shadow-xs ${
            mobileSection === 'settings' ? 'block' : 'hidden lg:block'
          }`}
        >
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

            {/* Heirloom Typography, Size, Bio Layout & Duplex Gutter */}
            <div className="pt-2 border-t border-ivory-200 dark:border-stone-800 space-y-3">
              <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                صفحه‌آرایی نفیس چاپخانه‌ای
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">
                  فونت تیترهای کتاب
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['vazirmatn', 'مدرن وزیرمتن'],
                      ['lalezar', 'تیتر لاله‌زار'],
                      ['naskh', 'نسخ سنتی'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => update('headingFont', id)}
                      className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border transition-colors ${
                        (settings.headingFont ?? 'vazirmatn') === id
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-ivory-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">
                    اندازه قلم متن
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['sm', 'کوچک'],
                        ['md', 'متوسط'],
                        ['lg', 'بزرگ'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => update('fontSize', id)}
                        className={`py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                          (settings.fontSize ?? 'md') === id
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-ivory-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">
                    چیدمان زندگی‌نامه
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    {(
                      [
                        ['single', 'تک‌ستونه'],
                        ['two-column', 'دوستونه'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => update('bioLayout', id)}
                        className={`py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                          (settings.bioLayout ?? 'single') === id
                            ? 'bg-emerald-800 text-white border-emerald-800'
                            : 'bg-ivory-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-ivory-50 dark:bg-stone-950 border border-ivory-200 dark:border-stone-800 cursor-pointer text-xs">
                <span className="font-medium text-stone-700 dark:text-stone-200">
                  حاشیه استاندارد صحافی (چاپ دوطرفه)
                </span>
                <input
                  type="checkbox"
                  checked={settings.duplexGutter ?? true}
                  onChange={(e) => update('duplexGutter', e.target.checked)}
                  className="w-4 h-4 accent-emerald-800 rounded"
                />
              </label>

              <div>
                <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">
                  صفحات «یادگاری و دست‌خط خانواده» آخر کتاب
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([0, 2, 4] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => update('keepsakePagesCount', cnt)}
                      className={`py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                        (settings.keepsakePagesCount ?? 2) === cnt
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-ivory-50 dark:bg-stone-950 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                      }`}
                    >
                      {cnt === 0 ? 'بدون صفحه' : `${toPersianDigits(cnt)} صفحه`}
                    </button>
                  ))}
                </div>
              </div>

              {(settings.includeOpeningPage ?? true) && (
                <div className="space-y-2 p-2.5 rounded-xl bg-ivory-50/70 dark:bg-stone-950/70 border border-ivory-200 dark:border-stone-800">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                      عبارت صفحه آغازین سنتی
                    </label>
                    <input
                      type="text"
                      value={settings.openingPhrase ?? 'به‌نام خداوند جان و خرد'}
                      onChange={(e) => update('openingPhrase', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 dark:text-stone-300 mb-1">
                      بیت شعر یا دعای آغازین (اختیاری)
                    </label>
                    <textarea
                      rows={2}
                      value={settings.openingPoem ?? ''}
                      onChange={(e) => update('openingPoem', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                  </div>
                </div>
              )}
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

            {settings.includeQrCode && (
              <div>
                <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                  لینک کد QR روی کتاب
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={settings.qrCodeUrl ?? 'https://hidooch980.github.io/shajareh-negar/'}
                  onChange={(e) => update('qrCodeUrl', e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950 text-left"
                />
              </div>
            )}

            {/* Section toggles */}
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-2">
                بخش‌های کتاب
              </label>
              <div className="space-y-1.5 text-xs">
                {(
                  [
                    ['includeCover', 'جلد کتاب'],
                    ['includeOpeningPage', 'صفحه آغازین سنتی (بسم‌الله و شمسه)'],
                    ['includePreface', 'شناسنامه و مقدمه'],
                    ['includeToc', 'فهرست مطالب'],
                    ['includeTreeDiagram', 'نمودار کل شجره‌نامه'],
                    ['includeStatsPage', 'صفحه آمار و پراکندگی خاندان'],
                    ['includeChapters', 'فصل‌بندی نسل‌ها با عکس و زندگی‌نامه'],
                    ['includeMemorialPage', 'فصل یادبود درگذشتگان خاندان'],
                    ['includeTimeline', 'خط زمانی خاندان'],
                    ['includeGallery', 'گالری تصاویر خاندان'],
                    ['includeIndex', 'نمایه الفبایی اعضا'],
                    ['includeQrCode', 'کد QR نسخه آنلاین روی کتاب'],
                  ] as [keyof BookSettings, string][]
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-ivory-50 dark:bg-stone-950 border border-ivory-200 dark:border-stone-800 cursor-pointer"
                  >
                    <span className="font-medium text-stone-700 dark:text-stone-200">
                      {label}
                    </span>
                    <input
                      type="checkbox"
                      checked={settings[key] === undefined ? true : Boolean(settings[key])}
                      onChange={(e) => update(key, e.target.checked as never)}
                      className="w-4 h-4 accent-emerald-800 rounded"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </aside>

        {/* Responsive Live Multi-Page Preview (fits Android width cleanly!) */}
        <section
          className={`lg:col-span-8 ${
            mobileSection === 'preview' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* View mode & page pager bar */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  viewMode === 'single'
                    ? 'bg-emerald-800 text-white'
                    : 'bg-ivory-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                تک‌صفحه‌ای
              </button>
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  viewMode === 'all'
                    ? 'bg-emerald-800 text-white'
                    : 'bg-ivory-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                همه صفحات
              </button>
            </div>

            {viewMode === 'single' && compiled.pages.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activePageIndex <= 0}
                  onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory-100 dark:bg-stone-800 text-xs font-bold disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                  قبلی
                </button>
                <span className="text-xs font-bold text-stone-700 dark:text-stone-200 px-1">
                  {toPersianDigits(activePageIndex + 1)} / {toPersianDigits(compiled.pages.length)}
                </span>
                <button
                  type="button"
                  disabled={activePageIndex >= compiled.pages.length - 1}
                  onClick={() =>
                    setActivePageIndex((i) => Math.min(compiled.pages.length - 1, i + 1))
                  }
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory-100 dark:bg-stone-800 text-xs font-bold disabled:opacity-40"
                >
                  بعدی
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Scaled Preview Container */}
          <div ref={previewContainerRef} className="w-full flex flex-col items-center gap-5">
            {visiblePages.map((page) => (
              <div
                key={`preview-${page.kind}-${page.pageNumber}`}
                style={{ width: scaledW, height: scaledH }}
                className="relative overflow-hidden rounded-lg shadow-lg"
              >
                <div
                  style={{
                    width: sizeMeta.pxW,
                    height: sizeMeta.pxH,
                    transform: `scale(${previewScale})`,
                    transformOrigin: 'top right',
                  }}
                  className="absolute top-0 right-0"
                >
                  <BookPages
                    pages={[page]}
                    people={people}
                    settings={settings}
                    layout={layout}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Dedicated full-resolution print container (hidden on screen, printed cleanly in PDF) */}
      <div className="print-only-full-book">
        <BookPages
          pages={compiled.pages}
          people={people}
          settings={settings}
          layout={layout}
        />
      </div>
        </>
      )}
    </div>
  );
};
