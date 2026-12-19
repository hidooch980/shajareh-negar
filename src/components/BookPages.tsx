import React from 'react';
import { BookSettings, Person, TreeLayout } from '../types/family';
import { BookPage } from '../utils/bookEngine';
import {
  formatLifespan,
  getInitials,
  toPersianDigits,
} from '../utils/persian';
import { getChildrenOf, getFamilyStats, getParentsOf, getSpousesOf } from '../utils/treeOps';
import { generateQrMatrix } from '../utils/qrCode';

interface BookPagesProps {
  pages: BookPage[];
  people: Person[];
  settings: BookSettings;
  layout: TreeLayout;
}

const PageFooter: React.FC<{ pageNumber: number; title: string }> = ({
  pageNumber,
  title,
}) => (
  <div className="absolute bottom-6 inset-x-10 flex items-center justify-between text-[11px] text-stone-500 border-t border-stone-200 pt-2">
    <span className="truncate max-w-[65%]">{title}</span>
    <span className="font-bold text-stone-700">صفحه {toPersianDigits(pageNumber)}</span>
  </div>
);

const CoverPage: React.FC<{ settings: BookSettings }> = ({ settings }) => {
  if (settings.coverTheme === 'classic-gold') {
    return (
      <div className="w-full h-full bg-[#042A22] text-[#FDFBF7] p-10 flex flex-col justify-between relative">
        {/* Double ornamental gold border */}
        <div className="absolute inset-6 border-2 border-[#C49A45]/80 pointer-events-none" />
        <div className="absolute inset-8 border border-[#D8B36A]/45 pointer-events-none" />

        <div className="relative z-10 text-center pt-10">
          <div className="inline-block px-5 py-1.5 rounded-full border border-[#D8B36A]/60 text-[#D8B36A] text-xs tracking-wide">
            یادنامه و تبارنامه خانوادگی
          </div>
        </div>

        <div className="relative z-10 text-center px-6">
          {/* Decorative Crest */}
          <div className="w-20 h-20 mx-auto mb-8 rotate-45 border-2 border-[#D8B36A] flex items-center justify-center bg-[#094335]">
            <div className="-rotate-45 text-[#D8B36A] font-black text-2xl">ش</div>
          </div>

          <h1 className="text-4xl font-black leading-snug text-[#F8E7C0]">
            {settings.title || 'شجره‌نامه خانوادگی'}
          </h1>
          <div className="w-28 h-0.5 bg-gradient-to-r from-transparent via-[#D8B36A] to-transparent mx-auto my-6" />
          <p className="text-base text-[#E2D4BC] leading-relaxed max-w-md mx-auto">
            {settings.subtitle}
          </p>
          <div className="mt-8 inline-block px-6 py-2 rounded-xl bg-[#094335] border border-[#C49A45]/50 text-[#D8B36A] text-lg font-bold">
            {settings.familyName}
          </div>
        </div>

        <div className="relative z-10 text-center pb-8 text-sm text-[#D8B36A]/90 space-y-1">
          <div>گردآورنده: {settings.author}</div>
          <div className="text-xs text-[#E2D4BC]/80">
            سال تدوین: {toPersianDigits(settings.publicationYear)}
          </div>
        </div>
      </div>
    );
  }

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
          <div className="w-24 h-24 mx-auto mb-7 rounded-full border-4 border-[#0E6B6B] bg-[#0E6B6B]/10 flex items-center justify-center">
            <div className="w-16 h-16 rounded-full border border-[#B8503A] flex items-center justify-center text-[#0E6B6B] font-black text-2xl">
              {getInitials(settings.familyName || 'خاندان')}
            </div>
          </div>

          <h1 className="text-4xl font-black text-[#0E6B6B] leading-snug">
            {settings.title || 'شجره‌نامه خانوادگی'}
          </h1>
          <p className="mt-5 text-base text-[#5C4938] leading-relaxed max-w-md mx-auto">
            {settings.subtitle}
          </p>
          <div className="mt-8 inline-block px-7 py-2 rounded-full bg-[#B8503A] text-white font-bold text-base shadow-sm">
            {settings.familyName}
          </div>
        </div>

        <div className="relative z-10 text-center pb-8 text-sm text-[#4A3B2D] space-y-1">
          <div className="font-bold">گردآورنده: {settings.author}</div>
          <div className="text-xs text-[#7D6550]">
            تدوین‌شده در سال {toPersianDigits(settings.publicationYear)}
          </div>
        </div>
      </div>
    );
  }

  if (settings.coverTheme === 'lapis-tazhib') {
    return (
      <div className="w-full h-full bg-[#0E224A] text-[#FAF5E8] p-10 flex flex-col justify-between relative">
        <div className="absolute inset-5 border-2 border-[#E2BA68] pointer-events-none" />
        <div className="absolute inset-8 border border-[#E2BA68]/50 pointer-events-none" />
        <div className="absolute top-6 right-6 w-10 h-10 border-t-4 border-r-4 border-[#F3D28B]" />
        <div className="absolute top-6 left-6 w-10 h-10 border-t-4 border-l-4 border-[#F3D28B]" />
        <div className="absolute bottom-6 right-6 w-10 h-10 border-b-4 border-r-4 border-[#F3D28B]" />
        <div className="absolute bottom-6 left-6 w-10 h-10 border-b-4 border-l-4 border-[#F3D28B]" />

        <div className="relative z-10 text-center pt-10">
          <div className="inline-block px-5 py-1.5 rounded-full border border-[#F3D28B]/60 text-[#F3D28B] text-xs font-bold">
            تبارنامه زرین • تذهیب لاجوردی
          </div>
        </div>

        <div className="relative z-10 text-center px-6">
          <div className="w-24 h-24 mx-auto mb-8 rotate-45 border-2 border-[#F3D28B] bg-[#16346D] flex items-center justify-center shadow-lg">
            <div className="-rotate-45 text-[#F3D28B] font-black text-2xl">
              {getInitials(settings.familyName || 'خاندان')}
            </div>
          </div>
          <h1 className="text-4xl font-black text-[#FFF2CF] leading-snug">
            {settings.title || 'شجره‌نامه خانوادگی'}
          </h1>
          <div className="w-32 h-0.5 bg-gradient-to-r from-transparent via-[#F3D28B] to-transparent mx-auto my-6" />
          <p className="text-base text-[#D7E2F5] leading-relaxed max-w-md mx-auto">
            {settings.subtitle}
          </p>
          <div className="mt-8 inline-block px-6 py-2 rounded-xl bg-[#16346D] border border-[#E2BA68]/60 text-[#F3D28B] text-lg font-bold">
            {settings.familyName}
          </div>
        </div>

        <div className="relative z-10 text-center pb-8 text-sm text-[#F3D28B] space-y-1">
          <div>گردآورنده: {settings.author}</div>
          <div className="text-xs text-[#D7E2F5]/80">
            سال تدوین: {toPersianDigits(settings.publicationYear)}
          </div>
        </div>
      </div>
    );
  }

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
          <div className="mt-8 inline-block px-6 py-1.5 border-y-2 border-[#8C6A4A] text-[#3B2A1E] font-extrabold text-lg">
            {settings.familyName}
          </div>
        </div>

        <div className="relative z-10 text-center pb-8 text-sm text-[#5C4433]">
          به کوشش: <strong className="text-[#2E1F14]">{settings.author}</strong>
        </div>
      </div>
    );
  }

  // modern-minimal
  return (
    <div className="w-full h-full bg-white text-stone-900 p-14 flex flex-col justify-between relative">
      <div className="flex items-center justify-between border-b-2 border-stone-900 pb-4">
        <span className="text-xs font-bold tracking-wider text-emerald-800">
          شجره‌نگار • نسخه چاپی
        </span>
        <span className="text-xs font-semibold text-stone-500">
          {toPersianDigits(settings.publicationYear)}
        </span>
      </div>

      <div className="my-auto py-12">
        <p className="text-sm font-bold text-emerald-800 mb-3">{settings.familyName}</p>
        <h1 className="text-5xl font-black leading-tight text-stone-900">
          {settings.title || 'شجره‌نامه خانوادگی'}
        </h1>
        <div className="w-20 h-1.5 bg-emerald-800 my-7" />
        <p className="text-lg text-stone-600 leading-relaxed max-w-md">
          {settings.subtitle}
        </p>
      </div>

      <div className="border-t border-stone-200 pt-5 flex items-center justify-between text-sm text-stone-600">
        <span>گردآورنده: {settings.author}</span>
        <span className="text-xs text-stone-400">تهیه‌شده با شجره‌نگار</span>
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

  return (
    <>
      {pages.map((page, idx) => {
        if (page.kind === 'cover') {
          return (
            <div key={`p-${idx}`} className={`book-page-sheet ${sizeClass} rounded-md`}>
              <CoverPage settings={settings} />
            </div>
          );
        }

        if (page.kind === 'preface') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} rounded-md p-10 sm:p-12 flex flex-col justify-between`}
            >
              <div>
                <div className="border-b-2 border-emerald-900/20 pb-4 mb-8">
                  <p className="text-xs font-bold text-gold-700 mb-1">شناسنامه و پیشگفتار</p>
                  <h2 className="text-2xl font-black text-emerald-950">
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

                <h3 className="text-lg font-extrabold text-emerald-950 mb-3">
                  مقدمه و تقدیم‌نامه
                </h3>
                <p className="text-sm text-stone-700 leading-8 whitespace-pre-line text-justify">
                  {settings.preface || 'تقدیم به تمامی نیاکان و نسل‌های آینده این خاندان.'}
                </p>

                {settings.includeQrCode && (() => {
                  const qrUrl = settings.qrCodeUrl || 'https://hidooch980.github.io/shajareh-negar/';
                  const { size, modules } = generateQrMatrix(qrUrl);
                  const quiet = 2;
                  const viewSize = size + quiet * 2;
                  return (
                    <div className="mt-8 p-4 rounded-2xl border border-ivory-300 bg-ivory-50/80 flex items-center gap-4">
                      <svg
                        viewBox={`0 0 ${viewSize} ${viewSize}`}
                        className="w-20 h-20 shrink-0 rounded-lg border border-stone-200 bg-white p-1"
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
                                fill="#042A22"
                              />
                            ) : null
                          )
                        )}
                      </svg>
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

              <PageFooter pageNumber={page.pageNumber} title={settings.title} />
            </div>
          );
        }

        if (page.kind === 'toc') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} rounded-md p-10 sm:p-12`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-4 mb-8">
                <p className="text-xs font-bold text-gold-700 mb-1">راهنمای کتاب</p>
                <h2 className="text-2xl font-black text-emerald-950">فهرست مطالب</h2>
              </div>

              <div className="space-y-4">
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

              <PageFooter pageNumber={page.pageNumber} title={settings.title} />
            </div>
          );
        }

        if (page.kind === 'tree') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} rounded-md p-8 sm:p-10 flex flex-col`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-3 mb-4">
                <p className="text-xs font-bold text-gold-700">نمای گرافیکی</p>
                <h2 className="text-xl font-black text-emerald-950">
                  نمودار جامع شجره‌نامه {settings.familyName}
                </h2>
              </div>

              <div className="flex-1 mb-10 rounded-xl border border-ivory-300 bg-ivory-50/70 p-3 flex items-center justify-center overflow-hidden">
                {layout.nodes.length === 0 ? (
                  <p className="text-sm text-stone-500">عضوی برای نمایش وجود ندارد.</p>
                ) : (
                  <svg
                    viewBox={`0 0 ${layout.width} ${layout.height}`}
                    className="w-full h-full max-h-full"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    {layout.edges.map((edge) => (
                      <path
                        key={edge.id}
                        d={edge.path}
                        fill="none"
                        stroke="#8A7650"
                        strokeWidth="2.5"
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
                        strokeWidth="3"
                        strokeDasharray="5 4"
                      />
                    ))}
                    {layout.nodes.map((n) => {
                      const p = n.person;
                      const accent = p.gender === 'male' ? '#094335' : '#9B4D5E';
                      return (
                        <g key={p.id}>
                          <rect
                            x={n.x}
                            y={n.y}
                            width={n.width}
                            height={n.height}
                            rx="12"
                            fill="#FFFFFF"
                            stroke={accent}
                            strokeWidth="2"
                          />
                          <rect
                            x={n.x}
                            y={n.y}
                            width={n.width}
                            height="7"
                            rx="3"
                            fill={accent}
                          />
                          <text
                            x={n.x + n.width / 2}
                            y={n.y + 42}
                            textAnchor="middle"
                            fontSize="14"
                            fontWeight="700"
                            fill="#1C1917"
                          >
                            {p.fullName}
                          </text>
                          <text
                            x={n.x + n.width / 2}
                            y={n.y + 68}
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

              <PageFooter pageNumber={page.pageNumber} title={settings.title} />
            </div>
          );
        }

        if (page.kind === 'chapter') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} rounded-md p-9 sm:p-11`}
            >
              <div className="flex items-center justify-between border-b-2 border-emerald-900/20 pb-3 mb-5">
                <div>
                  {page.isChapterStart && (
                    <span className="text-[11px] font-bold text-gold-700 block">
                      فصل‌بندی نسل‌ها
                    </span>
                  )}
                  <h2 className="text-xl font-black text-emerald-950">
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
                            <h3 className="text-base font-extrabold text-stone-900">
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

                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-600">
                            {m.birthPlace && <span>زادگاه: {m.birthPlace}</span>}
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
                                <strong className="text-stone-900">همسر:</strong>{' '}
                                {spouses.map((x) => x.fullName).join('، ')}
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
                            <p className="mt-2.5 text-xs text-stone-700 leading-6 text-justify">
                              {m.biography}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <PageFooter pageNumber={page.pageNumber} title={settings.title} />
            </div>
          );
        }

        if (page.kind === 'timeline') {
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} rounded-md p-10 sm:p-12`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-3 mb-6 flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-bold text-gold-700">گاه‌شمار تاریخی</p>
                  <h2 className="text-xl font-black text-emerald-950">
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

              <PageFooter pageNumber={page.pageNumber} title={settings.title} />
            </div>
          );
        }

        if (page.kind === 'gallery') {
          const personMap = new Map(people.map((p) => [p.id, p]));
          return (
            <div
              key={`p-${idx}`}
              className={`book-page-sheet ${sizeClass} rounded-md p-9 sm:p-11`}
            >
              <div className="border-b-2 border-emerald-900/20 pb-3 mb-5 flex items-baseline justify-between">
                <div>
                  <p className="text-xs font-bold text-gold-700">آلبوم یادگاری</p>
                  <h2 className="text-xl font-black text-emerald-950">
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

              <PageFooter pageNumber={page.pageNumber} title={settings.title} />
            </div>
          );
        }

        // Alphabetical Index Page
        return (
          <div
            key={`p-${idx}`}
            className={`book-page-sheet ${sizeClass} rounded-md p-10 sm:p-12`}
          >
            <div className="border-b-2 border-emerald-900/20 pb-3 mb-6 flex items-baseline justify-between">
              <div>
                <p className="text-xs font-bold text-gold-700">فهرست راهنما</p>
                <h2 className="text-xl font-black text-emerald-950">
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

            <PageFooter pageNumber={page.pageNumber} title={settings.title} />
          </div>
        );
      })}
    </>
  );
};
