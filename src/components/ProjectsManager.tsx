import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileLock2,
  KeyRound,
  Lock,
  Cloud,
  Download,
  FileCode2,
  FilePlus2,
  FolderOpen,
  History,
  RefreshCw,
  ShieldCheck,
  Mail,
  Trash2,
  Upload,
  UserPlus,
  Pencil,
  Eraser,
  Check,
  X,
  Sparkles,
} from 'lucide-react';
import { FamilyProject, Person, ProjectCollaborator } from '../types/family';
import { ROLE_META } from '../utils/permissions';
import { CsvImportPanel } from './CsvImportPanel';
import { AppUpdateCard } from './UpdateBanner';
import { PinSettingsCard } from './PinSettingsCard';
import { decryptProjectBackup, encryptProjectBackup } from '../utils/encryptedBackup';
import { createEmptyProject, parseProjectJson, serializeProjectJson } from '../utils/storage';
import { exportProjectToGedcom, parseGedcomToPeople } from '../utils/gedcom';
import { toPersianDigits } from '../utils/persian';
import { saveBlobFile } from '../utils/fileDownload';
import { CloudSyncStatus } from '../utils/cloudSync';

interface ProjectsManagerProps {
  projects: FamilyProject[];
  activeProjectId: string;
  onSelectProject: (id: string) => void;
  onCreateBlank: (name: string, familyName?: string) => void;
  onImportProject: (project: FamilyProject) => void;
  onDeleteProject: (id: string) => void;
  onRenameProject?: (id: string, newName: string) => void;
  onClearProject?: (id: string) => void;
  onCsvImportPeople: (mergedPeople: Person[], addedCount: number) => void;
  userId?: string | null;
  userEmail: string | null;
  onPinConfigChange?: () => void;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  onOpenAuth: () => void;
  onSyncNow: () => Promise<void>;
  pendingInvites?: ProjectCollaborator[];
  onAcceptInvite?: (invite: ProjectCollaborator) => Promise<void>;
  onOpenCollaborators?: (projectId?: string) => void;
  onOpenActivityLog?: (projectId?: string) => void;
  canImportCsv?: boolean;
}

export const ProjectsManager: React.FC<ProjectsManagerProps> = ({
  projects,
  activeProjectId,
  onSelectProject,
  onCreateBlank,
  onImportProject,
  onDeleteProject,
  onRenameProject,
  onClearProject,
  onCsvImportPeople,
  userId = null,
  userEmail,
  onPinConfigChange,
  syncStatus,
  lastSyncedAt,
  onOpenAuth,
  onSyncNow,
  pendingInvites = [],
  onAcceptInvite,
  onOpenCollaborators,
  onOpenActivityLog,
  canImportCsv = true,
}) => {
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newFamilyName, setNewFamilyName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearId, setConfirmClearId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const encFileInputRef = useRef<HTMLInputElement>(null);
  const gedcomFileInputRef = useRef<HTMLInputElement>(null);
  const [encExportPass, setEncExportPass] = useState('');
  const [encExportConfirm, setEncExportConfirm] = useState('');
  const [encImportPass, setEncImportPass] = useState('');
  const [encPendingFile, setEncPendingFile] = useState<{ name: string; content: string } | null>(null);
  const [encWorking, setEncWorking] = useState(false);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const handleExportGedcom = async () => {
    if (!activeProject) return;
    try {
      const gedText = exportProjectToGedcom(activeProject);
      const blob = new Blob([gedText], { type: 'text/plain;charset=utf-8' });
      const safeName =
        activeProject.name
          .trim()
          .replace(/[^\p{L}\p{N}_-]+/gu, '-')
          .replace(/^-+|-+$/g, '') || 'shajareh';
      await saveBlobFile(blob, `${safeName}.ged`, {
        title: `فایل GEDCOM — ${activeProject.name}`,
      });
      setStatusMessage({
        type: 'ok',
        text: `فایل استاندارد GEDCOM با ${toPersianDigits(activeProject.people.length)} عضو آماده شد.`,
      });
    } catch {
      setStatusMessage({ type: 'err', text: 'ساخت فایل GEDCOM ناموفق بود.' });
    }
  };

  const handleImportGedcom = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { people: parsedPeople, warnings } = parseGedcomToPeople(text);
      if (parsedPeople.length === 0) {
        setStatusMessage({
          type: 'err',
          text: warnings[0] || 'هیچ عضوی در فایل GEDCOM پیدا نشد.',
        });
        return;
      }
      const baseName = file.name.replace(/\.(ged|gedcom|txt)$/i, '').trim() || 'شجره‌نامه GEDCOM';
      const importedProject = createEmptyProject(baseName);
      importedProject.people = parsedPeople;
      onImportProject(importedProject);
      setStatusMessage({
        type: 'ok',
        text: `پروژه «${baseName}» با ${toPersianDigits(parsedPeople.length)} عضو از فایل GEDCOM وارد شد.`,
      });
    } catch {
      setStatusMessage({ type: 'err', text: 'خواندن فایل GEDCOM با خطا مواجه شد.' });
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const surname = newFamilyName.trim();
    const trimmed = newName.trim() || (surname ? `شجره‌نامه خاندان ${surname}` : 'شجره‌نامه خاندان من');
    onCreateBlank(trimmed, surname);
    setNewName('');
    setNewFamilyName('');
    setStatusMessage({ type: 'ok', text: `پروژه «${trimmed}» ساخته و باز شد.` });
  };

  const submitRename = (id: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setStatusMessage({ type: 'err', text: 'نام پروژه نمی‌تواند خالی باشد.' });
      return;
    }
    onRenameProject?.(id, trimmed);
    setRenamingId(null);
    setStatusMessage({ type: 'ok', text: `نام پروژه به «${trimmed}» تغییر کرد.` });
  };

  const handleExportJson = async () => {
    if (!activeProject) return;
    const json = serializeProjectJson(activeProject);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const res = await saveBlobFile(blob, `shajareh-negar-${activeProject.id}.json`, {
      title: `پشتیبان ${activeProject.name}`,
    });
    if (res.method === 'cancelled') return;
    setStatusMessage({
      type: 'ok',
      text:
        res.method === 'share'
          ? 'فایل پشتیبان JSON آماده اشتراک‌گذاری و ذخیره شد.'
          : 'فایل پشتیبان JSON با موفقیت دانلود شد.',
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { project, error } = parseProjectJson(text);
      if (error || !project) {
        setStatusMessage({ type: 'err', text: error || 'خطا در خواندن فایل.' });
        return;
      }
      onImportProject(project);
      setStatusMessage({
        type: 'ok',
        text: `پروژه «${project.name}» با ${toPersianDigits(project.people.length)} عضو بازیابی شد.`,
      });
    } catch {
      setStatusMessage({ type: 'err', text: 'خطا در بارگذاری فایل پشتیبان.' });
    } finally {
      e.target.value = '';
    }
  };


  const handleExportEncrypted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    if (encExportPass.length < 6) {
      setStatusMessage({ type: 'err', text: 'رمز فایل پشتیبان رمزنگاری‌شده باید حداقل ۶ کاراکتر باشد.' });
      return;
    }
    if (encExportPass !== encExportConfirm) {
      setStatusMessage({ type: 'err', text: 'رمز عبور و تکرار آن یکسان نیستند.' });
      return;
    }
    setEncWorking(true);
    try {
      const encryptedJson = await encryptProjectBackup(activeProject, encExportPass);
      const blob = new Blob([encryptedJson], { type: 'application/json;charset=utf-8' });
      const res = await saveBlobFile(blob, `shajareh-negar-${activeProject.id}.shajareh.enc`, {
        title: `پشتیبان رمزنگاری‌شده ${activeProject.name}`,
      });
      if (res.method === 'cancelled') return;
      setEncExportPass('');
      setEncExportConfirm('');
      setStatusMessage({
        type: 'ok',
        text:
          res.method === 'share'
            ? 'فایل پشتیبان رمزنگاری‌شده AES-256 (.shajareh.enc) آماده ذخیره و اشتراک‌گذاری شد.'
            : 'فایل پشتیبان رمزنگاری‌شده AES-256 (.shajareh.enc) با موفقیت ساخته و دانلود شد.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'خطا در رمزنگاری فایل پشتیبان.',
      });
    } finally {
      setEncWorking(false);
    }
  };

  const handleSelectEncryptedFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setEncPendingFile({ name: file.name, content });
      setStatusMessage({
        type: 'ok',
        text: `فایل «${file.name}» انتخاب شد. اکنون رمز عبور پشتیبان را وارد کرده و دکمه بازیابی را بزنید.`,
      });
    } catch {
      setStatusMessage({ type: 'err', text: 'خطا در خواندن فایل رمزنگاری‌شده.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleRestoreEncrypted = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!encPendingFile) {
      setStatusMessage({ type: 'err', text: 'ابتدا فایل پشتیبان (.shajareh.enc) را انتخاب کنید.' });
      return;
    }
    if (!encImportPass) {
      setStatusMessage({ type: 'err', text: 'لطفاً رمز عبور فایل پشتیبان را وارد کنید.' });
      return;
    }
    setEncWorking(true);
    try {
      const { project, error } = await decryptProjectBackup(encPendingFile.content, encImportPass);
      if (error || !project) {
        setStatusMessage({ type: 'err', text: error || 'رمز عبور نادرست است یا فایل خراب است.' });
        return;
      }
      onImportProject(project);
      setEncPendingFile(null);
      setEncImportPass('');
      setStatusMessage({
        type: 'ok',
        text: `پروژه رمزنگاری‌شده «${project.name}» با ${toPersianDigits(project.people.length)} عضو با موفقیت رمزگشایی و بازیابی شد.`,
      });
    } finally {
      setEncWorking(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-6 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-10 space-y-6">
      {/* v8.6: Create new family tree — top of page */}
      <form
        onSubmit={handleCreate}
        className="p-5 rounded-3xl bg-gradient-to-br from-emerald-50 to-ivory-50 dark:from-emerald-950/40 dark:to-stone-900 border-2 border-emerald-700/40 shadow-sm space-y-3"
      >
        <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-300 font-extrabold text-base">
          <Sparkles className="w-5 h-5" />
          ساخت شجره‌نامه جدید
        </div>
        <p className="text-xs text-stone-600 dark:text-stone-400">
          یک پروژه کاملاً خالی بسازید؛ بلافاصله باز می‌شود و در فضای ابری ذخیره می‌شود.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="نام شجره‌نامه (مثلاً: شجره‌نامه خاندان ما)"
            className="w-full px-3.5 py-3 text-base rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950"
          />
          <input
            type="text"
            value={newFamilyName}
            onChange={(e) => setNewFamilyName(e.target.value)}
            placeholder="نام خانوادگی خاندان (اختیاری)"
            className="w-full px-3.5 py-3 text-base rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950"
          />
        </div>
        <button
          type="submit"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-extrabold shadow-sm"
        >
          <FilePlus2 className="w-4 h-4" />
          ساخت و باز کردن
        </button>
      </form>

      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-emerald-950 dark:text-ivory-100">
          پروژه‌ها، امنیت و پشتیبان‌گیری
        </h2>
        <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400 mt-1">
          تمام اطلاعات روی دستگاه ذخیره می‌شود و با ورود به حساب ابری Supabase به‌صورت خودکار و امن بین دستگاه‌های شما همگام می‌گردد.
        </p>
      </div>

      {/* Cloud Account & Security Card */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-900 to-emerald-950 text-white border border-gold-500/30 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-gold-300 font-bold text-sm">
            {userEmail ? <Cloud className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
            <span>{userEmail ? 'حساب ابری متصل و امن (Supabase RLS)' : 'ورود با ایمیل و همگام‌سازی ابری'}</span>
          </div>
          {userEmail ? (
            <div className="text-xs text-emerald-100/90 space-y-0.5">
              <p>
                ایمیل: <span dir="ltr" className="font-bold text-white">{userEmail}</span>
              </p>
              <p>
                وضعیت:{' '}
                {syncStatus === 'syncing'
                  ? 'در حال همگام‌سازی...'
                  : syncStatus === 'error'
                    ? 'خطا در همگام‌سازی — دوباره تلاش کنید'
                    : lastSyncedAt
                      ? `همگام‌سازی‌شده در ${toPersianDigits(new Date(lastSyncedAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }))}`
                      : 'همگام‌سازی خودکار فعال'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-emerald-100/85 max-w-xl leading-relaxed">
              با ورود یا ثبت‌نام با ایمیل، شجره‌نامه‌های شما در دیتابیس امن ابری (با دسترسی اختصاصی Row Level Security) ذخیره شده و بین گوشی اندروید و کامپیوتر همگام می‌شوند.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {userEmail && (
            <button
              type="button"
              onClick={() => void onSyncNow()}
              disabled={syncStatus === 'syncing'}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-60 text-white text-xs font-bold transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
              همگام‌سازی
            </button>
          )}
          {onOpenActivityLog && (
            <button
              type="button"
              onClick={() => onOpenActivityLog(activeProject?.id)}
              className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
            >
              <History className="w-4 h-4" />
              تاریخچه تغییرات
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-2.5 rounded-xl bg-gold-500 hover:bg-gold-400 text-emerald-950 text-xs font-extrabold transition-colors shadow-sm"
          >
            {userEmail ? 'مدیریت حساب و امنیت' : 'ورود / ثبت‌نام با ایمیل'}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-2xl text-xs sm:text-sm font-semibold border ${
            statusMessage.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Quick actions: Create Blank / Load Sample / Backup & Restore */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        <div className="p-5 rounded-3xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 space-y-3">
          <div className="flex items-center gap-2 text-gold-700 dark:text-gold-400 font-bold text-sm">
            <FolderOpen className="w-5 h-5" />
            پشتیبان‌گیری و بازیابی (JSON)
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            از پروژه فعال فایل پشتیبان بگیرید یا آن را روی گوشی و کامپیوتر دیگر منتقل کنید.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-800/20"
            >
              <Download className="w-4 h-4" />
              دانلود پشتیبان JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-ivory-100 dark:bg-stone-800 text-stone-800 dark:text-stone-100 text-xs font-bold border border-ivory-300 dark:border-stone-700"
            >
              <Upload className="w-4 h-4" />
              بازیابی از فایل JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Incoming Pending Invitations */}
      {pendingInvites.length > 0 && onAcceptInvite && (
        <div className="p-4 sm:p-5 rounded-3xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-3">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-extrabold text-sm">
            <Mail className="w-5 h-5" />
            دعوت‌نامه‌های دریافتی برای شما ({toPersianDigits(pendingInvites.length)})
          </div>
          <div className="space-y-2">
            {pendingInvites.map((inv) => (
              <div
                key={inv.id}
                className="p-3.5 rounded-2xl bg-white dark:bg-stone-900 border border-amber-200 dark:border-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-stone-900 dark:text-stone-100">
                      {inv.projectName || 'شجره‌نامه خانوادگی'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${ROLE_META[inv.role].badgeClass}`}
                    >
                      نقش: {ROLE_META[inv.role].label}
                    </span>
                  </div>
                  {inv.note && (
                    <p className="text-xs text-stone-500 dark:text-stone-400">{inv.note}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={acceptingId === inv.id}
                  onClick={async () => {
                    setAcceptingId(inv.id);
                    try {
                      await onAcceptInvite(inv);
                      setStatusMessage({
                        type: 'ok',
                        text: `با موفقیت به شجره‌نامه «${inv.projectName || 'خانوادگی'}» پیوستید.`,
                      });
                    } catch {
                      setStatusMessage({
                        type: 'err',
                        text: 'پذیرش دعوت‌نامه با خطا مواجه شد. لطفاً دوباره تلاش کنید.',
                      });
                    } finally {
                      setAcceptingId(null);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-xs font-bold shrink-0"
                >
                  {acceptingId === inv.id ? 'در حال پیوستن...' : 'پذیرش دعوت و پیوستن'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bulk CSV / Excel Import */}
      {activeProject && canImportCsv && (
        <CsvImportPanel
          existingPeople={activeProject.people}
          onImportPeople={(merged, added) => {
            onCsvImportPeople(merged, added);
            setStatusMessage({
              type: 'ok',
              text: `${toPersianDigits(added)} عضو از فایل CSV به پروژه فعال اضافه شد.`,
            });
          }}
        />
      )}

      {/* v8.6: Clear active project members */}
      {activeProject && onClearProject && (activeProject.accessRole ?? 'owner') === 'owner' && (
        <div className="p-4 rounded-3xl bg-white dark:bg-stone-900 border border-rose-200 dark:border-rose-900/60 space-y-2.5">
          <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-bold text-sm">
            <Eraser className="w-5 h-5" />
            پاکسازی اعضای این پروژه
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            همه {toPersianDigits(activeProject.people.length)} عضو و {toPersianDigits((activeProject.gallery ?? []).length)} خاطره تصویری پروژه «{activeProject.name}» پاک می‌شود و پروژه خالی می‌ماند.
          </p>
          {confirmClearId === activeProject.id ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearProject(activeProject.id);
                  setConfirmClearId(null);
                  setStatusMessage({ type: 'ok', text: `همه اعضا و خاطرات پروژه «${activeProject.name}» پاک شد.` });
                }}
                className="flex-1 px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
              >
                تأیید پاکسازی
              </button>
              <button type="button" onClick={() => setConfirmClearId(null)} className="flex-1 px-3 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold">
                انصراف
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={activeProject.people.length === 0 && (activeProject.gallery ?? []).length === 0}
              onClick={() => setConfirmClearId(activeProject.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-extrabold disabled:opacity-50"
            >
              <Eraser className="w-4 h-4" />
              پاکسازی همه اعضا و خاطرات
            </button>
          )}
        </div>
      )}

      {/* Saved projects list */}
      <div className="space-y-3">
        <h3 className="text-sm font-extrabold text-stone-700 dark:text-stone-300">
          پروژه‌های ذخیره‌شده ({toPersianDigits(projects.length)})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {projects.map((proj) => {
            const isActive = proj.id === activeProjectId;
            const role = proj.accessRole ?? 'owner';
            const isOwner = role === 'owner';
            return (
              <div
                key={proj.id}
                className={`p-4 rounded-2xl border transition-all flex flex-wrap items-center justify-between gap-3 ${
                  isActive
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-700 shadow-xs'
                    : 'bg-white dark:bg-stone-900 border-ivory-300 dark:border-stone-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-stone-900 dark:text-stone-100 truncate">
                      {proj.name}
                    </h4>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        فعال
                      </span>
                    )}
                    {!isOwner && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${ROLE_META[role].badgeClass}`}
                      >
                        مشترک • {ROLE_META[role].shortLabel}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    {toPersianDigits(proj.people.length)} عضو • قطع کتاب: {proj.bookSettings.pageSize}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => onSelectProject(proj.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-800 text-white text-xs font-bold"
                    >
                      باز کردن
                    </button>
                  )}
                  {isOwner && onOpenCollaborators && (
                    <button
                      type="button"
                      onClick={() => onOpenCollaborators(proj.id)}
                      title="دعوت راوی‌ها و سطح دسترسی"
                      className="p-2 rounded-xl text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                    >
                      <UserPlus className="w-4 h-4" />
                    </button>
                  )}
                  {isOwner && onRenameProject && renamingId !== proj.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setRenamingId(proj.id);
                        setRenameValue(proj.name);
                        setConfirmDeleteId(null);
                      }}
                      title="تغییر نام"
                      className="p-2 rounded-xl text-stone-600 dark:text-stone-300 hover:bg-ivory-100 dark:hover:bg-stone-800"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                  {isOwner && confirmDeleteId !== proj.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeleteId(proj.id);
                        setRenamingId(null);
                      }}
                      title="حذف پروژه"
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {renamingId === proj.id && (
                  <div className="basis-full w-full flex gap-2 mt-2">
                    <input
                      type="text"
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          submitRename(proj.id);
                        }
                      }}
                      className="flex-1 min-w-0 px-3 py-2 text-base rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950"
                    />
                    <button type="button" onClick={() => submitRename(proj.id)} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-800 text-white text-xs font-bold">
                      <Check className="w-4 h-4" />
                      ذخیره نام
                    </button>
                    <button type="button" onClick={() => setRenamingId(null)} className="p-2 rounded-xl border border-ivory-300 dark:border-stone-700 text-stone-600 dark:text-stone-300">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                {confirmDeleteId === proj.id && (
                  <div className="basis-full w-full mt-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 space-y-2">
                    <p className="text-xs font-bold text-rose-700 dark:text-rose-300">
                      پروژه «{proj.name}» با {toPersianDigits(proj.people.length)} عضو از گوشی و فضای ابری حذف شود؟ این کار برگشت‌پذیر نیست.
                      {projects.length === 1 ? ' (چون آخرین پروژه است، یک شجره‌نامه خالی جدید جایگزین می‌شود.)' : ''}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProject(proj.id);
                          setConfirmDeleteId(null);
                          setStatusMessage({ type: 'ok', text: `پروژه «${proj.name}» حذف شد.` });
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
                      >
                        تأیید حذف
                      </button>
                      <button type="button" onClick={() => setConfirmDeleteId(null)} className="flex-1 px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold">
                        انصراف
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* GEDCOM 5.5.1 Standard Import & Export */}
      <div className="p-5 rounded-3xl bg-white dark:bg-stone-900 border border-gold-500/40 dark:border-gold-500/30 shadow-xs space-y-3.5">
        <div className="flex items-start gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-gold-500/15 text-gold-700 dark:text-gold-400 flex items-center justify-center shrink-0">
            <FileCode2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100">
              استاندارد جهانی شجره‌نامه (GEDCOM 5.5.1)
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
              تبادل کاملاً آفلاین شجره‌نامه با MyHeritage، Ancestry، FamilySearch و Gramps در فرمت استاندارد <span className="font-mono dir-ltr">.ged</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!activeProject}
            onClick={handleExportGedcom}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-extrabold transition-colors"
          >
            <Download className="w-4 h-4" />
            خروجی استاندارد جهانی (GEDCOM)
          </button>
          <button
            type="button"
            onClick={() => gedcomFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 border border-ivory-300 dark:border-stone-700 text-stone-800 dark:text-stone-100 text-xs font-extrabold transition-colors"
          >
            <Upload className="w-4 h-4 text-gold-600" />
            ورود فایل GEDCOM (.ged)
          </button>
          <input
            ref={gedcomFileInputRef}
            type="file"
            accept=".ged,.gedcom,text/plain"
            onChange={handleImportGedcom}
            className="hidden"
          />
        </div>
      </div>

      {/* AES-256-GCM Encrypted Backup & Restore */}
      <div className="p-5 rounded-3xl bg-white dark:bg-stone-900 border border-emerald-300/70 dark:border-emerald-900/70 shadow-xs space-y-4">
        <div className="flex items-start gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <FileLock2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-stone-900 dark:text-stone-100">
              پشتیبان‌گیری رمزنگاری‌شده (AES-256)
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 leading-relaxed">
              خروجی و بازیابی کاملاً آفلاین با رمزنگاری استاندارد PBKDF2-SHA256 (۲۵۰ هزار دور) و AES-256-GCM در فرمت <span className="font-mono dir-ltr">.shajareh.enc</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Export encrypted */}
          <form onSubmit={handleExportEncrypted} className="p-4 rounded-2xl bg-ivory-50 dark:bg-stone-950/60 border border-ivory-300 dark:border-stone-800 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-300">
              <Lock className="w-3.5 h-3.5" />
              خروجی رمزنگاری‌شده از پروژه فعال
            </div>
            <input
              type="password"
              value={encExportPass}
              onChange={(e) => setEncExportPass(e.target.value)}
              placeholder="رمز شخصی فایل پشتیبان (حداقل ۶ کاراکتر)"
              className="w-full px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <input
              type="password"
              value={encExportConfirm}
              onChange={(e) => setEncExportConfirm(e.target.value)}
              placeholder="تکرار رمز فایل پشتیبان"
              className="w-full px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <button
              type="submit"
              disabled={encWorking || !activeProject}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-bold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              {encWorking ? 'در حال رمزنگاری...' : 'دانلود پشتیبان AES-256 (.shajareh.enc)'}
            </button>
          </form>

          {/* Import encrypted */}
          <form onSubmit={handleRestoreEncrypted} className="p-4 rounded-2xl bg-ivory-50 dark:bg-stone-950/60 border border-ivory-300 dark:border-stone-800 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-gold-700 dark:text-gold-400">
              <KeyRound className="w-3.5 h-3.5" />
              بازیابی از فایل رمزنگاری‌شده (.shajareh.enc)
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => encFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-700 text-xs font-bold text-stone-700 dark:text-stone-200 hover:bg-ivory-100 dark:hover:bg-stone-800 shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                انتخاب فایل .enc
              </button>
              <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                {encPendingFile ? encPendingFile.name : 'فایلی انتخاب نشده'}
              </span>
              <input
                ref={encFileInputRef}
                type="file"
                accept=".enc,.json,application/json"
                onChange={handleSelectEncryptedFile}
                className="hidden"
              />
            </div>
            <input
              type="password"
              value={encImportPass}
              onChange={(e) => setEncImportPass(e.target.value)}
              placeholder="رمز عبور فایل پشتیبان"
              className="w-full px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            <button
              type="submit"
              disabled={encWorking || !encPendingFile}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gold-500 hover:bg-gold-600 disabled:opacity-50 text-emerald-950 text-xs font-extrabold transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {encWorking ? 'در حال رمزگشایی...' : 'رمزگشایی و بازیابی پروژه'}
            </button>
          </form>
        </div>
      </div>

      {/* Quick PIN & Idle Auto-Lock Settings */}
      <PinSettingsCard userId={userId} userEmail={userEmail} onPinConfigChange={onPinConfigChange} />

      <AppUpdateCard />
    </div>
  );
};
