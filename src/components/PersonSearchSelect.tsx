import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Person } from '../types/family';
import { filterPeopleByQuery, getPersonSublabel } from '../utils/personSearch';
import { getInitials, toPersianDigits } from '../utils/persian';

interface BaseProps {
  candidates: Person[];
  allPeople: Person[];
  placeholder?: string;
  disabled?: boolean;
  emptyLabel?: string;
  minChars?: number;
}
interface SingleProps extends BaseProps { mode: 'single'; value: string; onChange: (id: string) => void; }
interface MultiProps extends BaseProps { mode: 'multiple'; value: string[]; onChange: (ids: string[]) => void; }
export type PersonSearchSelectProps = SingleProps | MultiProps;

const QUICK_LIST_LIMIT = 8;

const Avatar: React.FC<{ person: Person }> = ({ person }) =>
  person.photo ? (
    <img src={person.photo} alt="" className="w-7 h-7 rounded-full object-cover shrink-0" />
  ) : (
    <span className="w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-200 text-[10px] font-bold flex items-center justify-center shrink-0">
      {getInitials(person.fullName)}
    </span>
  );

export const PersonSearchSelect: React.FC<PersonSearchSelectProps> = (props) => {
  const { candidates, allPeople, placeholder, disabled, emptyLabel, minChars = 1 } = props;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedIds = props.mode === 'single' ? (props.value ? [props.value] : []) : props.value;
  const selected = selectedIds
    .map((id) => allPeople.find((p) => p.id === id))
    .filter((p): p is Person => Boolean(p));

  const available = useMemo(
    () => candidates.filter((c) => !selectedIds.includes(c.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [candidates, selectedIds.join(',')]
  );

  const { ready, matches, normalizedQuery } = useMemo(
    () => filterPeopleByQuery(available, allPeople, query, minChars),
    [available, allPeople, query, minChars]
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: PointerEvent | MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [open]);

  const select = (id: string) => {
    if (props.mode === 'single') {
      props.onChange(id);
      setOpen(false);
    } else {
      if (!props.value.includes(id)) {
        props.onChange([...props.value, id]);
      }
    }
    setQuery('');
  };

  const remove = (id: string) => {
    if (props.mode === 'single') props.onChange('');
    else props.onChange(props.value.filter((v) => v !== id));
  };

  const remaining = Math.max(0, minChars - normalizedQuery.length);
  const showQuickList = open && normalizedQuery.length === 0 && available.length > 0;
  const visibleList = ready ? matches : showQuickList ? available.slice(0, QUICK_LIST_LIMIT) : [];
  const showDropdown = ready || showQuickList;

  return (
    <div ref={containerRef} className="space-y-2">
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
              onFocus={() => setOpen(true)}
              onClick={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
              placeholder={placeholder ?? 'نام عضو را بنویسید یا لمس کنید...'}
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
              برای نمایش اعضای موجود، حداقل {toPersianDigits(minChars)} حرف وارد کنید ({toPersianDigits(remaining)} حرف دیگر)
            </p>
          )}
          {showDropdown && (
            <div className="mt-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-950 max-h-60 overflow-y-auto divide-y divide-ivory-200 dark:divide-stone-800 shadow-sm">
              {visibleList.length === 0 ? (
                <p className="px-3 py-3 text-xs text-stone-500">عضوی با این نام پیدا نشد.</p>
              ) : (
                <>
                  {visibleList.map((p) => {
                    const sub = getPersonSublabel(p, allPeople);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => select(p.id)}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 text-right hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:bg-emerald-100 touch-manipulation"
                      >
                        <Avatar person={p} />
                        <span className="flex flex-col min-w-0">
                          <span className="text-sm font-bold text-stone-800 dark:text-stone-100 truncate">{p.fullName}</span>
                          {sub && <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate">{sub}</span>}
                        </span>
                      </button>
                    );
                  })}
                  {showQuickList && available.length > QUICK_LIST_LIMIT && (
                    <p className="px-3 py-2 text-[11px] text-stone-400 text-center">
                      برای جستجو در میان {toPersianDigits(available.length)} عضو، نام را تایپ کنید
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
