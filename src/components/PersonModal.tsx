import React, { useEffect, useMemo, useRef, useState } from 'react';

const EMPTY_IDS: string[] = [];
import { Camera, Heart, Trash2, Upload, Users, X } from 'lucide-react';
import { Gender, Person, VoiceMemory } from '../types/family';
import { VoiceMemoryPanel } from './VoiceMemoryPanel';
import { PersonSearchSelect } from './PersonSearchSelect';
import { compressImageFile } from '../utils/imageCompress';
import { getInitials, persianCompare } from '../utils/persian';
import { getEligibleChildren, getEligibleParents } from '../utils/treeOps';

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
  voiceMemories: VoiceMemory[];
  fatherId: string;
  motherId: string;
  spouseIds: string[];
  childIds: string[];
}

interface PersonModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  title: string;
  subtitle?: string;
  people: Person[];
  initialPerson?: Person | null;
  defaultGender?: Gender;
  defaultFatherId?: string;
  defaultMotherId?: string;
  defaultSpouseIds?: string[];
  defaultChildIds?: string[];
  onClose: () => void;
  onSubmit: (values: PersonFormValues) => void;
  onDelete?: () => void;
  canEditStructure?: boolean;
  canEditNarrative?: boolean;
  userId?: string | null;
  userEmail?: string | null;
}

export const PersonModal: React.FC<PersonModalProps> = ({
  isOpen,
  mode,
  title,
  subtitle,
  people,
  initialPerson,
  defaultGender = 'male',
  defaultFatherId = '',
  defaultMotherId = '',
  defaultSpouseIds = EMPTY_IDS,
  defaultChildIds = EMPTY_IDS,
  onClose,
  onSubmit,
  onDelete,
  canEditStructure = true,
  canEditNarrative = true,
  userId = null,
  userEmail = null,
}) => {
  const isNarratorOnly = mode === 'edit' && !canEditStructure && canEditNarrative;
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
  const [voiceMemories, setVoiceMemories] = useState<VoiceMemory[]>([]);
  const [fatherId, setFatherId] = useState('');
  const [motherId, setMotherId] = useState('');
  const [spouseIds, setSpouseIds] = useState<string[]>([]);
  const [childIds, setChildIds] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState('');
  const [nameError, setNameError] = useState('');
  const nameInputRef = useRef<HTMLInputElement>(null);
  const prevOpenRef = useRef(false);
  const prevSessionKeyRef = useRef('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const editingId = mode === 'edit' ? initialPerson?.id : undefined;

  const { fathers, mothers } = useMemo(() => {
    const res = getEligibleParents(people, editingId);
    return {
      fathers: [...res.fathers].sort((a, b) => persianCompare(a.fullName, b.fullName)),
      mothers: [...res.mothers].sort((a, b) => persianCompare(a.fullName, b.fullName)),
    };
  }, [people, editingId]);

  const eligibleSpouses = useMemo(
    () =>
      people
        .filter((p) => p.id !== editingId)
        .sort((a, b) => persianCompare(a.fullName, b.fullName)),
    [people, editingId]
  );

  const eligibleChildren = useMemo(
    () =>
      getEligibleChildren(people, editingId, [fatherId, motherId, ...spouseIds].filter(Boolean)).sort((a, b) =>
        persianCompare(a.fullName, b.fullName)
      ),
    [people, editingId, fatherId, motherId, spouseIds]
  );

  const sessionKey = `${mode}:${editingId ?? 'new'}:${title}:${defaultFatherId}:${defaultMotherId}`;

  useEffect(() => {
    if (!isOpen) {
      prevOpenRef.current = false;
      prevSessionKeyRef.current = '';
      return;
    }

    const justOpened = !prevOpenRef.current;
    const sessionChanged = prevSessionKeyRef.current !== sessionKey;
    if (!justOpened && !sessionChanged) {
      // Never wipe user-typed fields when parent re-renders (e.g. background cloud sync)
      return;
    }

    prevOpenRef.current = true;
    prevSessionKeyRef.current = sessionKey;
    setConfirmDelete(false);
    setPhotoError('');
    setNameError('');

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
      setVoiceMemories(initialPerson.voiceMemories ?? []);

      const pMap = new Map(people.map((p) => [p.id, p]));
      const existingFather = initialPerson.parentIds.find((id) => pMap.get(id)?.gender === 'male') ?? '';
      const existingMother = initialPerson.parentIds.find((id) => pMap.get(id)?.gender === 'female') ?? '';
      setFatherId(existingFather);
      setMotherId(existingMother);
      setSpouseIds(initialPerson.spouseIds.filter((id) => pMap.has(id)));
      setChildIds(people.filter((p) => p.parentIds.includes(initialPerson.id)).map((p) => p.id));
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
      setVoiceMemories([]);
      setFatherId(defaultFatherId);
      setMotherId(defaultMotherId);
      setSpouseIds([...defaultSpouseIds]);
      setChildIds([...defaultChildIds]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sessionKey]);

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
    if (!fullName.trim()) {
      setNameError('لطفاً نام و نام خانوادگی عضو را وارد کنید.');
      nameInputRef.current?.focus();
      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setNameError('');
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
      voiceMemories,
      fatherId,
      motherId,
      spouseIds,
      childIds,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[92dvh] bg-ivory-50 dark:bg-stone-900 rounded-t-3xl sm:rounded-3xl shadow-2xl border border-ivory-300 dark:border-stone-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-ivory-300 dark:border-stone-800 flex items-center justify-between bg-white dark:bg-stone-950">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-emerald-950 dark:text-ivory-100">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            aria-label="بستن"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-ivory-100 dark:hover:bg-stone-800 text-stone-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form id="person-modal-form" onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-5 space-y-4">
          {isNarratorOnly && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-semibold leading-relaxed">
              حالت راوی خاطرات: شما می‌توانید تصویر، زندگی‌نامه و خاطرات این عضو را ویرایش و تکمیل کنید. مشخصات ساختاری و نسبت‌های والدین فقط توسط مدیر یا ویرایشگر قابل تغییر است.
            </div>
          )}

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

          <fieldset disabled={!canEditStructure} className="space-y-4 disabled:opacity-65">
          {/* Name & Nickname */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                نام و نام خانوادگی *
              </label>
              <input
                ref={nameInputRef}
                type="text"
                required
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (nameError && e.target.value.trim()) setNameError('');
                }}
                placeholder="مثلاً: حاج میرزا کریم سپهری"
                className={`w-full px-3.5 py-2.5 rounded-xl border bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 ${
                  nameError
                    ? 'border-rose-500 focus:ring-rose-500/35'
                    : 'border-ivory-300 dark:border-stone-700 focus:ring-emerald-700/40'
                }`}
              />
              {nameError && (
                <p role="alert" className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1">
                  {nameError}
                </p>
              )}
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

          {/* Family Links: Existing Father, Mother & Spouse */}
          {people.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-800/20 dark:border-emerald-800/40 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                <Users className="w-4 h-4" />
                پیوندهای خانوادگی (انتخاب از اعضای موجود)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                    پدر (از اعضای موجود)
                  </label>
                  <PersonSearchSelect
                    mode="single"
                    value={fatherId}
                    onChange={setFatherId}
                    candidates={fathers}
                    allPeople={people}
                    disabled={isNarratorOnly}
                    emptyLabel="نامشخص / بدون پدر"
                    placeholder="حداقل ۳ حرف از نام پدر را بنویسید..."
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                    مادر (از اعضای موجود)
                  </label>
                  <PersonSearchSelect
                    mode="single"
                    value={motherId}
                    onChange={setMotherId}
                    candidates={mothers}
                    allPeople={people}
                    disabled={isNarratorOnly}
                    emptyLabel="نامشخص / بدون مادر"
                    placeholder="حداقل ۳ حرف از نام مادر را بنویسید..."
                  />
                </div>
              </div>

              {eligibleSpouses.length > 0 && (
                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-500" />
                    همسر (از اعضای موجود — قابل انتخاب چندگانه)
                  </label>
                  <PersonSearchSelect
                    mode="multiple"
                    value={spouseIds}
                    onChange={setSpouseIds}
                    candidates={eligibleSpouses}
                    allPeople={people}
                    disabled={isNarratorOnly}
                    placeholder="حداقل ۳ حرف از نام همسر را بنویسید..."
                  />
                </div>
              )}

              {(eligibleChildren.length > 0 || childIds.length > 0) && (
                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    فرزندان (از اعضای موجود)
                  </label>
                  <PersonSearchSelect
                    mode="multiple"
                    value={childIds}
                    onChange={setChildIds}
                    candidates={eligibleChildren}
                    allPeople={people}
                    disabled={isNarratorOnly}
                    placeholder="حداقل ۳ حرف از نام فرزند را بنویسید..."
                  />
                </div>
              )}
            </div>
          )}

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

          {/* Death Date & Place */}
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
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
                  className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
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

          </fieldset>

          {/* Biography */}
          <div>
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
              زندگی‌نامه و خاطرات (در کتاب چاپ می‌شود)
            </label>
            <textarea
              rows={3}
              value={biography}
              onChange={(e) => setBiography(e.target.value)}
              placeholder="خلاصه‌ای از سرگذشت، ویژگی‌ها و خاطرات ماندگار این عضو خاندان..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40 leading-relaxed"
            />
          </div>

          {/* Voice Memories Panel (Owner, Editor & Narrator) */}
          {canEditNarrative && (
            <VoiceMemoryPanel
              personId={editingId ?? 'new-member'}
              personName={fullName}
              memories={voiceMemories}
              onChange={setVoiceMemories}
              userId={userId}
              userEmail={userEmail}
            />
          )}

          </div>

          {/* Sticky mobile-safe footer so Submit is always visible & tappable on Android */}
          <div className="shrink-0 px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-white dark:bg-stone-950 flex flex-wrap items-center justify-between gap-3 border-t border-ivory-200 dark:border-stone-800">
            {mode === 'edit' && canEditStructure && onDelete ? (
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
