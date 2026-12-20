import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { isDeleteConfirmationValid } from '../utils/deleteGuard';

interface DangerConfirmProps {
  message: React.ReactNode;
  phrase: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Red danger box: the final button stays disabled until the exact phrase is typed. */
export const DangerConfirm: React.FC<DangerConfirmProps> = ({ message, phrase, confirmLabel, onConfirm, onCancel }) => {
  const [typed, setTyped] = useState('');
  const valid = isDeleteConfirmationValid(typed, phrase);
  return (
    <div className="basis-full w-full mt-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border-2 border-rose-400 dark:border-rose-700 space-y-2">
      <div className="flex items-start gap-2 text-xs font-bold text-rose-700 dark:text-rose-300 leading-relaxed">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <div>{message}</div>
      </div>
      <label className="block text-[11px] text-rose-700 dark:text-rose-300">
        برای تأیید، عبارت «<b>{phrase}</b>» را دقیقاً تایپ کنید:
      </label>
      <input
        type="text"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        autoComplete="off"
        placeholder={phrase}
        className="w-full px-3 py-2 text-base rounded-xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-stone-950"
      />
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!valid}
          onClick={() => valid && onConfirm()}
          className="flex-1 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold"
        >
          {confirmLabel}
        </button>
        <button type="button" onClick={onCancel} className="flex-1 px-3 py-2 rounded-xl border border-ivory-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs font-bold">
          انصراف
        </button>
      </div>
    </div>
  );
};
