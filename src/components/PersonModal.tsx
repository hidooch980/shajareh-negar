import { DangerConfirm } from './DangerConfirm';
import { MEMBER_DELETE_PHRASE } from '../utils/deleteGuard';
import React, { useEffect, useMemo, useRef, useState } from 'react';

const EMPTY_IDS: string[] = [];
import { Camera, Heart, Plus, Trash2, Upload, Users, X } from 'lucide-react';
import { Gender, MarriageRecord, MarriageStatus, Person, VoiceMemory } from '../types/family';
import { formatMarriageStatusLabel, formatSpouseOrdinal, getMarriageRecord } from '../utils/marriages';
import { VoiceMemoryPanel } from './VoiceMemoryPanel';
import { PersonSearchSelect } from './PersonSearchSelect';
import { compressImageFile } from '../utils/imageCompress';
import { getInitials, persianCompare } from '../utils/persian';
import { getEligibleChildren, getEligibleParents } from '../utils/treeOps';
import {
  WizardChildDraft,
  WizardSpouseDraft,
  childSurnameFor,
  composeFullName,
  deriveLastName,
  resolveFatherClan,
  resolveFatherLastName,
  shouldAutoFillField,
  shouldAutoFillLastName,
  splitFullName,
} from '../utils/surnameInherit';
import { WIZARD_STEPS, WIZARD_STEP_COUNT, nextStep, validateStep } from '../utils/wizardSteps';
import { toPersianDigits } from '../utils/persian';
import { extractUniqueClans, extractUniqueSubBranches } from '../utils/smartSearch';

export interface PersonFormValues {
  fullName: string;
  lastName: string;
  nickname: string;
  gender: Gender;
  birthDate: string;
  birthPlace: string;
  residence: string;
  clan: string;
  subBranch: string;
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
  marriages: MarriageRecord[];
  childIds: string[];
  newSpouses: WizardSpouseDraft[];
  newChildren: WizardChildDraft[];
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
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [autoFilledLastName, setAutoFilledLastName] = useState<string | null>(null);
  const [residence, setResidence] = useState('');
  const [clan, setClan] = useState('');
  const [subBranch, setSubBranch] = useState('');
  const [autoFilledClan, setAutoFilledClan] = useState<string | null>(null);
  const [autoFilledSubBranch, setAutoFilledSubBranch] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [newSpouses, setNewSpouses] = useState<(WizardSpouseDraft & { key: string })[]>([]);
  const [newChildren, setNewChildren] = useState<(WizardChildDraft & { key: string })[]>([]);
  const fullName = composeFullName(firstName, lastName);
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
  const [marriagesBySpouse, setMarriagesBySpouse] = useState<Record<string, MarriageRecord>>({});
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

  const sessionKey = `${mode}:${editingId ?? 'new'}:${title}:${defaultFatherId}:${defaultMotherId}:${defaultSpouseIds.join(',')}:${defaultChildIds.join(',')}`;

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
    setStep(0);
    setNewSpouses([]);
    setNewChildren([]);

    if (mode === 'edit' && initialPerson) {
      {
        const pm = new Map(people.map((p) => [p.id, p]));
        const fId = initialPerson.parentIds.find((id) => pm.get(id)?.gender === 'male');
        const hint = initialPerson.lastName?.trim() || resolveFatherLastName(fId, people) || deriveLastName(initialPerson);
        const split = splitFullName(initialPerson.fullName, hint);
        setFirstName(split.firstName);
        setLastName(split.lastName);
        setAutoFilledLastName(null);
      }
      setResidence(initialPerson.residence ?? '');
      setClan(initialPerson.clan ?? '');
      setSubBranch(initialPerson.subBranch ?? '');
      setAutoFilledClan(null);
      setAutoFilledSubBranch(null);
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
      const validSids = initialPerson.spouseIds.filter((id) => pMap.has(id));
      setSpouseIds(validSids);
      const initMarriages: Record<string, MarriageRecord> = {};
      for (const sid of validSids) {
        initMarriages[sid] = getMarriageRecord(initialPerson, sid, pMap.get(sid));
      }
      setMarriagesBySpouse(initMarriages);
      setChildIds(people.filter((p) => p.parentIds.includes(initialPerson.id)).map((p) => p.id));
    } else {
      {
        const inherited = resolveFatherLastName(defaultFatherId || undefined, people);
        setFirstName('');
        setLastName(inherited);
        setAutoFilledLastName(inherited || null);
        const inheritedClan = resolveFatherClan(defaultFatherId || undefined, people);
        setClan(inheritedClan.clan);
        setSubBranch(inheritedClan.subBranch);
        setAutoFilledClan(inheritedClan.clan || null);
        setAutoFilledSubBranch(inheritedClan.subBranch || null);
      }
      setResidence('');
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
      const pMapDefault = new Map(people.map((p) => [p.id, p]));
      const initDefaultMarriages: Record<string, MarriageRecord> = {};
      for (const sid of defaultSpouseIds) {
        const sp = pMapDefault.get(sid);
        initDefaultMarriages[sid] = {
          spouseId: sid,
          status: sp && !sp.isAlive ? 'widowed' : 'married',
          endDate: sp && !sp.isAlive ? sp.deathDate : undefined,
        };
      }
      setMarriagesBySpouse(initDefaultMarriages);
      setChildIds([...defaultChildIds]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sessionKey]);

  const uniqueClans = useMemo(() => extractUniqueClans(people), [people]);
  const uniqueSubBranches = useMemo(() => extractUniqueSubBranches(people, clan || undefined), [people, clan]);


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

  const handleFatherChange = (id: string) => {
    setFatherId(id);
    const fl = resolveFatherLastName(id || undefined, people);
    if (fl && shouldAutoFillLastName(lastName, autoFilledLastName)) {
      setLastName(fl);
      setAutoFilledLastName(fl);
    }
    const fc = resolveFatherClan(id || undefined, people);
    if (fc.clan && shouldAutoFillField(clan, autoFilledClan)) {
      setClan(fc.clan);
      setAutoFilledClan(fc.clan);
    }
    if (fc.subBranch && shouldAutoFillField(subBranch, autoFilledSubBranch)) {
      setSubBranch(fc.subBranch);
      setAutoFilledSubBranch(fc.subBranch);
    }
  };

  const goTo = (target: number) => {
    const res = nextStep(step, target, firstName);
    setNameError(res.error ?? '');
    setStep(res.step);
    if (res.error) setTimeout(() => nameInputRef.current?.focus(), 0);
  };

  const childSurname = childSurnameFor(
    { id: editingId ?? '__new__', fullName, lastName, gender, isAlive, parentIds: [], spouseIds },
    people,
    newSpouses
  );

  const peopleById = useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);

  const updateMarriageField = (
    spouseId: string,
    patch: Partial<MarriageRecord>
  ) => {
    setMarriagesBySpouse((prev) => {
      const sp = peopleById.get(spouseId);
      const base: MarriageRecord = prev[spouseId] ?? {
        spouseId,
        status: sp && !sp.isAlive ? 'widowed' : 'married',
        endDate: sp && !sp.isAlive ? sp.deathDate : undefined,
      };
      const next: MarriageRecord = { ...base, ...patch, spouseId };
      if (next.status === 'married') {
        next.endDate = undefined;
      }
      return { ...prev, [spouseId]: next };
    });
  };

  const allSpouseOptions = useMemo(() => {
    const opts: { key: string; label: string; gender: Gender; lastName: string }[] = [];
    spouseIds.forEach((sid, idx) => {
      const sp = peopleById.get(sid);
      if (!sp) return;
      const rec = marriagesBySpouse[sid] ?? getMarriageRecord({ isAlive, marriages: initialPerson?.marriages }, sid, sp);
      const statusSuffix =
        rec.status === 'divorced'
          ? ' (جداشده)'
          : !sp.isAlive || rec.status === 'widowed'
            ? ' (مرحوم)'
            : '';
      opts.push({
        key: sid,
        label: `${formatSpouseOrdinal(idx)}: ${sp.fullName}${statusSuffix}`,
        gender: sp.gender,
        lastName: deriveLastName(sp),
      });
    });
    const baseCount = opts.length;
    newSpouses.forEach((s, idx) => {
      if (!s.firstName.trim()) return;
      const full = composeFullName(s.firstName, s.lastName ?? '');
      const statusSuffix =
        s.marriageStatus === 'divorced'
          ? ' (جداشده)'
          : s.isAlive === false || s.marriageStatus === 'widowed'
            ? ' (مرحوم)'
            : '';
      opts.push({
        key: `draft:${s.key}`,
        label: `${formatSpouseOrdinal(baseCount + idx)}: ${full}${statusSuffix}`,
        gender: s.gender,
        lastName: deriveLastName({ fullName: full, lastName: s.lastName }),
      });
    });
    return opts;
  }, [spouseIds, peopleById, marriagesBySpouse, isAlive, initialPerson, newSpouses]);

  const doSave = () => {
    const err = validateStep(0, firstName);
    if (err) {
      setStep(0);
      setNameError(err);
      setTimeout(() => nameInputRef.current?.focus(), 0);
      return;
    }
    const finalLast = lastName.trim() || resolveFatherLastName(fatherId || undefined, people);
    setNameError('');
    onSubmit({
      fullName: composeFullName(firstName, finalLast),
      lastName: finalLast,
      residence: residence.trim(),
      clan: clan.trim(),
      subBranch: subBranch.trim(),
      newSpouses: isNarratorOnly
        ? []
        : newSpouses
            .filter((s) => s.firstName.trim())
            .map((s) => ({
              key: s.key,
              firstName: s.firstName.trim(),
              lastName: s.lastName?.trim() || undefined,
              gender: s.gender,
              birthYear: s.birthYear?.trim() || undefined,
              isAlive: s.isAlive ?? true,
              deathYear: s.isAlive === false ? s.deathYear?.trim() || undefined : undefined,
              marriageStatus: s.marriageStatus ?? (s.isAlive === false ? 'widowed' : 'married'),
              marriageDate: s.marriageDate?.trim() || undefined,
              endDate:
                (s.marriageStatus ?? (s.isAlive === false ? 'widowed' : 'married')) === 'married'
                  ? undefined
                  : s.endDate?.trim() || (s.isAlive === false ? s.deathYear?.trim() : undefined) || undefined,
            })),
      newChildren: isNarratorOnly
        ? []
        : newChildren
            .filter((c) => c.name.trim())
            .map((c) => ({
              name: c.name.trim(),
              gender: c.gender,
              birthYear: c.birthYear?.trim() || undefined,
              otherParentKey: c.otherParentKey || undefined,
            })),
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
      marriages: spouseIds.map((sid) => {
        const sp = peopleById.get(sid);
        return (
          marriagesBySpouse[sid] ?? {
            spouseId: sid,
            status: sp && !sp.isAlive ? 'widowed' : 'married',
            endDate: sp && !sp.isAlive ? sp.deathDate : undefined,
          }
        );
      }),
      childIds,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < WIZARD_STEP_COUNT - 1) {
      goTo(step + 1);
      return;
    }
    doSave();
  };

  if (!isOpen) return null;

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

        {/* Wizard step indicator (sticky) */}
        <div className="shrink-0 px-4 pt-3 pb-2.5 bg-white dark:bg-stone-950 border-b border-ivory-200 dark:border-stone-800">
          <div className="flex items-center justify-between text-[11px] font-bold text-stone-500 dark:text-stone-400 mb-1.5">
            <span>مرحله {toPersianDigits(step + 1)} از {toPersianDigits(WIZARD_STEP_COUNT)}</span>
            <span className="text-emerald-800 dark:text-emerald-300">{WIZARD_STEPS[step]}</span>
          </div>
          <div className="h-1.5 rounded-full bg-ivory-200 dark:bg-stone-800 overflow-hidden mb-2">
            <div
              className="h-full rounded-full bg-emerald-700 transition-all duration-300"
              style={{ width: `${((step + 1) / WIZARD_STEP_COUNT) * 100}%` }}
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {WIZARD_STEPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => goTo(idx)}
                aria-current={idx === step ? 'step' : undefined}
                className={`shrink-0 px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition-colors ${
                  idx === step
                    ? 'bg-emerald-800 text-white border-emerald-800'
                    : idx < step
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-700/30'
                      : 'bg-white dark:bg-stone-900 text-stone-500 border-ivory-300 dark:border-stone-700'
                }`}
              >
                {toPersianDigits(idx + 1)}. {label}
              </button>
            ))}
          </div>
        </div>

        {/* Form Body */}
        <form id="person-modal-form" onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-5 space-y-4">
          {isNarratorOnly && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-semibold leading-relaxed">
              حالت راوی خاطرات: شما می‌توانید تصویر، زندگی‌نامه و خاطرات این عضو را ویرایش و تکمیل کنید. مشخصات ساختاری و نسبت‌های والدین فقط توسط مدیر یا ویرایشگر قابل تغییر است.
            </div>
          )}

          {step === 0 && (
          <fieldset disabled={!canEditStructure} className="space-y-4 disabled:opacity-65">
            {people.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  پدر (از اعضای موجود)
                </label>
                <PersonSearchSelect
                  mode="single"
                  value={fatherId}
                  onChange={handleFatherChange}
                  candidates={fathers}
                  allPeople={people}
                  disabled={isNarratorOnly}
                  emptyLabel="نامشخص / بدون پدر"
                  placeholder="حداقل ۳ حرف از نام پدر را بنویسید..."
                />
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  نام *
                </label>
                <input
                  ref={nameInputRef}
                  type="text"
                  required
                  value={firstName}
                  onChange={(e) => {
                    setFirstName(e.target.value);
                    if (nameError && e.target.value.trim()) setNameError('');
                  }}
                  placeholder="مثلاً: حاج میرزا کریم"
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
                <label className="flex flex-wrap items-center gap-x-2 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                  نام خانوادگی
                  {autoFilledLastName && lastName.trim() === autoFilledLastName.trim() && (
                    <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      تکمیل خودکار از نام خانوادگی پدر
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="مثلاً: ملازهی"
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

          {/* Clan & Sub-branch (طایفه و تیره) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="flex flex-wrap items-center gap-x-2 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                طایفه
                {autoFilledClan && clan.trim() === autoFilledClan.trim() && (
                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    از پدر
                  </span>
                )}
              </label>
              <input
                type="text"
                list="shajareh-clans-datalist"
                value={clan}
                onChange={(e) => setClan(e.target.value)}
                placeholder="مثلاً: طایفه ملازهی"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
              <datalist id="shajareh-clans-datalist">
                {uniqueClans.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="flex flex-wrap items-center gap-x-2 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                تیره / شاخه
                {autoFilledSubBranch && subBranch.trim() === autoFilledSubBranch.trim() && (
                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    از پدر
                  </span>
                )}
              </label>
              <input
                type="text"
                list="shajareh-subbranches-datalist"
                value={subBranch}
                onChange={(e) => setSubBranch(e.target.value)}
                placeholder="مثلاً: تیره حاجی‌محمد"
                className="w-full px-3.5 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              />
              <datalist id="shajareh-subbranches-datalist">
                {uniqueSubBranches.map((sb) => (
                  <option key={sb} value={sb} />
                ))}
              </datalist>
            </div>
          </div>
          </fieldset>
          )}

          {step === 1 && (
          <fieldset disabled={!canEditStructure} className="space-y-4 disabled:opacity-65">
            {/* Linked spouses with multi-marriage & deceased/divorced status controls */}
            {spouseIds.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-amber-50/50 dark:bg-amber-950/15 border border-amber-300/60 dark:border-amber-900/40 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-300">
                    <Heart className="w-4 h-4 text-rose-500" />
                    همسران ثبت‌شده ({toPersianDigits(spouseIds.length)})
                  </div>
                  <span className="text-[10px] text-stone-500 dark:text-stone-400">
                    وضعیت ازدواج و فوت همسر
                  </span>
                </div>
                {spouseIds.map((sid, idx) => {
                  const sp = peopleById.get(sid);
                  if (!sp) return null;
                  const rec =
                    marriagesBySpouse[sid] ??
                    getMarriageRecord({ isAlive, marriages: initialPerson?.marriages }, sid, sp);
                  const statusLabel = formatMarriageStatusLabel(rec.status, sp.isAlive);
                  return (
                    <div
                      key={sid}
                      className="p-2.5 rounded-xl bg-white dark:bg-stone-950 border border-amber-200/80 dark:border-stone-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-[10px] font-extrabold">
                            {formatSpouseOrdinal(idx)}
                          </span>
                          <span className="text-xs font-bold text-stone-800 dark:text-ivory-100 truncate">
                            {sp.fullName}
                          </span>
                          {!sp.isAlive && (
                            <span className="px-1.5 py-0.5 rounded-md bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 text-[10px] font-bold">
                              مرحوم
                            </span>
                          )}
                          <span className="text-[10px] text-stone-500 dark:text-stone-400">
                            • {statusLabel}
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label="حذف پیوند همسر"
                          disabled={isNarratorOnly}
                          onClick={() => {
                            setSpouseIds((prev) => prev.filter((id) => id !== sid));
                            setMarriagesBySpouse((prev) => {
                              const next = { ...prev };
                              delete next[sid];
                              return next;
                            });
                          }}
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'married', label: 'همسر فعلی', active: 'bg-emerald-700 text-white border-emerald-700' },
                            { id: 'widowed', label: 'فوت همسر', active: 'bg-stone-700 text-white border-stone-700' },
                            { id: 'divorced', label: 'جداشده', active: 'bg-rose-700 text-white border-rose-700' },
                          ] as { id: MarriageStatus; label: string; active: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isNarratorOnly}
                            onClick={() => updateMarriageField(sid, { status: opt.id })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition-colors ${
                              rec.status === opt.id
                                ? opt.active
                                : 'bg-ivory-50 dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={rec.marriageDate ?? ''}
                          disabled={isNarratorOnly}
                          onChange={(e) => updateMarriageField(sid, { marriageDate: e.target.value })}
                          placeholder="سال ازدواج (اختیاری)"
                          className="w-full px-2.5 py-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                        />
                        {rec.status !== 'married' && (
                          <input
                            type="text"
                            value={rec.endDate ?? ''}
                            disabled={isNarratorOnly}
                            onChange={(e) => updateMarriageField(sid, { endDate: e.target.value })}
                            placeholder={rec.status === 'widowed' ? 'سال فوت همسر (اختیاری)' : 'سال جدایی (اختیاری)'}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Inline add new spouse / husband (supports multiple spouses & deceased/divorced status) */}
            <div className="p-3.5 rounded-2xl bg-rose-50/45 dark:bg-rose-950/20 border border-rose-300/60 dark:border-rose-900/50 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-900 dark:text-rose-300">
                  <Heart className="w-4 h-4 text-rose-500" />
                  {gender === 'female' ? 'افزودن شوهر / همسر جدید' : 'افزودن همسر جدید (چندهمسری)'}
                </div>
                <span className="text-[10px] text-stone-500 dark:text-stone-400">
                  اگر هنوز در شجره‌نامه ثبت نشده است
                </span>
              </div>
              {newSpouses.map((s, idx) => {
                const isDeceased = s.isAlive === false;
                const mStatus: MarriageStatus = s.marriageStatus ?? (isDeceased ? 'widowed' : 'married');
                return (
                  <div key={s.key} className="space-y-2.5 p-2.5 rounded-xl bg-white dark:bg-stone-950 border border-rose-200/80 dark:border-stone-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                        {formatSpouseOrdinal(spouseIds.length + idx)} (جدید)
                      </span>
                      <button
                        type="button"
                        aria-label="حذف همسر جدید"
                        onClick={() => setNewSpouses((prev) => prev.filter((x) => x.key !== s.key))}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={s.firstName}
                        aria-label="نام همسر"
                        onChange={(e) => setNewSpouses((prev) => prev.map((x) => (x.key === s.key ? { ...x, firstName: e.target.value } : x)))}
                        placeholder={gender === 'female' ? 'نام شوهر (مثلاً: احمد)' : 'نام همسر (مثلاً: فاطمه)'}
                        className="w-full px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                      />
                      <input
                        type="text"
                        value={s.lastName ?? ''}
                        aria-label="نام خانوادگی همسر"
                        onChange={(e) => setNewSpouses((prev) => prev.map((x) => (x.key === s.key ? { ...x, lastName: e.target.value } : x)))}
                        placeholder="نام خانوادگی (اختیاری)"
                        className="w-full px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="grid grid-cols-2 gap-1">
                        {(['male', 'female'] as const).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setNewSpouses((prev) => prev.map((x) => (x.key === s.key ? { ...x, gender: g } : x)))}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                              s.gender === g
                                ? g === 'male' ? 'bg-emerald-800 text-white border-emerald-800' : 'bg-rose-700 text-white border-rose-700'
                                : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                            }`}
                          >
                            {g === 'male' ? 'مرد' : 'زن'}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-1 flex-1 min-w-[10rem]">
                        <button
                          type="button"
                          onClick={() =>
                            setNewSpouses((prev) =>
                              prev.map((x) =>
                                x.key === s.key
                                  ? {
                                      ...x,
                                      isAlive: true,
                                      deathYear: '',
                                      marriageStatus: x.marriageStatus === 'widowed' ? 'married' : x.marriageStatus ?? 'married',
                                    }
                                  : x
                              )
                            )
                          }
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border ${
                            !isDeceased
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                          }`}
                        >
                          در قید حیات
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNewSpouses((prev) =>
                              prev.map((x) =>
                                x.key === s.key
                                  ? {
                                      ...x,
                                      isAlive: false,
                                      marriageStatus: x.marriageStatus === 'divorced' ? 'divorced' : 'widowed',
                                    }
                                  : x
                              )
                            )
                          }
                          className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border ${
                            isDeceased
                              ? 'bg-stone-700 text-white border-stone-700'
                              : 'bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                          }`}
                        >
                          مرحوم (فوت‌شده)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'married', label: 'همسر فعلی', active: 'bg-emerald-700 text-white border-emerald-700' },
                          { id: 'widowed', label: 'فوت همسر', active: 'bg-stone-700 text-white border-stone-700' },
                          { id: 'divorced', label: 'جداشده', active: 'bg-rose-700 text-white border-rose-700' },
                        ] as { id: MarriageStatus; label: string; active: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setNewSpouses((prev) =>
                              prev.map((x) => (x.key === s.key ? { ...x, marriageStatus: opt.id } : x))
                            )
                          }
                          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border ${
                            mStatus === opt.id
                              ? opt.active
                              : 'bg-ivory-50 dark:bg-stone-900 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={s.birthYear ?? ''}
                        aria-label="سال تولد همسر"
                        onChange={(e) => setNewSpouses((prev) => prev.map((x) => (x.key === s.key ? { ...x, birthYear: e.target.value } : x)))}
                        placeholder="سال تولد (اختیاری)"
                        className="w-full px-2.5 py-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        value={s.marriageDate ?? ''}
                        aria-label="سال ازدواج"
                        onChange={(e) => setNewSpouses((prev) => prev.map((x) => (x.key === s.key ? { ...x, marriageDate: e.target.value } : x)))}
                        placeholder="سال ازدواج (اختیاری)"
                        className="w-full px-2.5 py-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                      />
                      {isDeceased ? (
                        <input
                          type="text"
                          inputMode="numeric"
                          value={s.deathYear ?? ''}
                          aria-label="سال فوت همسر"
                          onChange={(e) => setNewSpouses((prev) => prev.map((x) => (x.key === s.key ? { ...x, deathYear: e.target.value } : x)))}
                          placeholder="سال فوت (اختیاری)"
                          className="w-full px-2.5 py-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                        />
                      ) : mStatus !== 'married' ? (
                        <input
                          type="text"
                          inputMode="numeric"
                          value={s.endDate ?? ''}
                          aria-label="سال جدایی یا فوت"
                          onChange={(e) => setNewSpouses((prev) => prev.map((x) => (x.key === s.key ? { ...x, endDate: e.target.value } : x)))}
                          placeholder={mStatus === 'divorced' ? 'سال جدایی (اختیاری)' : 'سال فوت (اختیاری)'}
                          className="w-full px-2.5 py-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                        />
                      ) : null}
                    </div>
                  </div>
                );
              })}
              <button
                type="button"
                disabled={isNarratorOnly}
                onClick={() =>
                  setNewSpouses((prev) => [
                    ...prev,
                    {
                      key: 's_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                      firstName: '',
                      lastName: '',
                      gender: gender === 'female' ? 'male' : 'female',
                      birthYear: '',
                      isAlive: true,
                      deathYear: '',
                      marriageStatus: 'married',
                      marriageDate: '',
                      endDate: '',
                    },
                  ])
                }
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 border-dashed border-rose-500/45 text-rose-800 dark:text-rose-300 text-sm font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <Plus className="w-4 h-4" />
                {newSpouses.length === 0
                  ? gender === 'female' ? 'افزودن شوهر / همسر جدید' : 'افزودن همسر جدید'
                  : 'افزودن همسر جدید دیگر'}
              </button>
            </div>

            {people.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-800/20 dark:border-emerald-800/40 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
                  <Users className="w-4 h-4" />
                  انتخاب مادر و همسر از اعضای موجود
                </div>
                {eligibleSpouses.length > 0 && (
                  <div>
                    <label className="flex items-center gap-1 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                      <Heart className="w-3.5 h-3.5 text-rose-500" />
                      همسر / شوهر (از اعضای موجود — قابل انتخاب چندگانه)
                    </label>
                    <PersonSearchSelect
                      mode="multiple"
                      value={spouseIds}
                      onChange={setSpouseIds}
                      candidates={eligibleSpouses}
                      allPeople={people}
                      disabled={isNarratorOnly}
                      placeholder="نام همسر را بنویسید یا کادر را لمس کنید..."
                    />
                  </div>
                )}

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
                    placeholder="نام مادر را بنویسید یا کادر را لمس کنید..."
                  />
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
          </fieldset>
          )}

          {step === 2 && (
          <fieldset disabled={!canEditStructure || isNarratorOnly} className="space-y-4 disabled:opacity-65">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-stone-950 border border-ivory-300/80 dark:border-stone-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-emerald-900 dark:text-emerald-300">افزودن چند فرزند جدید</div>
                {childSurname && (
                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                    نام خانوادگی فرزندان: {childSurname}
                  </span>
                )}
              </div>
              {newChildren.map((c, idx) => (
                <div key={c.key} className="flex flex-wrap items-center gap-2 p-2 rounded-xl bg-ivory-50 dark:bg-stone-900 border border-ivory-200 dark:border-stone-800">
                  <span className="text-[11px] font-bold text-stone-400 w-5 text-center">{toPersianDigits(idx + 1)}</span>
                  <input
                    type="text"
                    value={c.name}
                    aria-label="نام فرزند"
                    onChange={(e) => setNewChildren((prev) => prev.map((x) => (x.key === c.key ? { ...x, name: e.target.value } : x)))}
                    placeholder="نام فرزند"
                    className="flex-1 min-w-[8rem] px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                  />
                  <div className="grid grid-cols-2 gap-1">
                    {(['male', 'female'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setNewChildren((prev) => prev.map((x) => (x.key === c.key ? { ...x, gender: g } : x)))}
                        className={`px-2.5 py-2 rounded-lg text-xs font-bold border ${
                          c.gender === g
                            ? g === 'male' ? 'bg-emerald-800 text-white border-emerald-800' : 'bg-rose-700 text-white border-rose-700'
                            : 'bg-white dark:bg-stone-950 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-700'
                        }`}
                      >
                        {g === 'male' ? 'پسر' : 'دختر'}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={c.birthYear ?? ''}
                    aria-label="سال تولد"
                    onChange={(e) => setNewChildren((prev) => prev.map((x) => (x.key === c.key ? { ...x, birthYear: e.target.value } : x)))}
                    placeholder="سال تولد"
                    className="w-20 px-2 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                  />
                  <button
                    type="button"
                    aria-label="حذف ردیف"
                    onClick={() => setNewChildren((prev) => prev.filter((x) => x.key !== c.key))}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  {allSpouseOptions.length >= 2 && (
                    <div className="w-full flex items-center gap-2 pt-1 border-t border-ivory-200/70 dark:border-stone-800/80">
                      <label className="text-[11px] font-bold text-stone-600 dark:text-stone-400 shrink-0">
                        والد دوم (همسر):
                      </label>
                      <select
                        value={c.otherParentKey ?? allSpouseOptions[0].key}
                        aria-label="انتخاب والد دوم فرزند"
                        onChange={(e) =>
                          setNewChildren((prev) =>
                            prev.map((x) => (x.key === c.key ? { ...x, otherParentKey: e.target.value } : x))
                          )
                        }
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-xs font-semibold text-stone-800 dark:text-ivory-100 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
                      >
                        {allSpouseOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                        <option value="__none__">نامشخص (بدون والد دوم)</option>
                      </select>
                    </div>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setNewChildren((prev) => [
                    ...prev,
                    { key: 'c_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: '', gender: 'male', birthYear: '', otherParentKey: allSpouseOptions.length >= 2 ? allSpouseOptions[0].key : undefined },
                  ])
                }
                className="w-full inline-flex items-center justify-center gap-1.5 py-3 rounded-xl border-2 border-dashed border-emerald-700/40 text-emerald-800 dark:text-emerald-300 text-sm font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
              >
                <Plus className="w-4 h-4" />
                {newChildren.length === 0 ? 'افزودن فرزند' : 'افزودن فرزند دیگر'}
              </button>
            </div>
            {(eligibleChildren.length > 0 || childIds.length > 0) && (
                <div>
                  <label className="flex items-center gap-1 text-xs font-bold text-stone-700 dark:text-stone-300 mb-1.5">
                    انتخاب از اعضای موجود (فرزندان)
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

          </fieldset>
          )}

          {step === 3 && (
          <fieldset disabled={!canEditStructure} className="space-y-4 disabled:opacity-65">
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
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 mb-1">
                محل سکونت
              </label>
              <input
                type="text"
                value={residence}
                onChange={(e) => setResidence(e.target.value)}
                placeholder="مثلاً تهران، زاهدان، هیدوچ..."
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
          )}

          {step === 4 && (
          <div className="space-y-4">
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


          {mode === 'edit' && canEditStructure && onDelete && (
            <div className="pt-2 border-t border-ivory-200 dark:border-stone-800">
              {mode === 'edit' && canEditStructure && onDelete ? (
              confirmDelete ? (
                <DangerConfirm
                  phrase={MEMBER_DELETE_PHRASE}
                  confirmLabel="حذف نهایی عضو"
                  message={<>این عضو برای همیشه از شجره‌نامه حذف می‌شود.</>}
                  onConfirm={onDelete}
                  onCancel={() => setConfirmDelete(false)}
                />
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
            )  : null}
            </div>
          )}
          </div>
          )}

          </div>

          {/* Sticky wizard footer */}
          <div className="shrink-0 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-white dark:bg-stone-950 flex items-center justify-between gap-2 border-t border-ivory-200 dark:border-stone-800">
            {step === 0 ? (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-3 rounded-xl border border-ivory-300 dark:border-stone-700 text-sm font-semibold text-stone-600 dark:text-stone-300 hover:bg-ivory-100 dark:hover:bg-stone-800"
              >
                انصراف
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goTo(step - 1)}
                className="px-4 py-3 rounded-xl border border-ivory-300 dark:border-stone-700 text-sm font-semibold text-stone-600 dark:text-stone-300 hover:bg-ivory-100 dark:hover:bg-stone-800"
              >
                قبلی
              </button>
            )}
            <div className="flex items-center gap-2">
              {step > 0 && step < WIZARD_STEP_COUNT - 1 && firstName.trim() && (
                <button
                  type="button"
                  onClick={doSave}
                  className="px-3 py-3 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                >
                  ذخیره همین الان
                </button>
              )}
              {step < WIZARD_STEP_COUNT - 1 ? (
                <button
                  type="submit"
                  className="min-w-[6.5rem] px-6 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-bold shadow-sm transition-colors"
                >
                  بعدی
                </button>
              ) : (
                <button
                  type="submit"
                  className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-sm transition-colors"
                >
                  ثبت و ذخیره عضو
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
