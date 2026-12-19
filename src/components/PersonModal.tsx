import React, { useEffect, useState } from 'react';
import { Camera, Trash2, Upload, X } from 'lucide-react';
import { Gender, Person } from '../types/family';
import { compressImageFile } from '../utils/imageCompress';
import { getInitials } from '../utils/persian';

export interface PersonFormValues {
  fullName: string;
  nickname: string;
  gender: Gender;
  birthDate: string;
  birthPlace: string;
  isAlive: boolean;
  deathDate: string;
  deathPlace: string;
  occupation: string;
  photo?: string;
  biography: string;
}

interface PersonModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  title: string;
  subtitle?: string;
  initialPerson?: Person | null;
  defaultGender?: Gender;
  onClose: () => void;
  onSubmit: (values: PersonFormValues) => void;
  onDelete?: () => void;
}

export const PersonModal: React.FC<PersonModalProps> = ({
  isOpen,
  mode,
  title,
  subtitle,
  initialPerson,
  defaultGender = 'male',
  onClose,
  onSubmit,
  onDelete,
}) => {
  const [fullName, setFullName] = useState('');
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState<Gender>(defaultGender);
  const [birthDate, setBirthDate] = useState('');
  const [birthPlace, setBirthPlace] = useState('');
  const [isAlive, setIsAlive] = useState(true);
  const [deathDate, setDeathDate] = useState('');
  const [deathPlace, setDeathPlace] = useState('');
  const [occupation, setOccupation] = useState('');
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [biography, setBiography] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    setPhotoError('');
    if (mode === 'edit' && initialPerson) {
      setFullName(initialPerson.fullName);
      setNickname(initialPerson.nickname ?? '');
      setGender(initialPerson.gender);
      setBirthDate(initialPerson.birthDate ?? '');
      setBirthPlace(initialPerson.birthPlace ?? '');
      setIsAlive(initialPerson.isAlive);
      setDeathDate(initialPerson.deathDate ?? '');
      setDeathPlace(initialPerson.deathPlace ?? '');
      setOccupation(initialPerson.occupation ?? '');
      setPhoto(initialPerson.photo);
      setBiography(initialPerson.biography ?? '');
    } else {
      setFullName('');
      setNickname('');
      setGender(defaultGender);
      setBirthDate('');
      setBirthPlace('');
      setIsAlive(true);
      setDeathDate('');
      setDeathPlace('');
      setOccupation('');
      setPhoto(undefined);
      setBiography('');
    }
  }, [isOpen, mode, initialPerson, defaultGender]);

  if (!isOpen) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const compressed = await compressImageFile(file, 250, 0.82);
      setPhoto(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'خطا در بارگذاری تصویر');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    onSubmit({
      fullName: fullName.trim(),
      nickname: nickname.trim(),
      gender,
      birthDate: birthDate.trim(),
      birthPlace: birthPlace.trim(),
      isAlive,
      deathDate: isAlive ? '' : deathDate.trim(),
      deathPlace: isAlive ? '' : deathPlace.trim(),
      occupation: occupation.trim(),
      photo,
      biography: biography.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[92vh] bg-ivory-50 dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-ivory-300 dark:border-stone-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-ivory-300 dark:border-stone-800 flex items-center justify-between bg-white dark:bg-stone-950">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-emerald-950 dark:text-ivory-100">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-ivory-100 dark:hover:bg-stone-800 text-stone-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Photo Upload Row */}
          <div className="flex items-center gap-4 p-3 rounded-2xl bg-white dark:bg-stone-950 border border-ivory-300/80 dark:border-stone-800">
            {photo ? (
              <img
                src={photo}
                alt={fullName || 'تصویر'}
                className="w-16 h-16 rounded-2xl object-cover border border-ivory-300 dark:border-stone-700 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-ivory-100 dark:bg-stone-800 text-emerald-800 dark:text-emerald-400 flex items-center justify-center font-extrabold text-lg shrink-0 border border-ivory-300 dark:border-stone-700">
                {fullName ? getInitials(fullName) : <Camera className="w-6 h-6 opacity-60" />}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-stone-700 dark:text-stone-200 mb-1.5">
                تصویر پرتره (اختیاری)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-800/20 text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  انتخاب تصویر
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {photo && (
                  <button
                    type="button"
                    onClick={() => setPhoto(undefined)}
                    className="px-2.5 py-1.5 rounded-xl text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                  >
                    حذف تصویر
                  </button>
                )}
              </div>
              {photoError && <p className="text-[11px] text-rose-600 mt-1">{photoError}</p>}
            </div>
          </div>

          {/* Name & Nickname */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                نام و نام خانوادگی *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً: حاج میرزا کریم سپهری"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                لقب یا عنوان (اختیاری)
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="مثلاً: بزرگ خاندان، عمو جلال"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
            </div>
          </div>

          {/* Gender & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                جنسیت
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGender('male')}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    gender === 'male'
                      ? 'bg-emerald-800 text-white border-emerald-800'
                      : 'bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                  }`}
                >
                  مرد
                </button>
                <button
                  type="button"
                  onClick={() => setGender('female')}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    gender === 'female'
                      ? 'bg-rose-700 text-white border-rose-700'
                      : 'bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                  }`}
                >
                  زن
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                وضعیت حیات
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIsAlive(true)}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    isAlive
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                  }`}
                >
                  در قید حیات
                </button>
                <button
                  type="button"
                  onClick={() => setIsAlive(false)}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    !isAlive
                      ? 'bg-stone-700 text-white border-stone-700'
                      : 'bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                  }`}
                >
                  درگذشته
                </button>
              </div>
            </div>
          </div>

          {/* Birth Date & Place */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                تاریخ تولد (شمسی)
              </label>
              <input
                type="text"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                placeholder="مثلاً: ۱۳۴۵/۰۴/۱۲"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                محل تولد
              </label>
              <input
                type="text"
                value={birthPlace}
                onChange={(e) => setBirthPlace(e.target.value)}
                placeholder="مثلاً: یزد"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
            </div>
          </div>

          {/* Death Date & Place (if deceased) */}
          {!isAlive && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-stone-100/80 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700">
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  تاریخ وفات (شمسی)
                </label>
                <input
                  type="text"
                  value={deathDate}
                  onChange={(e) => setDeathDate(e.target.value)}
                  placeholder="مثلاً: ۱۳۹۹/۰۳/۲۴"
                  className="w-full px-3.5 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  محل وفات / آرامگاه
                </label>
                <input
                  type="text"
                  value={deathPlace}
                  onChange={(e) => setDeathPlace(e.target.value)}
                  placeholder="مثلاً: شیراز"
                  className="w-full px-3.5 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                />
              </div>
            </div>
          )}

          {/* Occupation */}
          <div>
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
              شغل یا پیشه
            </label>
            <input
              type="text"
              value={occupation}
              onChange={(e) => setOccupation(e.target.value)}
              placeholder="مثلاً: مهندس معمار، معلم، هنرمند"
              className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
            />
          </div>

          {/* Biography */}
          <div>
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
              زندگی‌نامه و خاطرات (در کتاب چاپ می‌شود)
            </label>
            <textarea
              rows={4}
              value={biography}
              onChange={(e) => setBiography(e.target.value)}
              placeholder="خلاصه‌ای از سرگذشت، ویژگی‌ها و خاطرات ماندگار این عضو خاندان..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40 leading-relaxed"
            />
          </div>

          {/* Footer actions */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-ivory-200 dark:border-stone-800">
            {mode === 'edit' && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-rose-600 font-semibold">حذف قطعی شود؟</span>
                  <button
                    type="button"
                    onClick={onDelete}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                  >
                    بله، حذف کن
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-2.5 py-1.5 rounded-xl text-xs text-stone-500"
                  >
                    انصراف
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                  حذف عضو
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 text-sm font-semibold text-stone-600 dark:text-stone-300 hover:bg-ivory-100 dark:hover:bg-stone-800"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold shadow-sm transition-colors"
              >
                {mode === 'edit' ? 'ذخیره تغییرات' : 'ثبت در شجره‌نامه'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
