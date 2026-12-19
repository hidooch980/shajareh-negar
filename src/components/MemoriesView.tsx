import React, { useMemo, useState } from 'react';
import {
  Baby,
  Calendar,
  Camera,
  Clock,
  GitFork,
  HeartOff,
  ImagePlus,
  Trash2,
  X,
} from 'lucide-react';
import { GalleryItem, Person } from '../types/family';
import { buildTimeline, TimelineEventType } from '../utils/timeline';
import { compressImageFile } from '../utils/imageCompress';
import { persianCompare, toPersianDigits } from '../utils/persian';

interface MemoriesViewProps {
  people: Person[];
  gallery: GalleryItem[];
  onAddGalleryItem: (item: GalleryItem) => void;
  onDeleteGalleryItem: (id: string) => void;
  onJumpToTree: (personId: string) => void;
  canEditGallery?: boolean;
}

export const MemoriesView: React.FC<MemoriesViewProps> = ({
  people,
  gallery,
  onAddGalleryItem,
  onDeleteGalleryItem,
  onJumpToTree,
  canEditGallery = true,
}) => {
  const [subTab, setSubTab] = useState<'timeline' | 'gallery'>('timeline');
  const [eventFilter, setEventFilter] = useState<'all' | TimelineEventType>('all');

  // Upload form state
  const [showUpload, setShowUpload] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [taggedMemberIds, setTaggedMemberIds] = useState<string[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);

  const sortedPeople = useMemo(
    () => [...people].sort((a, b) => persianCompare(a.fullName, b.fullName)),
    [people]
  );
  const personMap = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);

  const timelineEvents = useMemo(
    () => buildTimeline(people, gallery),
    [people, gallery]
  );

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'all') return timelineEvents;
    return timelineEvents.filter((e) => e.type === eventFilter);
  }, [timelineEvents, eventFilter]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');
    try {
      const compressed = await compressImageFile(file, 900, 0.84);
      setImageDataUrl(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'خطا در بارگذاری تصویر');
    }
  };

  const toggleTag = (id: string) => {
    setTaggedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSavePhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !imageDataUrl) {
      setUploadError('لطفاً عنوان و فایل تصویر را وارد کنید.');
      return;
    }
    onAddGalleryItem({
      id: 'gal_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      title: title.trim(),
      date: date.trim() || undefined,
      description: description.trim() || undefined,
      imageDataUrl,
      taggedMemberIds,
    });
    setTitle('');
    setDate('');
    setDescription('');
    setImageDataUrl('');
    setTaggedMemberIds([]);
    setShowUpload(false);
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-5 pb-24 md:pb-10 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-emerald-950 dark:text-ivory-100">
            خط زمانی و گالری خاطرات خاندان
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-1">
            رویدادهای تاریخی به‌صورت خودکار مرتب می‌شوند و در کتاب PDF نیز قابل چاپ هستند.
          </p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-ivory-200/80 dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 max-w-md">
        <button
          type="button"
          onClick={() => setSubTab('timeline')}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            subTab === 'timeline'
              ? 'bg-emerald-800 text-white shadow-sm'
              : 'text-stone-600 dark:text-stone-300'
          }`}
        >
          <Clock className="w-4 h-4" />
          خط زمانی ({toPersianDigits(timelineEvents.length)})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('gallery')}
          className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
            subTab === 'gallery'
              ? 'bg-emerald-800 text-white shadow-sm'
              : 'text-stone-600 dark:text-stone-300'
          }`}
        >
          <Camera className="w-4 h-4" />
          گالری تصاویر ({toPersianDigits(gallery.length)})
        </button>
      </div>

      {/* Timeline Tab */}
      {subTab === 'timeline' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'همه رویدادها'],
                ['birth', 'تولدها'],
                ['photo', 'عکس‌ها و خاطرات'],
                ['death', 'درگذشتگان'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEventFilter(key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  eventFilter === key
                    ? 'bg-emerald-800 text-white border-emerald-800'
                    : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredEvents.length === 0 ? (
            <div className="text-center py-14 rounded-3xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800">
              <Calendar className="w-10 h-10 text-stone-400 mx-auto mb-3" />
              <p className="text-sm font-semibold text-stone-600 dark:text-stone-300">
                هنوز رویداد تاریخ‌داری ثبت نشده است.
              </p>
              <p className="text-xs text-stone-500 mt-1">
                با ثبت سال تولد/وفات اعضا یا افزودن عکس تاریخ‌دار در گالری، خط زمانی به‌طور خودکار ساخته می‌شود.
              </p>
            </div>
          ) : (
            <div className="relative pr-6 sm:pr-8 space-y-4 before:content-[''] before:absolute before:right-2.5 sm:before:right-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gold-500/40">
              {filteredEvents.map((ev) => {
                const iconEl =
                  ev.type === 'birth' ? (
                    <Baby className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  ) : ev.type === 'death' ? (
                    <HeartOff className="w-4 h-4 text-stone-500" />
                  ) : (
                    <Camera className="w-4 h-4 text-gold-600" />
                  );

                return (
                  <div
                    key={ev.id}
                    className="relative p-4 rounded-2xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 shadow-xs"
                  >
                    <span className="absolute -right-[23px] sm:-right-[27px] top-5 w-3.5 h-3.5 rounded-full bg-emerald-800 ring-4 ring-ivory-50 dark:ring-stone-950" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {iconEl}
                        <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-gold-500/15 text-gold-700 dark:text-gold-400">
                          {ev.dateLabel}
                        </span>
                        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                          {ev.title}
                        </h3>
                      </div>

                      {ev.personId && (
                        <button
                          type="button"
                          onClick={() => onJumpToTree(ev.personId!)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-400 hover:underline"
                        >
                          <GitFork className="w-3.5 h-3.5" />
                          مشاهده در نمودار
                        </button>
                      )}
                    </div>
                    {ev.subtitle && (
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 leading-relaxed">
                        {ev.subtitle}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Gallery Tab */}
      {subTab === 'gallery' && (
        <div className="space-y-4">
          {canEditGallery && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowUpload((v) => !v)}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-bold shadow-sm"
              >
                <ImagePlus className="w-4 h-4" />
                {showUpload ? 'بستن فرم افزودن' : 'افزودن عکس خانوادگی'}
              </button>
            </div>
          )}

          {showUpload && (
            <form
              onSubmit={handleSavePhoto}
              className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-stone-900 border border-emerald-700/40 space-y-3 shadow-sm"
            >
              <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                ثبت تصویر یادگاری جدید
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    عنوان عکس *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثلاً: دورهمی نوروز ۱۳۸۰ در خانه پدری"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                    سال یا تاریخ (برای ثبت در خط زمانی)
                  </label>
                  <input
                    type="text"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="مثلاً: ۱۳۸۰/۰۱/۰۲"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                  انتخاب فایل تصویر *
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-800/20">
                    <Camera className="w-4 h-4" />
                    انتخاب از گالری گوشی / کامپیوتر
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  {imageDataUrl && (
                    <img
                      src={imageDataUrl}
                      alt="پیش‌نمایش"
                      className="w-16 h-16 rounded-xl object-cover border border-ivory-300"
                    />
                  )}
                </div>
                {uploadError && <p className="text-xs text-rose-600 mt-1">{uploadError}</p>}
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                  توضیح یا خاطره همراه عکس
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="داستان یا مکان این عکس را بنویسید..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
                />
              </div>

              {sortedPeople.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">
                    اعضای حاضر در این عکس (اختیاری):
                  </label>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-xl bg-ivory-50 dark:bg-stone-950 border border-ivory-200 dark:border-stone-800">
                    {sortedPeople.map((p) => {
                      const active = taggedMemberIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleTag(p.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                            active
                              ? 'bg-emerald-800 text-white border-emerald-800'
                              : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                          }`}
                        >
                          {p.fullName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-500"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold"
                >
                  ذخیره در گالری
                </button>
              </div>
            </form>
          )}

          {gallery.length === 0 ? (
            <div className="text-center py-14 rounded-3xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800">
              <Camera className="w-10 h-10 text-stone-400 mx-auto mb-3" />
              <p className="text-sm font-bold text-stone-700 dark:text-stone-200">
                آلبوم تصاویر خاندان هنوز خالی است
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 max-w-md mx-auto">
                عکس‌های قدیمی، جشن‌ها و یادگاری‌های خانوادگی را اضافه کنید تا هم در خط زمانی نمایش داده شوند و هم به‌عنوان فصل «گالری تصاویر» در کتاب PDF چاپ گردند.
              </p>
              <button
                type="button"
                onClick={() => setShowUpload(true)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-800 text-white text-xs font-bold"
              >
                <ImagePlus className="w-4 h-4" />
                افزودن نخستین عکس
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {gallery.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl overflow-hidden bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 shadow-xs flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxItem(item)}
                    className="aspect-[4/3] w-full overflow-hidden bg-ivory-100 dark:bg-stone-800"
                  >
                    <img
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                  </button>
                  <div className="p-3.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                          {item.title}
                        </h3>
                        {item.date && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-gold-500/15 text-gold-700 dark:text-gold-400 shrink-0">
                            {toPersianDigits(item.date)}
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <p className="text-xs text-stone-600 dark:text-stone-400 mt-1.5 leading-relaxed">
                          {item.description}
                        </p>
                      )}
                      {item.taggedMemberIds.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {item.taggedMemberIds.map((id) => {
                            const m = personMap.get(id);
                            if (!m) return null;
                            return (
                              <span
                                key={id}
                                className="text-[10px] px-2 py-0.5 rounded-md bg-ivory-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300"
                              >
                                {m.fullName}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {canEditGallery && (
                      <div className="mt-3 pt-2 border-t border-ivory-200 dark:border-stone-800 flex justify-end">
                        <button
                          type="button"
                          onClick={() => onDeleteGalleryItem(item.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          حذف
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Lightbox */}
      {lightboxItem && (
        <div
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-2xl w-full bg-white dark:bg-stone-900 rounded-3xl overflow-hidden shadow-2xl"
          >
            <div className="relative">
              <img
                src={lightboxItem.imageDataUrl}
                alt={lightboxItem.title}
                className="w-full max-h-[65dvh] object-contain bg-stone-950"
              />
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                className="absolute top-3 left-3 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4">
              <h3 className="font-bold text-stone-900 dark:text-stone-100">
                {lightboxItem.title}
              </h3>
              {lightboxItem.date && (
                <p className="text-xs text-gold-700 dark:text-gold-400 mt-0.5">
                  {toPersianDigits(lightboxItem.date)}
                </p>
              )}
              {lightboxItem.description && (
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-2 leading-relaxed">
                  {lightboxItem.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
