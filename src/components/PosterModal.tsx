import React, { useMemo, useState } from 'react';
import {
  Download,
  Frame,
  Image as ImageIcon,
  Loader2,
  Printer,
  X,
} from 'lucide-react';
import { FamilyProject, Person } from '../types/family';
import {
  buildWallPosterSvg,
  downloadWallPosterPng,
  downloadWallPosterSvg,
  POSTER_THEMES,
  PosterOrientation,
  PosterPaperSize,
  PosterTheme,
  printWallPosterPdf,
} from '../utils/posterExport';
import { toPersianDigits } from '../utils/persian';

interface PosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: FamilyProject | null | undefined;
  people?: Person[];
}

const PAPER_SIZES: { id: PosterPaperSize; label: string; desc: string }[] = [
  { id: 'A3', label: 'A3', desc: '۴۲۰ × ۲۹۷ میلی‌متر' },
  { id: 'A1', label: 'A1 (دیواری)', desc: '۸۴۱ × ۵۹۴ میلی‌متر' },
  { id: 'AUTO', label: 'خودکار', desc: 'متناسب با اندازه درخت' },
];

const THEME_LIST: PosterTheme[] = ['royal', 'emerald', 'minimal'];

export const PosterModal: React.FC<PosterModalProps> = ({
  isOpen,
  onClose,
  project,
  people,
}) => {
  const effectivePeople = people ?? project?.people ?? [];
  const [paperSize, setPaperSize] = useState<PosterPaperSize>('A1');
  const [orientation, setOrientation] = useState<PosterOrientation>('landscape');
  const [theme, setTheme] = useState<PosterTheme>('royal');
  const [customTitle, setCustomTitle] = useState('');
  const [showDates, setShowDates] = useState(true);
  const [showClan, setShowClan] = useState(true);
  const [exportingPng, setExportingPng] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const poster = useMemo(() => {
    if (!isOpen || !project) return null;
    return buildWallPosterSvg(project, effectivePeople, {
      paperSize,
      orientation,
      theme,
      title: customTitle.trim() || undefined,
      showDates,
      showClan,
      showFooter: true,
    });
  }, [isOpen, project, effectivePeople, paperSize, orientation, theme, customTitle, showDates, showClan]);

  if (!isOpen || !project || !poster) return null;

  const baseFileName =
    (project.name || 'shajareh').replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, '-') +
    '-poster-' +
    paperSize.toLowerCase();

  const handleDownloadSvg = async () => {
    setNotice(null);
    await downloadWallPosterSvg(poster.svg, baseFileName + '.svg');
    setNotice('فایل برداری SVG آماده و ذخیره شد (مناسب چاپ در هر ابعاد بدون افت کیفیت).');
  };

  const handleDownloadPng = async () => {
    setExportingPng(true);
    setNotice(null);
    try {
      await downloadWallPosterPng(poster.svg, poster.dimensions, baseFileName + '.png');
      setNotice('تصویر باکیفیت PNG آماده و ذخیره شد.');
    } catch {
      setNotice('خطا در ساخت تصویر PNG؛ لطفاً خروجی SVG یا چاپ PDF را امتحان کنید.');
    } finally {
      setExportingPng(false);
    }
  };

  const handlePrintPdf = () => {
    setNotice(null);
    printWallPosterPdf(poster.svg, poster.dimensions);
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[94dvh] flex flex-col rounded-3xl bg-ivory-50 dark:bg-stone-900 border border-ivory-300 dark:border-stone-700 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-l from-emerald-900 to-emerald-950 text-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gold-500/20 border border-gold-400/40 flex items-center justify-center">
              <Frame className="w-5 h-5 text-gold-300" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold">استودیو پوستر دیواری A3 و A1</h2>
              <p className="text-[11px] text-emerald-100/80">
                ابعاد چاپ: {toPersianDigits(poster.dimensions.widthMm)} × {toPersianDigits(poster.dimensions.heightMm)} میلی‌متر • {toPersianDigits(poster.memberCount)} عضو • {toPersianDigits(poster.generationCount)} نسل
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 transition-colors"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-stone-800/80 border border-ivory-300 dark:border-stone-700 p-3.5 space-y-2.5">
              <div className="text-xs font-extrabold text-stone-700 dark:text-stone-200">
                اندازه کاغذ پوستر
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PAPER_SIZES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setPaperSize(s.id)}
                    className={
                      'p-2 rounded-xl border text-center transition-all ' +
                      (paperSize === s.id
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-700 text-emerald-900 dark:text-emerald-200 ring-1 ring-emerald-600/40'
                        : 'border-ivory-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-ivory-100 dark:hover:bg-stone-700/50')
                    }
                  >
                    <div className="text-xs font-black">{s.label}</div>
                    <div className="text-[10px] opacity-75 mt-0.5">{s.desc}</div>
                  </button>
                ))}
              </div>

              {paperSize !== 'AUTO' && (
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={
                      'py-1.5 rounded-xl text-xs font-bold border transition-colors ' +
                      (orientation === 'landscape'
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-ivory-100 dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-700')
                    }
                  >
                    افقی (پیشنهادی)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('portrait')}
                    className={
                      'py-1.5 rounded-xl text-xs font-bold border transition-colors ' +
                      (orientation === 'portrait'
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-ivory-100 dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-ivory-300 dark:border-stone-700')
                    }
                  >
                    عمودی
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-stone-800/80 border border-ivory-300 dark:border-stone-700 p-3.5 space-y-2">
              <div className="text-xs font-extrabold text-stone-700 dark:text-stone-200">
                قالب طراحی ایرانی
              </div>
              <div className="space-y-1.5">
                {THEME_LIST.map((tId) => {
                  const t = POSTER_THEMES[tId];
                  const active = theme === tId;
                  return (
                    <button
                      key={tId}
                      type="button"
                      onClick={() => setTheme(tId)}
                      className={
                        'w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-right transition-all ' +
                        (active
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-700 ring-1 ring-emerald-600/40'
                          : 'border-ivory-300 dark:border-stone-700 hover:bg-ivory-100 dark:hover:bg-stone-700/40')
                      }
                    >
                      <span
                        className="w-6 h-6 rounded-lg border-2 shrink-0"
                        style={{ backgroundColor: t.bg, borderColor: t.frameOuter }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-stone-800 dark:text-stone-100">
                          {t.label}
                        </div>
                        <div className="text-[10px] text-stone-500 dark:text-stone-400 truncate">
                          {t.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-stone-800/80 border border-ivory-300 dark:border-stone-700 p-3.5 space-y-2.5">
              <div>
                <label className="text-xs font-bold text-stone-700 dark:text-stone-200 block mb-1">
                  عنوان روی پوستر (اختیاری)
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={'شجره‌نامه خاندان ' + project.name}
                  className="w-full px-3 py-2 rounded-xl bg-ivory-100 dark:bg-stone-900 border border-ivory-300 dark:border-stone-700 text-xs text-stone-800 dark:text-stone-100"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-stone-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showDates}
                  onChange={(e) => setShowDates(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>نمایش سال تولد و وفات روی کارت‌ها</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-stone-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showClan}
                  onChange={(e) => setShowClan(e.target.checked)}
                  className="w-4 h-4 accent-emerald-700"
                />
                <span>نمایش برچسب طایفه و تیره</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-8 flex flex-col gap-3">
            <div className="flex-1 min-h-[260px] sm:min-h-[380px] rounded-2xl bg-stone-200/80 dark:bg-stone-950 border border-ivory-300 dark:border-stone-800 p-3 sm:p-4 flex items-center justify-center overflow-hidden">
              <div
                className="w-full h-full flex items-center justify-center [&>svg]:max-w-full [&>svg]:max-h-[460px] [&>svg]:w-auto [&>svg]:h-auto [&>svg]:rounded-xl [&>svg]:shadow-xl"
                dangerouslySetInnerHTML={{ __html: poster.svg }}
              />
            </div>

            {notice && (
              <div className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-300 text-center">
                {notice}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadSvg()}
                className="flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-extrabold shadow-sm transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>دانلود پوستر برداری SVG (چاپخانه)</span>
              </button>

              <button
                type="button"
                disabled={exportingPng}
                onClick={() => void handleDownloadPng()}
                className="flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl bg-gold-500 hover:bg-gold-600 disabled:opacity-60 text-emerald-950 text-xs font-extrabold shadow-sm transition-colors"
              >
                {exportingPng ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <ImageIcon className="w-4 h-4 shrink-0" />
                )}
                <span>{exportingPng ? 'در حال ساخت PNG...' : 'دانلود تصویر باکیفیت PNG'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl bg-white dark:bg-stone-800 hover:bg-ivory-100 dark:hover:bg-stone-700 text-emerald-900 dark:text-emerald-300 border border-emerald-700/40 dark:border-emerald-700 text-xs font-extrabold transition-colors"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>چاپ مستقیم / ذخیره PDF ({paperSize === 'AUTO' ? 'خودکار' : paperSize})</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
