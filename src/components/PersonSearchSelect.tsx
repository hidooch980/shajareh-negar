import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Person } from '../types/family';
import { filterPeopleByQuery, getPersonSublabel, MIN_MEMBER_SEARCH_CHARS } from '../utils/personSearch';
import { getInitials, toPersianDigits } from '../utils/persian';

interface BaseProps {
  candidates: Person[];
  allPeople: Person[];
  placeholder?: string;
  disabled?: boolean;
  emptyLabel?: string;
}
interface SingleProps extends BaseProps { mode: 'single'; value: string; onChange: (id: string) => void; }
interface MultiProps extends BaseProps { mode: 'multiple'; value: string[]; onChange: (ids: string[]) => void; }
export type PersonSearchSelectProps = SingleProps | MultiProps;

const Avatar: React.FC<{ person: Person }> = ({ person }) =>
  person.photo ? (
    <img src={person.photo} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
  ) : (
    <span className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-200 text-[10px] font-bold flex items-center justify-center shrink-0">
      {getInitials(person.fullName)}
    </span>
  );

export const PersonSearchSelect: React.FC<PersonSearchSelectProps> = (props) => {
  const { candidates, allPeople, placeholder, disabled, emptyLabel } = props;
  const [query, setQuery] = useState('');
  const selectedIds = props.mode === 'single' ? (props.value ? [props.value] : []) : props.value;
  const selected = selectedIds
    .map((id) => allPeople.find((p) => p.id === id))
    .filter((p): p is Person => Boolean(p));

  const { ready, matches, normalizedQuery } = useMemo(
    () => filterPeopleByQuery(candidates.filter((c) => !selectedIds.includes(c.id)), allPeople, query),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidates, allPeople, query, selectedIds.join(',')]
  );

  const select = (id: string) => {
    if (props.mode === 'single') props.onChange(id);
    else props.onChange([...props.value, id]);
    setQuery('');
  };
  const remove = (id: string) => {
    if (props.mode === 'single') props.onChange('');
    else props.onChange(props.value.filter((v) => v !== id));
  };
  const remaining = MIN_MEMBER_SEARCH_CHARS - normalizedQuery.length;

  return (
    <div className="space-y-2">
      {selected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {selected.map((p) => {
            const sub = getPersonSublabel(p, allPeople);
            return (
              <span key={p.id} className="inline-flex items-center gap-1.5 ps-1 pe-1 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-xs">
                <Avatar person={p} />
                <span className="flex flex-col leading-tight">
                  <span className="font-bold text-stone-800 dark:text-stone-100">{p.fullName}</span>
                  {sub && <span className="text-[10px] text-stone-500 dark:text-stone-400">{sub}</span>}
                </span>
                {!disabled && (
                  <button type="button" onClick={() => remove(p.id)} aria-label={`حذف ${p.fullName}`} className="w-6 h-6 rounded-full flex items-center justify-center text-stone-500 hover:bg-rose-100 hover:text-rose-700">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      ) : (
        emptyLabel && <div className="text-[11px] text-stone-500 dark:text-stone-400">{emptyLabel}</div>
      )}

      {!disabled && (
        <div>
          <div className="relative">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 right-3 text-stone-400 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
              placeholder={placeholder ?? 'حداقل ۳ حرف از نام را بنویسید...'}
              className="w-full pr-9 pl-9 py-2.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
              autoComplete="off"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="پاک کردن جستجو" className="absolute top-1/2 -translate-y-1/2 left-2 w-7 h-7 rounded-full flex items-center justify-center text-stone-400 hover:bg-ivory-200 dark:hover:bg-stone-800">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {normalizedQuery.length > 0 && !ready && (
            <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400">
              برای نمایش اعضای موجود، حداقل ۳ حرف وارد کنید ({toPersianDigits(remaining)} حرف دیگر)
            </p>
          )}
          {ready && (
            <div className="mt-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 max-h-60 overflow-y-auto divide-y divide-ivory-200 dark:divide-stone-800">
              {matches.length === 0 ? (
                <p className="px-3 py-3 text-xs text-stone-500">عضوی با این نام پیدا نشد.</p>
              ) : (
                matches.map((p) => {
                  const sub = getPersonSublabel(p, allPeople);
                  return (
                    <button key={p.id} type="button" onClick={() => select(p.id)} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-right hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:bg-emerald-100">
                      <Avatar person={p} />
                      <span className="flex flex-col min-w-0">
                        <span className="text-sm font-bold text-stone-800 dark:text-stone-100 truncate">{p.fullName}</span>
                        {sub && <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate">{sub}</span>}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
