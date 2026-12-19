import React, { useMemo, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { Person } from '../types/family';
import { computeFanChartLayout, FanMode } from '../utils/fanChart';
import { persianCompare } from '../utils/persian';

interface FanChartViewProps {
  people: Person[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onEditPerson: (person: Person) => void;
}

const RING_COLORS_MALE = ['#0F5C48', '#147A5E', '#1F9674', '#38B08C'];
const RING_COLORS_FEMALE = ['#9B4D5E', '#B35D70', '#C97587', '#D993A2'];

export const FanChartView: React.FC<FanChartViewProps> = ({
  people,
  selectedId,
  onSelect,
  onEditPerson,
}) => {
  const sorted = useMemo(
    () => [...people].sort((a, b) => persianCompare(a.fullName, b.fullName)),
    [people]
  );

  const defaultRootId = useMemo(
    () => selectedId ?? people.find((p) => p.parentIds.length === 0)?.id ?? people[0]?.id ?? null,
    [selectedId, people]
  );

  const [rootId, setRootId] = useState<string | null>(defaultRootId);
  const [mode, setMode] = useState<FanMode>('descendants');
  const [zoom, setZoom] = useState(1);

  const activeRootId = rootId && people.some((p) => p.id === rootId) ? rootId : defaultRootId;
  const fan = useMemo(
    () => computeFanChartLayout(people, activeRootId, mode, 4),
    [people, activeRootId, mode]
  );

  if (!fan.centerPerson) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-sm text-stone-500">
        عضوی برای نمایش نمودار دایره‌ای وجود ندارد.
      </div>
    );
  }

  const cx = fan.size / 2;
  const cy = fan.size / 2;

  return (
    <div className="flex-1 flex flex-col overflow-hidden relative tree-canvas-bg">
      {/* Controls bar */}
      <div className="px-3 sm:px-5 py-2 bg-white/90 dark:bg-stone-900/90 border-b border-ivory-300/70 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <label className="text-xs font-bold text-stone-600 dark:text-stone-300 shrink-0">
            مرکز نمودار:
          </label>
          <select
            value={activeRootId ?? ''}
            onChange={(e) => setRootId(e.target.value)}
            className="flex-1 sm:max-w-xs px-2.5 py-1.5 rounded-xl border border-ivory-300 dark:border-stone-700 bg-ivory-50 dark:bg-stone-950 text-xs font-semibold"
          >
            {sorted.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 bg-ivory-100 dark:bg-stone-800 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setMode('descendants')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
              mode === 'descendants'
                ? 'bg-emerald-800 text-white'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            نوادگان (۳۶۰°)
          </button>
          <button
            type="button"
            onClick={() => setMode('ancestors')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
              mode === 'ancestors'
                ? 'bg-emerald-800 text-white'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            نیاکان (بادبزنی)
          </button>
        </div>
      </div>

      {/* Scrollable/Zoomable SVG */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-4 pb-24">
        <svg
          viewBox={`0 0 ${fan.size} ${fan.size}`}
          style={{
            width: `min(92vw, ${Math.round(560 * zoom)}px)`,
            height: `min(92vw, ${Math.round(560 * zoom)}px)`,
          }}
          className="transition-all duration-200 select-none"
        >
          {/* Concentric sectors */}
          {fan.sectors.map((s) => {
            const isSelected = s.person.id === selectedId;
            const palette = s.person.gender === 'male' ? RING_COLORS_MALE : RING_COLORS_FEMALE;
            const fill = palette[(s.ring - 1) % palette.length];
            const span = s.endAngle - s.startAngle;
            const displayName =
              span < 26 && s.person.fullName.length > 10
                ? s.person.fullName.split(' ')[0]
                : s.person.fullName;

            return (
              <g
                key={`${s.ring}-${s.person.id}-${s.startAngle.toFixed(1)}`}
                onClick={() => onSelect(s.person.id)}
                onDoubleClick={() => onEditPerson(s.person)}
                className="cursor-pointer group"
              >
                <path
                  d={s.pathD}
                  fill={fill}
                  fillOpacity={isSelected ? 1 : 0.88}
                  stroke={isSelected ? '#F3D28B' : '#FDFBF7'}
                  strokeWidth={isSelected ? 3.5 : 2}
                  className="transition-opacity group-hover:opacity-100"
                />
                {span >= 12 && (
                  <text
                    x={s.labelX}
                    y={s.labelY}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#FFFFFF"
                    fontSize={span < 24 ? 10 : 12}
                    fontWeight="700"
                    className="pointer-events-none"
                  >
                    {displayName}
                  </text>
                )}
              </g>
            );
          })}

          {/* Center root medallion */}
          <g
            onClick={() => onSelect(fan.centerPerson!.id)}
            onDoubleClick={() => onEditPerson(fan.centerPerson!)}
            className="cursor-pointer"
          >
            <circle
              cx={cx}
              cy={cy}
              r={fan.centerRadius}
              fill="#042A22"
              stroke={fan.centerPerson.id === selectedId ? '#F3D28B' : '#C49A45'}
              strokeWidth={fan.centerPerson.id === selectedId ? 4 : 3}
            />
            <text
              x={cx}
              y={cy - 4}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#F8E7C0"
              fontSize="13"
              fontWeight="800"
            >
              {fan.centerPerson.fullName.length > 16
                ? fan.centerPerson.fullName.slice(0, 15) + '…'
                : fan.centerPerson.fullName}
            </text>
            <text
              x={cx}
              y={cy + 16}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#D8B36A"
              fontSize="10"
            >
              {mode === 'descendants' ? 'مرکز نوادگان' : 'مرکز نیاکان'}
            </text>
          </g>
        </svg>
      </div>

      {/* Zoom controls */}
      <div className="absolute left-3 bottom-3 z-20 flex flex-col gap-1.5 bg-white/95 dark:bg-stone-900/95 backdrop-blur border border-ivory-300 dark:border-stone-700 p-1.5 rounded-2xl shadow-md">
        <button
          onClick={() => setZoom((z) => Math.min(2.2, z + 0.2))}
          title="بزرگ‌نمایی"
          className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-ivory-100 dark:hover:bg-stone-800"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}
          title="کوچک‌نمایی"
          className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-ivory-100 dark:hover:bg-stone-800"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={() => setZoom(1)}
          title="بازنشانی"
          className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-ivory-100 dark:hover:bg-stone-800"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
