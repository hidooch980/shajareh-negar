import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { Person } from '../types/family';
import { generateSampleCsv, parseCsvToPeople } from '../utils/csvImport';
import { toPersianDigits } from '../utils/persian';

interface CsvImportPanelProps {
  existingPeople: Person[];
  onImportPeople: (mergedPeople: Person[], addedCount: number) => void;
}

export const CsvImportPanel: React.FC<CsvImportPanelProps> = ({
  existingPeople,
  onImportPeople,
}) => {
  const [rawText, setRawText] = useState('');
  const [doneMessage, setDoneMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseCsvToPeople(rawText, existingPeople);
  }, [rawText, existingPeople]);

  const handleDownloadSample = () => {
    const csv = generateSampleCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shajareh-negar-sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setDoneMessage('');
    e.target.value = '';
  };

  const handleApply = () => {
    if (!preview || preview.addedCount === 0) return;
    onImportPeople(preview.mergedPeople, preview.addedCount);
    setDoneMessage(
      `${toPersianDigits(preview.addedCount)} عضو جدید با موفقیت وارد شجره‌نامه شد.`
    );
    setRawText('');
  };

  return (
    <div className="p-5 rounded-3xl bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-800 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-400 font-bold text-sm">
          <FileSpreadsheet className="w-5 h-5" />
          ورود گروهی اعضا (اکسل / CSV)
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadSample}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gold-500/15 text-gold-700 dark:text-gold-400 border border-gold-500/30 text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            دانلود فایل نمونه CSV
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-300 text-xs font-bold"
          >
            <Upload className="w-3.5 h-3.5" />
            انتخاب فایل CSV
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={handleFile}
            className="hidden"
          />
        </div>
      </div>

      <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
        فایل نمونه را در اکسل باز و تکمیل کنید (یا ردیف‌ها را مستقیم زیر بچسبانید). ستون‌های نام پدر، مادر و همسر به‌صورت خودکار به هم متصل می‌شوند.
      </p>

      <textarea
        rows={4}
        value={rawText}
        onChange={(e) => {
          setRawText(e.target.value);
          setDoneMessage('');
        }}
        placeholder="نام و نام خانوادگی,جنسیت,تاریخ تولد,محل تولد,وضعیت حیات,تاریخ وفات,شغل,نام پدر,نام مادر,نام همسر,زندگی‌نامه"
        className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950"
      />

      {preview && (
        <div className="p-3 rounded-2xl bg-ivory-50 dark:bg-stone-950 border border-ivory-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="space-y-1">
            <div className="font-bold text-stone-800 dark:text-stone-100">
              آماده افزودن: {toPersianDigits(preview.addedCount)} عضو جدید
              {preview.skippedCount > 0 && (
                <span className="text-stone-500 font-normal mr-2">
                  ({toPersianDigits(preview.skippedCount)} مورد تکراری رد شد)
                </span>
              )}
            </div>
            {preview.warnings.length > 0 && (
              <div className="text-amber-700 dark:text-amber-400 text-[11px]">
                {preview.warnings[0]}
              </div>
            )}
          </div>
          <button
            type="button"
            disabled={preview.addedCount === 0}
            onClick={handleApply}
            className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 disabled:opacity-40 text-white text-xs font-bold"
          >
            افزودن به شجره‌نامه
          </button>
        </div>
      )}

      {doneMessage && (
        <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4" />
          {doneMessage}
        </div>
      )}
    </div>
  );
};
