import { formatSpouseSummary } from '../utils/marriages';
import React from 'react';
import { BookSettings, Person, TreeLayout } from '../types/family';
import { BookPage, getDuplexGutterSide } from '../utils/bookEngine';
import {
  formatLifespan,
  getInitials,
  toPersianDigits,
} from '../utils/persian';
import { getChildrenOf, getFamilyStats, getParentsOf, getSpousesOf } from '../utils/treeOps';
import { buildPatronymicChain } from '../utils/smartSearch';
import { generateQrMatrix } from '../utils/qrCode';
import { isCloudAudioUrl } from '../utils/voiceMemories';
import { DEFAULT_OPENING_PHRASE, DEFAULT_OPENING_POEM } from '../utils/storage';

interface BookPagesProps {
  pages: BookPage[];
  people: Person[];
  settings: BookSettings;
  layout: TreeLayout;
}

const PageFooter: React.FC<{ pageNumber: number; title: string; duplexGutter?: boolean }> = ({
  pageNumber,
  title,
  duplexGutter,
}) => {
  const gutter = getDuplexGutterSide(pageNumber, duplexGutter);
  const padClass =
    gutter === 'odd'
      ? 'right-14 left-9'
      : gutter === 'even'
      ? 'left-14 right-9'
      : 'inset-x-10';
  return (
    <div
      className={`absolute bottom-6 ${padClass} flex items-center justify-between text-[11px] text-stone-500 border-t border-stone-200 pt-2`}
    >
      <span className="truncate max-w-[65%]">{title}</span>
      <span className="font-bold text-stone-700">صفحه {toPersianDigits(pageNumber)}</span>
    </div>
  );
};

const InlineQrSvg: React.FC<{ text: string; className?: string; fg?: string }> = ({
  text,
  className = 'w-20 h-20',
  fg = '#042A22',
}) => {
  const { size, modules } = generateQrMatrix(text);
  const quiet = 2;
  const viewSize = size + quiet * 2;
  return (
    <svg
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      className={`${className} shrink-0 rounded-lg border border-stone-200 bg-white p-1`}
      shapeRendering="crispEdges"
    >
      <rect width={viewSize} height={viewSize} fill="#FFFFFF" />
      {modules.map((row, r) =>
        row.map((cell, c) =>
          cell ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width="1"
              height="1"
              fill={fg}
            />
          ) : null
        )
      )}
    </svg>
  );
};

function getSolarHijriPrintDate(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date());
  } catch {
    return toPersianDigits(new Date().getFullYear());
  }
}

const CornerOrnament: React.FC<{ color: string; className?: string }> = ({ color, className = '' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    className={`w-12 h-12 pointer-events-none ${className}`}
    aria-hidden="true"
  >
    <path d="M4 4 H56 V10 H10 V56 H4 Z" fill={color} fillOpacity="0.85" />
    <path d="M16 16 H42 V20 H20 V42 H16 Z" fill={color} fillOpacity="0.45" />
    <path d="M26 26 L36 26 L26 36 Z" fill={color} fillOpacity="0.7" />
  </svg>
);

const FamilyCrestSvg: React.FC<{ initials: string; stroke: string; bg: string; text: string }> = ({
  initials,
  stroke,
  bg,
  text,
}) => (
  <div className="relative w-28 h-28 mx-auto mb-7 flex items-center justify-center">
    <svg viewBox="0 0 120 120" className="w-full h-full" aria-hidden="true">
      <polygon
        points="60,4 76,20 100,20 100,44 116,60 100,76 100,100 76,100 60,116 44,100 20,100 20,76 4,60 20,44 20,20 44,20"
        fill={bg}
        stroke={stroke}
        strokeWidth="2.5"
      />
      <circle cx="60" cy="60" r="40" fill="none" stroke={stroke} strokeWidth="1.2" strokeDasharray="3 3" />
      <circle cx="60" cy="60" r="32" fill="none" stroke={stroke} strokeWidth="1.5" />
    </svg>
    <span
      className="absolute inset-0 flex items-center justify-center font-black text-2xl"
      style={{ color: text }}
    >
      {initials}
    </span>
  </div>
);

interface CoverStats {
  totalPeople: number;
  generationCount: number;
}

const CoverPage: React.FC<{ settings: BookSettings; stats: CoverStats }> = ({ settings, stats }) => {
  const printDate = getSolarHijriPrintDate();
  const initials = getInitials(settings.familyName || 'خاندان');

  // 1) سلطنتی لاجوردی و طلایی (Royal Lapis & Gold)
  if (settings.coverTheme === 'lapis-tazhib') {
    return (
      <div className="w-full h-full bg-gradient-to-b from-[#0A1A3A] via-[#0F2754] to-[#081530] text-[#FAF5E8] p-10 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-5 border-2 border-[#E2BA68]/90 pointer-events-none" />
        <div className="absolute inset-8 border border-[#F3D28B]/40 pointer-events-none" />
        <CornerOrnament color="#F3D28B" className="absolute top-6 right-6" />
        <CornerOrnament color="#F3D28B" className="absolute top-6 left-6 -scale-x-100" />
        <CornerOrnament color="#F3D28B" className="absolute bottom-6 right-6 -scale-y-100" />
        <CornerOrnament color="#F3D28B" className="absolute bottom-6 left-6 -scale-x-100 -scale-y-100" />

        <div className="relative z-10 text-center pt-10">
          <div className="inline-block px-5 py-1.5 rounded-full bg-[#16346D]/80 border border-[#F3D28B]/60 text-[#F3D28B] text-xs font-extrabold tracking-wide">
            تبارنامه زرین • طراحی سلطنتی لاجوردی
          </div>
        </div>

        <div className="relative z-10 text-center px-6">
          <FamilyCrestSvg initials={initials} stroke="#F3D28B" bg="#143166" text="#FFF2CF" />
          <h1 className="text-4xl font-black text-[#FFF2CF] leading-snug">
            {settings.title || 'شجره‌نامه خانوادگی'}
          </h1>
          <div className="w-36 h-0.5 bg-gradient-to-r from-transparent via-[#F3D28B] to-transparent mx-auto my-5" />
          <p className="text-base text-[#D7E2F5] leading-relaxed max-w-md mx-auto">
            {settings.subtitle}
          </p>
          <div className="mt-7 inline-block px-7 py-2 rounded-2xl bg-[#FAF5E8] text-[#0E224A] border-2 border-[#E2BA68] text-lg font-black shadow-md">
            {settings.familyName}
          </div>

          <div className="mt-6 flex items-center justify-center gap-3 text-xs font-bold">
            <span className="px-3.5 py-1 rounded-full bg-white/10 border border-[#F3D28B]/40 text-[#F3D28B]">
              {toPersianDigits(stats.totalPeople)} عضو ثبت‌شده
            </span>
            <span className="px-3.5 py-1 rounded-full bg-white/10 border border-[#F3D28B]/40 text-[#F3D28B]">
              {toPersianDigits(stats.generationCount)} نسل
            </span>
          </div>
        </div>

        <div className="relative z-10 text-center pb-8 text-sm text-[#F3D28B] space-y-1">
          <div className="font-bold">گردآورنده: {settings.author}</div>
          <div className="text-xs text-[#D7E2F5]/85">
            سال تدوین: {toPersianDigits(settings.publicationYear)} • تاریخ چاپ: {printDate}
          </div>
        </div>
      </div>
    );
  }

  // 2) زمردی ایرانی (Persian Emerald Heritage)
  if (settings.coverTheme === 'classic-gold') {
    return (
      <div className="w-full h-full bg-gradient-to-b from-[#042A22] via-[#06382E] to-[#03211B] text-[#FDFBF7] p-10 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-5 border-2 border-[#C49A45]/85 pointer-events-none" />
        <div className="absolute inset-8 border border-[#D8B36A]/45 pointer-events-none" />
        <CornerOrnament color="#D8B36A" className="absolute top-6 right-6" />
        <CornerOrnament color="#D8B36A" className="absolute top-6 left-6 -scale-x-100" />
        <CornerOrnament color="#D8B36A" className="absolute bottom-6 right-6 -scale-y-100" />
        <CornerOrnament color="#D8B36A" className="absolute bottom-6 left-6 -scale-x-100 -scale-y-100" />

        <div className="relative z-10 text-center pt-10">
          <div className="inline-block px-5 py-1.5 rounded-full bg-[#094335]/80 border border-[#D8B36A]/60 text-[#D8B36A] text-xs font-extrabold tracking-wide">
            یادنامه و تبارنامه زمردی ایرانی
          </div>
        </div>

        <div className="relative z-10 text-center px-6">
          <FamilyCrestSvg initials={initials} stroke="#D8B36A" bg="#094335" text="#F8E7C0" />
          <h1 className="text-4xl font-black leading-snug text-[#F8E7C0]">
            {settings.title || 'شجره‌نامه خانوادگی'}
          </h1>
          <div className="w-32 h-0.5 bg-gradient-to-r from-transparent via-[#D8B36A] to-transparent mx-auto my-5" />
          <p className="text-base text-[#E2D4BC] leading-relaxed max-w-md mx-auto">
            {settings.subtitle}
          </p>
          <div className="mt-7 inline-block px-7 py-2 rounded-2xl bg-[#094335] border-2 border-[#C49A45]/70 text-[#F8E7C0] text-lg font-black shadow-md">
            {settings.familyName}
          </div>

          <div className="mt-6 flex items-center justify-center gap-3 text-xs font-bold">
            <span className="px-3.5 py-1 rounded-full bg-white/10 border border-[#D8B36A]/40 text-[#F8E7C0]">
              {toPersianDigits(stats.totalPeople)} عضو ثبت‌شده
            </span>
            <span className="px-3.5 py-1 rounded-full bg-white/10 border border-[#D8B36A]/40 text-[#F8E7C0]">
              {toPersianDigits(stats.generationCount)} نسل
            </span>
          </div>
        </div>

        <div className="relative z-10 text-center pb-8 text-sm text-[#D8B36A]/95 space-y-1">
          <div className="font-bold">گردآورنده: {settings.author}</div>
          <div className="text-xs text-[#E2D4BC]/85">
            سال تدوین: {toPersianDigits(settings.publicationYear)} • تاریخ چاپ: {printDate}
          </div>
        </div>
      </div>
    );
  }

  // Legacy theme: persian-heritage
  if (settings.coverTheme === 'persian-heritage') {
    return (
      <div className="w-full h-full bg-[#FAF3E3] text-[#2C241E] p-10 flex flex-col justify-between relative">
        <div className="absolute inset-5 border-[3px] border-[#0E6B6B] pointer-events-none" />
        <div className="absolute inset-8 border border-[#B8503A]/70 pointer-events-none" />

        <div className="relative z-10 text-center pt-10">
          <div className="text-xs font-bold text-[#B8503A] tracking-wider">
            دفتر میراث و تبار ایرانی
          </div>
        </div>

        <div className="relative z-10 text-center px-6">
          <FamilyCrestSvg initials={initials} stroke="#0E6B6B" bg="#F3E7CC" text="#0E6B6B" />
          <h1 className="text-4xl font-black text-[#0E6B6B] leading-snug">
            {settings.title || 'شجره‌نامه خانوادگی'}
          </h1>
          <p className="mt-5 text-base text-[#5C4938] leading-relaxed max-w-md mx-auto">
            {settings.subtitle}
          </p>
          <div className="mt-7 inline-block px-7 py-2 rounded-full bg-[#B8503A] text-white font-bold text-base shadow-sm">
            {settings.familyName}
          </div>
          <div className="mt-5 flex items-center justify-center gap-3 text-xs font-bold text-[#0E6B6B]">
            <span className="px-3 py-1 rounded-full bg-[#0E6B6B]/10">{toPersianDigits(stats.totalPeople)} عضو</span>
            <span className="px-3 py-1 rounded-full bg-[#0E6B6B]/10">{toPersianDigits(stats.generationCount)} نسل</span>
          </div>
        </div>

        <div className="relative z-10 text-center pb-8 text-sm text-[#4A3B2D] space-y-1">
          <div className="font-bold">گردآورنده: {settings.author}</div>
          <div className="text-xs text-[#7D6550]">
            سال {toPersianDigits(settings.publicationYear)} • {printDate}
          </div>
        </div>
      </div>
    );
  }

  // Legacy theme: vintage-album
  if (settings.coverTheme === 'vintage-album') {
    return (
      <div className="w-full h-full bg-[#F4ECDD] text-[#3B2A1E] p-12 flex flex-col justify-between relative">
        <div className="absolute inset-6 border border-[#8C6A4A]/60 pointer-events-none" />
        <div className="absolute inset-9 border-2 border-double border-[#6E4F35]/50 pointer-events-none" />

        <div className="relative z-10 text-center pt-8">
          <p className="text-xs font-bold tracking-widest text-[#8C6A4A]">
            آلبوم خاطرات و نسب‌نامه خاندان
          </p>
        </div>

        <div className="relative z-10 text-center px-6">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-[#8B3A2B] text-[#F4ECDD] border-4 border-[#D6B894] flex items-center justify-center font-black text-xl shadow-md">
            {toPersianDigits(settings.publicationYear)}
          </div>
          <h1 className="text-4xl font-black text-[#2E1F14] leading-snug">
            {settings.title || 'شجره‌نامه خانوادگی'}
          </h1>
          <p className="mt-5 text-base text-[#5C4433] leading-relaxed max-w-md mx-auto">
            {settings.subtitle}
          </p>
          <div className="mt-7 inline-block px-6 py-1.5 border-y-2 border-[#8C6A4A] text-[#3B2A1E] font-extrabold text-lg">
            {settings.familyName}
          </div>
        </div>

        <div className="relative z-10 text-center pb-8 text-sm text-[#5C4433] space-y-1">
          <div>
            به کوشش: <strong className="text-[#2E1F14]">{settings.author}</strong>
          </div>
          <div className="text-xs text-[#7A5E44]">{printDate}</div>
        </div>
      </div>
    );
  }

  // 3) مدرن مینیمال (Clean Contemporary Editorial)
  return (
    <div className="w-full h-full bg-[#FCFBF9] text-stone-900 p-14 flex flex-col justify-between relative">
      <div className="absolute inset-6 border border-stone-200 pointer-events-none" />

      <div className="relative z-10 flex items-center justify-between border-b-2 border-stone-900 pb-4">
        <span className="text-xs font-extrabold tracking-wider text-emerald-900">
          شجره‌نگار • ویرایش مدرن
        </span>
        <span className="text-xs font-semibold text-stone-500">
          {printDate}
        </span>
      </div>

      <div className="relative z-10 my-auto py-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-stone-100 border border-stone-200 text-xs font-bold text-stone-700 mb-5">
          <span>{toPersianDigits(stats.totalPeople)} عضو</span>
          <span>•</span>
          <span>{toPersianDigits(stats.generationCount)} نسل</span>
        </div>
        <p className="text-sm font-extrabold text-emerald-800 mb-3">{settings.familyName}</p>
        <h1 className="text-5xl font-black leading-tight text-stone-900">
          {settings.title || 'شجره‌نامه خانوادگی'}
        </h1>
        <div className="w-24 h-1.5 bg-gradient-to-l from-amber-600 to-emerald-800 my-7 rounded-full" />
        <p className="text-lg text-stone-600 leading-relaxed max-w-md">
          {settings.subtitle}
        </p>
      </div>

      <div className="relative z-10 border-t border-stone-200 pt-5 flex items-center justify-between text-sm text-stone-600">
        <span>گردآورنده: <strong className="text-stone-900">{settings.author}</strong></span>
        <span className="text-xs text-stone-500">
          سال تدوین {toPersianDigits(settings.publicationYear)}
        </span>
      </div>
    </div>
  );
};

export const BookPages: React.FC<BookPagesProps> = ({
  pages,
  people,
  settings,
  layout,
}) => {
  const stats = getFamilyStats(people);
  const sizeClass = `size-${settings.pageSize}`;
  const headingFontClass = `book-heading-${settings.headingFont ?? 'vazirmatn'}`;
  const bodySizeClass = `book-body-${settings.fontSize ?? 'md'}`;
  const duplexGutter = settings.duplexGutter ?? true;

  const getGutterClass = (pageNumber: number) => {
    const side = getDuplexGutterSide(pageNumber, duplexGutter);
    if (side === 'odd') return 'book-gutter-odd';
    if (side === 'even') return 'book-gutter-even';
    return '';
  };

  return (
    <>
      {pages.map((page, idx) => {
        if (page.kind === 'cover') {
          return (
            <div key={`p-${idx}`} className={`book-page-sheet ${sizeClass} ${headingFontClass} rounded-md`}>
              <CoverPage settings={settings} stats={{ totalPeople: stats.totalMembers, generationCount: stats.generationsCount }} />
            </div>
          );
        }

        const gutterClass = getGutterClass(page.pageNumber);

        if (page.kind === 'opening') {
          const phrase = settings.openingPhrase?.trim() || DEFAULT_OPENING_PHRASE;
          const poem = settings.openingPoem?.trim() ?? DEFAULT_OPENING_POEM;
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-10 sm:p-12 flex flex-col justify-between bg-[#FCF9F2]`}
            >
              {/* Ornate Tazhib Double Border */}
              <div className="absolute inset-6 border-2 border-[#B89242]/55 pointer-events-none rounded-sm" />
              <div className="absolute inset-8 border border-[#094335]/30 pointer-events-none rounded-sm" />

              <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6">
                {/* Shamseh Medallion SVG */}
                <svg viewBox="0 0 180 180" className="w-36 h-36 mb-6" aria-hidden="true">
                  <g transform="translate(90,90)">
                    {[0, 30, 60, 90, 120, 150].map((deg) => (
                      <rect
                        key={deg}
                        x="-42"
                        y="-42"
                        width="84"
                        height="84"
                        rx="6"
                        fill="none"
                        stroke="#B89242"
                        strokeWidth="1.2"
                        opacity="0.7"
                        transform={`rotate(${deg})`}
                      />
                    ))}
                    <circle r="48" fill="#094335" fillOpacity="0.06" stroke="#094335" strokeWidth="1.4" />
                    <circle r="38" fill="#FAF3E3" stroke="#B89242" strokeWidth="1.6" />
                    <circle r="30" fill="none" stroke="#094335" strokeWidth="0.9" strokeDasharray="3 3" />
                    <text
                      x="0"
                      y="6"
                      textAnchor="middle"
                      fontSize="16"
                      fontWeight="800"
                      fill="#094335"
                    >
                      شجره‌نگار
                    </text>
                  </g>
                </svg>

                <h2 className={`${headingFontClass} text-3xl font-black text-[#094335] leading-relaxed`}>
                  {phrase}
                </h2>

                <div className="w-32 h-0.5 bg-gradient-to-r from-transparent via-[#B89242] to-transparent my-6" />

                {poem && (
                  <p className={`${headingFontClass} text-base text-stone-700 leading-9 whitespace-pre-line max-w-md`}>
                    {poem}
                  </p>
                )}

                <div className="mt-10 px-6 py-3 rounded-2xl border border-[#B89242]/45 bg-white/80">
                  <div className="text-xs text-stone-500">تقدیم به ریشه‌ها و نسل‌های</div>
                  <div className={`${headingFontClass} text-lg font-extrabold text-[#094335] mt-1`}>
                    {settings.familyName}
                  </div>
                </div>
              </div>

              <div className="relative z-10 text-center pb-6 text-xs text-stone-500">
                تدوین و گردآوری: <strong className="text-stone-700">{settings.author}</strong> — سال{' '}
                {toPersianDigits(settings.publicationYear)}
              </div>
            </div>
          );
        }

        if (page.kind === 'preface') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-10 sm:p-12 flex flex-col justify-between`}
            >
              <div>
                <div className="border-b-2 border-emerald-900/20 pb-4 mb-8">
                  <p className="text-xs font-bold text-gold-700 mb-1">شناسنامه و پیشگفتار</p>
                  <h2 className={`${headingFontClass} text-2xl font-black text-emerald-950`}>
                    {settings.title}
                  </h2>
                </div>

                {/* Colophon box */}
                <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-ivory-50 border border-ivory-300 text-xs mb-8">
                  <div>
                    <span className="text-stone-500">نام خاندان: </span>
                    <span className="font-bold text-stone-900">{settings.familyName}</span>
                  </div>
                  <div>
                    <span className="text-stone-500">گردآورنده: </span>
                    <span className="font-bold text-stone-900">{settings.author}</span>
                  </div>
                  <div>
                    <span className="text-stone-500">سال تدوین: </span>
                    <span className="font-bold text-stone-900">
                      {toPersianDigits(settings.publicationYear)}
                    </span>
                  </div>
                  <div>
                    <span className="text-stone-500">آمار ثبت‌شده: </span>
                    <span className="font-bold text-stone-900">
                      {toPersianDigits(stats.totalMembers)} عضو در{' '}
                      {toPersianDigits(stats.generationsCount)} نسل
                    </span>
                  </div>
                </div>

                <h3 className={`${headingFontClass} text-lg font-extrabold text-emerald-950 mb-3`}>
                  مقدمه و تقدیم‌نامه
                </h3>
                <p className={`${bodySizeClass} text-stone-700 whitespace-pre-line text-justify`}>
                  {settings.preface || 'تقدیم به تمامی نیاکان و نسل‌های آینده این خاندان.'}
                </p>

                {settings.includeQrCode && (() => {
                  const qrUrl = settings.qrCodeUrl || 'https://hidooch980.github.io/shajareh-negar/';
                  return (
                    <div className="mt-8 p-4 rounded-2xl border border-ivory-300 bg-ivory-50/80 flex items-center gap-4">
                      <InlineQrSvg text={qrUrl} className="w-20 h-20" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-emerald-950">
                          نسخه آنلاین و تعاملی شجره‌نامه
                        </div>
                        <p className="text-[11px] text-stone-600 mt-1 leading-relaxed">
                          کد QR را با دوربین گوشی اسکن کنید تا به نسخه آنلاین شجره‌نامه دسترسی داشته باشید.
                        </p>
                        <div className="text-[10px] text-stone-500 mt-1 truncate" dir="ltr">
                          {qrUrl}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        if (page.kind === 'toc') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-10 sm:p-12`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-4 mb-8">
                <p className="text-xs font-bold text-gold-700 mb-1">راهنمای کتاب</p>
                <h2 className={`${headingFontClass} text-2xl font-black text-emerald-950`}>فهرست مطالب</h2>
              </div>

              <div className="space-y-3.5">
                {page.entries.map((entry, eIdx) => (
                  <div
                    key={eIdx}
                    className="flex items-baseline justify-between gap-3 border-b border-dotted border-stone-300 pb-2"
                  >
                    <div>
                      <div className="text-sm font-bold text-stone-900">{entry.title}</div>
                      {entry.subtitle && (
                        <div className="text-[11px] text-stone-500 mt-0.5">
                          {toPersianDigits(entry.subtitle)}
                        </div>
                      )}
                    </div>
                    <span className="text-sm font-extrabold text-emerald-900 shrink-0">
                      {toPersianDigits(entry.pageNumber)}
                    </span>
                  </div>
                ))}
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        if (page.kind === 'tree') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-8 sm:p-10 flex flex-col`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-3 mb-4">
                <p className="text-xs font-bold text-gold-700">نمای گرافیکی</p>
                <h2 className={`${headingFontClass} text-xl font-black text-emerald-950`}>
                  نمودار جامع شجره‌نامه {settings.familyName}
                </h2>
              </div>

              <div className="flex-1 rounded-xl border border-ivory-300 bg-ivory-50/70 p-3 flex items-center justify-center overflow-hidden mb-10">
                {layout.nodes.length === 0 ? (
                  <p className="text-sm text-stone-500">عضوی برای نمایش در نمودار ثبت نشده است.</p>
                ) : (
                  <svg
                    viewBox={`0 0 ${layout.width} ${layout.height}`}
                    className="w-full h-full max-h-[210mm]"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    {layout.edges.map((e) => (
                      <path
                        key={e.id}
                        d={e.path}
                        fill="none"
                        stroke="#8C7355"
                        strokeWidth="2.2"
                      />
                    ))}
                    {layout.spouseLinks.map((s) => (
                      <line
                        key={s.id}
                        x1={s.x1}
                        y1={s.y1}
                        x2={s.x2}
                        y2={s.y2}
                        stroke="#C49A45"
                        strokeWidth="2.8"
                        strokeDasharray="6 4"
                      />
                    ))}
                    {layout.nodes.map((n) => {
                      const p = n.person;
                      const isMale = p.gender === 'male';
                      return (
                        <g key={p.id}>
                          <rect
                            x={n.x}
                            y={n.y}
                            width={n.width}
                            height={n.height}
                            rx="14"
                            fill="#FFFFFF"
                            stroke={isMale ? '#0E6B50' : '#B85050'}
                            strokeWidth="2"
                          />
                          <rect
                            x={n.x}
                            y={n.y}
                            width={n.width}
                            height="8"
                            rx="4"
                            fill={isMale ? '#0E6B50' : '#B85050'}
                          />
                          <text
                            x={n.x + n.width / 2}
                            y={n.y + 42}
                            textAnchor="middle"
                            fontSize="14"
                            fontWeight="800"
                            fill="#1C1917"
                          >
                            {p.fullName}
                          </text>
                          <text
                            x={n.x + n.width / 2}
                            y={n.y + 66}
                            textAnchor="middle"
                            fontSize="11.5"
                            fill="#57534E"
                          >
                            {formatLifespan(p.birthDate, p.deathDate, p.isAlive)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                )}
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        if (page.kind === 'stats') {
          const s = page.stats;
          const livingPct = s.totalMembers > 0 ? Math.round((s.livingCount / s.totalMembers) * 100) : 0;
          const deceasedPct = s.totalMembers > 0 ? 100 - livingPct : 0;
          const maxPlaceCount = s.topBirthPlaces[0]?.count ?? 1;

          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-9 sm:p-11`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-3 mb-6">
                <p className="text-xs font-bold text-gold-700">نمای تحلیلی</p>
                <h2 className={`${headingFontClass} text-xl font-black text-emerald-950`}>
                  آمار و پراکندگی خاندان {settings.familyName}
                </h2>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-4 gap-3 mb-6">
                {[
                  { label: 'کل اعضای ثبت‌شده', val: s.totalMembers, accent: 'border-emerald-700/40 bg-emerald-50/70 text-emerald-950' },
                  { label: 'تعداد نسل‌ها', val: s.generationsCount, accent: 'border-gold-500/50 bg-amber-50/70 text-amber-950' },
                  { label: 'در قید حیات', val: s.livingCount, accent: 'border-teal-600/40 bg-teal-50/70 text-teal-950' },
                  { label: 'جاودان‌یاد (درگذشته)', val: s.deceasedCount, accent: 'border-stone-400/50 bg-stone-100/80 text-stone-900' },
                ].map((kpi) => (
                  <div key={kpi.label} className={`rounded-2xl border p-3 text-center ${kpi.accent}`}>
                    <div className={`${headingFontClass} text-2xl font-black`}>
                      {toPersianDigits(kpi.val)}
                    </div>
                    <div className="text-[10px] font-bold mt-1 opacity-80">{kpi.label}</div>
                  </div>
                ))}
              </div>

              {/* Living vs Deceased Proportion Bar */}
              <div className="rounded-2xl border border-ivory-300 bg-ivory-50/70 p-4 mb-6">
                <div className="flex items-center justify-between text-xs font-bold text-stone-700 mb-2">
                  <span>نسبت اعضای در قید حیات و درگذشتگان</span>
                  <span>
                    {toPersianDigits(livingPct)}٪ در قید حیات — {toPersianDigits(deceasedPct)}٪ درگذشته
                  </span>
                </div>
                <div className="w-full h-3.5 rounded-full overflow-hidden bg-stone-200 flex">
                  <div
                    className="h-full bg-emerald-700"
                    style={{ width: `${livingPct}%` }}
                  />
                  <div
                    className="h-full bg-amber-600/80"
                    style={{ width: `${deceasedPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-5">
                {/* Top Birthplaces */}
                <div className="rounded-2xl border border-ivory-300 bg-white p-4">
                  <h3 className={`${headingFontClass} text-sm font-extrabold text-emerald-950 mb-3`}>
                    پراکندگی زادگاه‌ها و شهرها
                  </h3>
                  {s.topBirthPlaces.length === 0 ? (
                    <p className="text-xs text-stone-500">زادگاهی برای اعضا ثبت نشده است.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {s.topBirthPlaces.map((item) => {
                        const pct = Math.max(12, Math.round((item.count / maxPlaceCount) * 100));
                        return (
                          <div key={item.place} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-stone-800">{item.place}</span>
                              <span className="text-stone-600">
                                {toPersianDigits(item.count)} نفر
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-ivory-200 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-emerald-800"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Oldest Ancestors */}
                <div className="rounded-2xl border border-ivory-300 bg-white p-4">
                  <h3 className={`${headingFontClass} text-sm font-extrabold text-emerald-950 mb-3`}>
                    قدیمی‌ترین نیاکان ثبت‌شده
                  </h3>
                  {s.oldestAncestors.length === 0 ? (
                    <p className="text-xs text-stone-500">تاریخ تولدی برای مقایسه ثبت نشده است.</p>
                  ) : (
                    <div className="space-y-2">
                      {s.oldestAncestors.map((anc, i) => (
                        <div
                          key={anc.id}
                          className="flex items-center justify-between gap-2 pb-1.5 border-b border-ivory-200 last:border-0 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="inline-block w-5 text-gold-700 font-extrabold">
                              {toPersianDigits(i + 1)}.
                            </span>
                            <span className="font-bold text-stone-900">{anc.fullName}</span>
                            {anc.birthPlace && (
                              <span className="text-[10px] text-stone-500 mr-1.5">
                                ({anc.birthPlace})
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-bold text-emerald-900 shrink-0">
                            {anc.birthYear}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        if (page.kind === 'chapter') {
          const isTwoCol = settings.bioLayout === 'two-column';
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-9 sm:p-11`}
            >
              <div className="flex items-center justify-between border-b-2 border-emerald-900/20 pb-3 mb-5">
                <div>
                  {page.isChapterStart && (
                    <span className="text-[11px] font-bold text-gold-700 block">
                      فصل‌بندی نسل‌ها
                    </span>
                  )}
                  <h2 className={`${headingFontClass} text-xl font-black text-emerald-950`}>
                    {page.chapterTitle}
                  </h2>
                </div>
                <span className="text-xs px-2.5 py-1 rounded-full bg-ivory-100 text-stone-600 border border-ivory-300">
                  {settings.familyName}
                </span>
              </div>

              <div className="space-y-4">
                {page.members.map((m) => {
                  const parents = getParentsOf(people, m);
                  const spouses = getSpousesOf(people, m);
                  const children = getChildrenOf(people, m.id);
                  const isMale = m.gender === 'male';
                  const cloudVoice = m.voiceMemories?.find((v) => isCloudAudioUrl(v.audioUrl));
                  const patronymicChain = buildPatronymicChain(m, people);

                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-ivory-300 bg-ivory-50/50 p-4"
                    >
                      <div className="flex items-start gap-3.5">
                        {m.photo ? (
                          <img
                            src={m.photo}
                            alt={m.fullName}
                            className="w-16 h-16 rounded-xl object-cover border border-ivory-300 shrink-0"
                          />
                        ) : (
                          <div
                            className={`w-16 h-16 rounded-xl flex items-center justify-center font-extrabold text-base shrink-0 border ${
                              isMale
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : 'bg-rose-50 text-rose-900 border-rose-200'
                            }`}
                          >
                            {getInitials(m.fullName)}
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className={`${headingFontClass} text-base font-extrabold text-stone-900`}>
                              {m.fullName}
                              {m.nickname && (
                                <span className="text-xs font-medium text-gold-700 mr-2">
                                  ({m.nickname})
                                </span>
                              )}
                            </h3>
                            <span className="text-xs font-semibold text-emerald-900">
                              {formatLifespan(m.birthDate, m.deathDate, m.isAlive)}
                            </span>
                          </div>
                          {patronymicChain && (
                            <p className="text-[11px] font-semibold text-emerald-800 mt-0.5">
                              {patronymicChain}
                            </p>
                          )}

                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-600">
                            {m.birthPlace && <span>زادگاه: {m.birthPlace}</span>}
                            {m.residence && <span>محل سکونت: {m.residence}</span>}
                            {m.clan && <span>طایفه: {m.clan}</span>}
                            {m.subBranch && <span>تیره: {m.subBranch}</span>}
                            {!m.isAlive && m.deathPlace && (
                              <span>آرامگاه / محل وفات: {m.deathPlace}</span>
                            )}
                            {m.occupation && <span>پیشه: {m.occupation}</span>}
                          </div>

                          {/* Family cross-references */}
                          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-700">
                            {parents.length > 0 && (
                              <span>
                                <strong className="text-stone-900">والدین:</strong>{' '}
                                {parents.map((x) => x.fullName).join(' و ')}
                              </span>
                            )}
                            {spouses.length > 0 && (
                              <span>
                                <strong className="text-stone-900">
                                  {spouses.length > 1 ? 'همسران:' : 'همسر:'}
                                </strong>{' '}
                                {spouses.map((x) => formatSpouseSummary(m, x)).join('، ')}
                              </span>
                            )}
                            {children.length > 0 && (
                              <span>
                                <strong className="text-stone-900">فرزندان:</strong>{' '}
                                {children.map((x) => x.fullName).join('، ')}
                              </span>
                            )}
                          </div>

                          {m.biography && (
                            <p
                              className={`mt-2.5 ${bodySizeClass} text-stone-700 text-justify ${
                                isTwoCol ? 'book-bio-two-col' : ''
                              }`}
                            >
                              {m.biography}
                            </p>
                          )}
                        </div>

                        {/* Printable Voice Memory QR Code */}
                        {cloudVoice && (
                          <div className="shrink-0 w-24 rounded-xl border border-teal-200 bg-white p-2 text-center">
                            <InlineQrSvg
                              text={cloudVoice.audioUrl}
                              className="w-16 h-16 mx-auto"
                              fg="#0F766E"
                            />
                            <div className="text-[9px] font-extrabold text-teal-900 mt-1 leading-tight">
                              شنیدن خاطره صوتی
                            </div>
                            <div className="text-[8px] text-stone-500 mt-0.5 truncate">
                              (اسکن کنید)
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        if (page.kind === 'memorial') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-9 sm:p-11 bg-[#FAF9F7]`}
            >
              <div className="border-b-2 border-stone-400/50 pb-3 mb-5 flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-bold text-stone-500">یادشان گرامی و نامشان جاودان</p>
                  <h2 className={`${headingFontClass} text-xl font-black text-stone-900`}>
                    فصل یادبود درگذشتگان خاندان
                  </h2>
                </div>
                {page.totalParts > 1 && (
                  <span className="text-xs text-stone-500">
                    بخش {toPersianDigits(page.partIndex)} از {toPersianDigits(page.totalParts)}
                  </span>
                )}
              </div>

              <p className="text-xs text-stone-600 italic mb-5 leading-6 border-r-2 border-stone-400 pr-3">
                در گرامی‌داشت یاد و خاطره عزیزانی که ریشه‌های این خاندان را استوار ساختند و مهر و نام نیکشان در دل نسل‌ها زنده است.
              </p>

              <div className={`grid gap-3.5 ${settings.pageSize === 'A5' ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {page.deceased.map((person) => (
                  <div
                    key={person.id}
                    className="rounded-2xl border-2 border-stone-300/90 bg-white p-3.5 relative"
                  >
                    <div className="flex items-center gap-3">
                      {person.photo ? (
                        <img
                          src={person.photo}
                          alt={person.fullName}
                          className="w-14 h-14 rounded-xl object-cover grayscale border border-stone-300 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-stone-100 border border-stone-300 text-stone-700 font-extrabold text-sm flex items-center justify-center shrink-0">
                          {getInitials(person.fullName)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className={`${headingFontClass} text-sm font-extrabold text-stone-900 truncate`}>
                          {person.fullName}
                        </h3>
                        <div className="text-xs font-bold text-stone-600 mt-0.5">
                          {formatLifespan(person.birthDate, person.deathDate, false)}
                        </div>
                        <div className="text-[10px] text-stone-500 mt-1 truncate">
                          {person.birthPlace ? `زادگاه: ${person.birthPlace}` : ''}
                          {person.birthPlace && person.deathPlace ? ' • ' : ''}
                          {person.deathPlace ? `آرامگاه: ${person.deathPlace}` : ''}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        if (page.kind === 'timeline') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-10 sm:p-12`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-3 mb-6 flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-bold text-gold-700">گاه‌شمار تاریخی</p>
                  <h2 className={`${headingFontClass} text-xl font-black text-emerald-950`}>
                    خط زمانی خاندان {settings.familyName}
                  </h2>
                </div>
                {page.totalParts > 1 && (
                  <span className="text-xs text-stone-500">
                    بخش {toPersianDigits(page.partIndex)} از {toPersianDigits(page.totalParts)}
                  </span>
                )}
              </div>

              <div className="space-y-2.5 pr-4 border-r-2 border-gold-500/50">
                {page.events.map((ev) => (
                  <div key={ev.id} className="flex items-baseline justify-between gap-3 py-1 border-b border-stone-100 text-xs">
                    <div className="min-w-0">
                      <span className="font-extrabold text-emerald-900 ml-2">
                        {ev.dateLabel}
                      </span>
                      <span className="font-bold text-stone-900">{ev.title}</span>
                      {ev.subtitle && (
                        <span className="text-stone-500 mr-1.5">— {ev.subtitle}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        if (page.kind === 'gallery') {
          const personMap = new Map(people.map((p) => [p.id, p]));
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-9 sm:p-11`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-3 mb-5 flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-bold text-gold-700">آلبوم یادگاری</p>
                  <h2 className={`${headingFontClass} text-xl font-black text-emerald-950`}>
                    گالری تصاویر خاندان
                  </h2>
                </div>
                {page.totalParts > 1 && (
                  <span className="text-xs text-stone-500">
                    بخش {toPersianDigits(page.partIndex)} از {toPersianDigits(page.totalParts)}
                  </span>
                )}
              </div>

              <div className={`grid gap-4 ${settings.pageSize === 'A5' ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {page.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl overflow-hidden border border-ivory-300 bg-ivory-50/60"
                  >
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="w-full h-44 object-cover"
                    />
                    <div className="p-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-xs font-extrabold text-stone-900 truncate">
                          {item.title}
                        </h3>
                        {item.date && (
                          <span className="text-[10px] font-bold text-gold-700 shrink-0">
                            {toPersianDigits(item.date)}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="text-[11px] text-stone-600 mt-1 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                      {item.taggedMemberIds.length > 0 && (
                        <p className="text-[10px] text-stone-500 mt-1 truncate">
                          اعضا: {item.taggedMemberIds.map((id) => personMap.get(id)?.fullName).filter(Boolean).join('، ')}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        if (page.kind === 'keepsake') {
          const lineCount = settings.pageSize === 'A5' ? 11 : settings.pageSize === 'B5' ? 14 : 17;
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-10 sm:p-12 bg-[#FDFBF7] flex flex-col justify-between`}
            >
              {/* Subtle corner ornaments */}
              <div className="absolute inset-5 border border-[#C49A45]/35 pointer-events-none rounded-sm" />

              <div className="relative z-10">
                <div className="border-b-2 border-[#C49A45]/45 pb-3 mb-6 flex items-baseline justify-between">
                  <div>
                    <p className="text-xs font-bold text-gold-700">دفتر یادبود پس از چاپ</p>
                    <h2 className={`${headingFontClass} text-xl font-black text-emerald-950`}>
                      یادگاری و دست‌خط اعضای خانواده
                    </h2>
                  </div>
                  <span className="text-xs text-stone-500">
                    صفحه {toPersianDigits(page.keepsakeIndex)} از {toPersianDigits(page.totalKeepsake)}
                  </span>
                </div>

                <div className="space-y-6 mt-6">
                  {Array.from({ length: lineCount }).map((_, lineIdx) => (
                    <div
                      key={lineIdx}
                      className="border-b border-dashed border-stone-300/90 h-5"
                    />
                  ))}
                </div>
              </div>

              <div className="relative z-10 mb-10 pt-4 border-t border-[#C49A45]/35 flex items-center justify-between text-xs text-stone-600">
                <span>نام و امضا: ................................................</span>
                <span>تاریخ: ....... / ....... / ۱۴....</span>
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
            </div>
          );
        }

        // Alphabetical Index Page
        return (
          <div
            key={`p-${idx}`}
            className={`book-page-sheet ${sizeClass} ${gutterClass} rounded-md p-10 sm:p-12`}
          >
            <div className="border-b-2 border-emerald-900/20 pb-3 mb-6 flex items-baseline justify-between">
              <div>
                <p className="text-xs font-bold text-gold-700">فهرست راهنما</p>
                <h2 className={`${headingFontClass} text-xl font-black text-emerald-950`}>
                  نمایه الفبایی اعضا
                </h2>
              </div>
              {page.totalParts > 1 && (
                <span className="text-xs text-stone-500">
                  بخش {toPersianDigits(page.partIndex)} از {toPersianDigits(page.totalParts)}
                </span>
              )}
            </div>

            <div className="divide-y divide-stone-200 text-xs">
              {page.entries.map((entry) => (
                <div
                  key={entry.personId}
                  className="py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-stone-900">{entry.fullName}</span>
                    {entry.nickname && (
                      <span className="text-stone-500 mr-1.5">({entry.nickname})</span>
                    )}
                    <span className="text-stone-400 mx-2">•</span>
                    <span className="text-stone-600">{entry.generationLabel}</span>
                    <span className="text-stone-400 mx-2">•</span>
                    <span className="text-stone-500">{entry.lifespan}</span>
                  </div>
                  <span className="font-extrabold text-emerald-900 shrink-0">
                    {entry.pageNumber > 0 ? `ص ${toPersianDigits(entry.pageNumber)}` : '—'}
                  </span>
                </div>
              ))}
            </div>

            <PageFooter pageNumber={page.pageNumber} title={settings.title} duplexGutter={duplexGutter} />
          </div>
        );
      })}
    </>
  );
};
