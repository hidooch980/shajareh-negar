import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Baby,
  Edit3,
  GitBranch,
  Heart,
  ImageDown,
  Loader2,
  Maximize2,
  Network,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Person } from '../types/family';
import { getProjectPermissions, ProjectPermissions } from '../utils/permissions';
import { computeTreeLayout } from '../utils/layoutEngine';
import { formatParentNames, getFamilyStats, getLineage } from '../utils/treeOps';
import { FanChartView } from './FanChartView';
import { formatLifespan, getInitials, toPersianDigits } from '../utils/persian';
import { exportMemberCardPng } from '../utils/memberCardExport';

interface TreeCanvasProps {
  people: Person[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onEditPerson: (person: Person) => void;
  onAddRootPerson: () => void;
  onAddRelative: (targetId: string, relation: 'child' | 'spouse' | 'parent') => void;
  onDeletePerson: (person: Person) => void;
  focusRequest?: { personId: string; nonce: number } | null;
  highlightedPathIds?: string[] | null;
  onClearHighlightedPath?: () => void;
  onOpenKinship: (initialPersonId?: string | null) => void;
  onOpenBatchAdd?: (initialParentId?: string | null) => void;
  projectTitle?: string;
  permissions?: ProjectPermissions;
}

export const TreeCanvas: React.FC<TreeCanvasProps> = ({
  people,
  selectedId,
  onSelect,
  onEditPerson,
  onAddRootPerson,
  onAddRelative,
  onDeletePerson,
  focusRequest,
  highlightedPathIds,
  onClearHighlightedPath,
  onOpenKinship,
  onOpenBatchAdd,
  projectTitle = 'شجره‌نامه خانوادگی',
  permissions,
}) => {
  const perms = permissions ?? getProjectPermissions('owner');
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.9);
  const [offset, setOffset] = useState({ x: 40, y: 30 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const pinchRef = useRef<{ dist: number; scale: number } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [highlightLineage, setHighlightLineage] = useState(false);
  const [viewMode, setViewMode] = useState<'tree' | 'fan'>('tree');
  const [exportingCardId, setExportingCardId] = useState<string | null>(null);

  const layout = useMemo(() => computeTreeLayout(people), [people]);
  const stats = useMemo(() => getFamilyStats(people), [people]);

  const selectedPerson = useMemo(
    () => people.find((p) => p.id === selectedId) ?? null,
    [people, selectedId]
  );

  const lineageSet = useMemo(() => {
    if (highlightedPathIds && highlightedPathIds.length > 0) {
      return new Set(highlightedPathIds);
    }
    if (!highlightLineage || !selectedId) return null;
    return getLineage(people, selectedId);
  }, [highlightedPathIds, highlightLineage, selectedId, people]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    return people
      .filter(
        (p) =>
          p.fullName.includes(q) ||
          (p.nickname && p.nickname.includes(q)) ||
          (p.occupation && p.occupation.includes(q))
      )
      .slice(0, 6);
  }, [people, searchQuery]);

  const fitToScreen = useCallback(() => {
    const el = containerRef.current;
    if (!el || layout.nodes.length === 0) return;
    const rect = el.getBoundingClientRect();
    const pad = 40;
    const sx = (rect.width - pad) / layout.width;
    const sy = (rect.height - pad) / layout.height;
    const nextScale = Math.max(0.32, Math.min(1.05, Math.min(sx, sy)));
    const ox = (rect.width - layout.width * nextScale) / 2;
    const oy = Math.max(20, (rect.height - layout.height * nextScale) / 2);
    setScale(nextScale);
    setOffset({ x: ox, y: oy });
  }, [layout.width, layout.height, layout.nodes.length]);

  const centerOnPerson = useCallback(
    (personId: string) => {
      const el = containerRef.current;
      const node = layout.nodeMap[personId];
      if (!el || !node) return;
      const rect = el.getBoundingClientRect();
      const targetScale = Math.max(scale, 0.9);
      const cx = node.x + node.width / 2;
      const cy = node.y + node.height / 2;
      setScale(targetScale);
      setOffset({
        x: rect.width / 2 - cx * targetScale,
        y: rect.height / 2 - cy * targetScale,
      });
    },
    [layout.nodeMap, scale]
  );

  // Fit on initial load or when project switches to a different count
  const hasFittedRef = useRef(false);
  useEffect(() => {
    if (!hasFittedRef.current && layout.nodes.length > 0) {
      hasFittedRef.current = true;
      requestAnimationFrame(fitToScreen);
    }
  }, [layout.nodes.length, fitToScreen]);

  // Handle external focus request (e.g. from Directory)
  useEffect(() => {
    if (focusRequest?.personId) {
      onSelect(focusRequest.personId);
      requestAnimationFrame(() => centerOnPerson(focusRequest.personId));
    }
  }, [focusRequest, centerOnPerson, onSelect]);

  // Mouse drag handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('[data-person-card="true"]')) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setOffset({
      x: dragStartRef.current.ox + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.oy + (e.clientY - dragStartRef.current.y),
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  // Attach non-passive wheel listener so preventDefault() works without passive-listener errors
  useEffect(() => {
    const el = containerRef.current;
    if (!el || viewMode !== 'tree') return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.09 : 0.92;
      setScale((prev) => Math.max(0.25, Math.min(2.2, prev * factor)));
    };
    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [viewMode]);

  // Touch drag & pinch zoom
  const handleTouchStart = (e: React.TouchEvent) => {
    if ((e.target as HTMLElement).closest('[data-person-card="true"]')) return;
    if (e.touches.length === 1) {
      const t = e.touches[0];
      setIsDragging(true);
      dragStartRef.current = { x: t.clientX, y: t.clientY, ox: offset.x, oy: offset.y };
    } else if (e.touches.length === 2) {
      setIsDragging(false);
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { dist: Math.hypot(dx, dy), scale };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isDragging) {
      const t = e.touches[0];
      setOffset({
        x: dragStartRef.current.ox + (t.clientX - dragStartRef.current.x),
        y: dragStartRef.current.oy + (t.clientY - dragStartRef.current.y),
      });
    } else if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const next = (pinchRef.current.scale * dist) / Math.max(1, pinchRef.current.dist);
      setScale(Math.max(0.25, Math.min(2.2, next)));
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    pinchRef.current = null;
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-7.5rem)] md:h-[calc(100dvh-4rem)] relative">
      {/* Top toolbar: stats + search + add root */}
      <div className="px-3 sm:px-6 py-2.5 border-b border-ivory-300/70 dark:border-stone-800 bg-ivory-100/70 dark:bg-stone-900/70 flex flex-wrap items-center justify-between gap-2.5">
        {/* Stats chips */}
        <div className="flex items-center gap-2 overflow-x-auto text-xs">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-ivory-300 dark:border-stone-700 shrink-0">
            <Users className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span className="font-bold text-stone-800 dark:text-stone-100">
              {toPersianDigits(stats.totalMembers)}
            </span>
            <span className="text-stone-500 dark:text-stone-400">عضو</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-ivory-300 dark:border-stone-700 shrink-0">
            <span className="font-bold text-gold-700 dark:text-gold-400">
              {toPersianDigits(stats.generationsCount)}
            </span>
            <span className="text-stone-500 dark:text-stone-400">نسل</span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-ivory-300 dark:border-stone-700 shrink-0">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="font-bold text-stone-800 dark:text-stone-100">
              {toPersianDigits(stats.livingCount)}
            </span>
            <span className="text-stone-500 dark:text-stone-400">در قید حیات</span>
          </div>
          <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-ivory-300 dark:border-stone-700 shrink-0">
            <Heart className="w-3.5 h-3.5 text-rose-500" />
            <span className="font-bold text-stone-800 dark:text-stone-100">
              {toPersianDigits(stats.couplesCount)}
            </span>
            <span className="text-stone-500 dark:text-stone-400">خانواده</span>
          </div>
        </div>

        {/* Search & Add button */}
        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو و پرش روی نمودار..."
              className="w-full pr-9 pl-7 py-1.5 text-xs sm:text-sm rounded-xl border border-ivory-300 dark:border-stone-700 bg-white dark:bg-stone-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/40"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {searchMatches.length > 0 && (
              <div className="absolute top-full mt-1 inset-x-0 z-30 bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-700 rounded-xl shadow-lg overflow-hidden">
                {searchMatches.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      onSelect(m.id);
                      centerOnPerson(m.id);
                      setSearchQuery('');
                    }}
                    className="w-full text-right px-3 py-2 text-xs hover:bg-ivory-100 dark:hover:bg-stone-800 flex items-center justify-between gap-2 border-b last:border-b-0 border-ivory-200 dark:border-stone-800"
                  >
                    <span className="font-semibold text-stone-800 dark:text-stone-100 truncate">
                      {m.fullName}
                    </span>
                    <span className="text-[11px] text-stone-500 shrink-0">
                      {formatLifespan(m.birthDate, m.deathDate, m.isAlive)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center bg-white dark:bg-stone-800 border border-ivory-300 dark:border-stone-700 rounded-xl p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                viewMode === 'tree'
                  ? 'bg-emerald-800 text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              درختی
            </button>
            <button
              type="button"
              onClick={() => setViewMode('fan')}
              className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                viewMode === 'fan'
                  ? 'bg-emerald-800 text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              دایره‌ای
            </button>
          </div>

          <button
            onClick={() => onOpenKinship(selectedId)}
            title="محاسبه‌گر نسبت فامیلی"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-emerald-900 dark:text-emerald-300 border border-ivory-300 dark:border-stone-700 text-xs font-bold shrink-0"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">نسبت فامیلی</span>
          </button>

          {perms.canAddRootPerson && onOpenBatchAdd && (
            <button
              type="button"
              onClick={() => onOpenBatchAdd(selectedId)}
              title="افزودن گروهی فرزندان"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gold-500/15 hover:bg-gold-500/25 text-gold-800 dark:text-gold-300 border border-gold-500/35 text-xs font-bold shrink-0 transition-colors"
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden md:inline">افزودن گروهی فرزندان</span>
              <span className="md:hidden">گروهی</span>
            </button>
          )}

          {perms.canAddRootPerson && (
          <button
            onClick={onAddRootPerson}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">افزودن عضو</span>
            <span className="sm:hidden">عضو جدید</span>
          </button>
          )}
        </div>
      </div>

      {/* Circular Fan Chart View */}
      {viewMode === 'fan' ? (
        <FanChartView
          people={people}
          selectedId={selectedId}
          onSelect={(id) => onSelect(id)}
          onEditPerson={onEditPerson}
        />
      ) : (
      /* Interactive Canvas */
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        className={`flex-1 relative overflow-hidden tree-canvas-bg select-none touch-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {people.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-800/10 dark:bg-emerald-400/10 text-emerald-800 dark:text-emerald-400 flex items-center justify-center mb-4">
              <Users className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-bold text-stone-800 dark:text-stone-100 mb-2">
              این شجره‌نامه هنوز عضوی ندارد
            </h2>
            <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md mb-5">
              نخستین عضو خاندان (مثلاً پدربزرگ یا بزرگ خانواده) را اضافه کنید و سپس همسر و فرزندان را به او متصل نمایید.
            </p>
            <button
              onClick={onAddRootPerson}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-semibold shadow-md transition-colors"
            >
              <Plus className="w-5 h-5" />
              افزودن اولین عضو خانواده
            </button>
          </div>
        ) : (
          <div
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
              transformOrigin: '0 0',
              width: layout.width,
              height: layout.height,
            }}
            className="relative"
          >
            {/* SVG Connections Layer */}
            <svg
              width={layout.width}
              height={layout.height}
              className="absolute inset-0 pointer-events-none overflow-visible"
            >
              {/* Parent-Child curved connectors */}
              {layout.edges.map((edge) => {
                const isHighlighted =
                  lineageSet &&
                  lineageSet.has(edge.childId) &&
                  edge.fromIds.some((id) => lineageSet.has(id));
                const isDimmed = lineageSet && !isHighlighted;
                return (
                  <path
                    key={edge.id}
                    d={edge.path}
                    fill="none"
                    stroke={isHighlighted ? '#059669' : '#A67C2E'}
                    strokeWidth={isHighlighted ? 3 : 2}
                    strokeLinecap="round"
                    opacity={isDimmed ? 0.16 : 0.72}
                  />
                );
              })}

              {/* Spouse connectors */}
              {layout.spouseLinks.map((link) => {
                const isDimmed =
                  lineageSet &&
                  !lineageSet.has(link.personAId) &&
                  !lineageSet.has(link.personBId);
                return (
                  <g key={link.id} opacity={isDimmed ? 0.18 : 0.9}>
                    <line
                      x1={link.x1}
                      y1={link.y1}
                      x2={link.x2}
                      y2={link.y2}
                      stroke="#C49A45"
                      strokeWidth="2.5"
                      strokeDasharray="5 4"
                    />
                    <circle
                      cx={(link.x1 + link.x2) / 2}
                      cy={(link.y1 + link.y2) / 2}
                      r="5"
                      fill="#FDFBF7"
                      stroke="#C49A45"
                      strokeWidth="2"
                    />
                  </g>
                );
              })}
            </svg>

            {/* Person Cards Layer */}
            {layout.nodes.map((node) => {
              const p = node.person;
              const isSelected = p.id === selectedId;
              const isDimmed = lineageSet ? !lineageSet.has(p.id) : false;
              const isMale = p.gender === 'male';

              return (
                <div
                  key={p.id}
                  data-person-card="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(p.id);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (perms.canOpenPersonEditor(people, p.id)) {
                      onEditPerson(p);
                    }
                  }}
                  style={{
                    left: node.x,
                    top: node.y,
                    width: node.width,
                    height: node.height,
                  }}
                  className={`absolute rounded-2xl border transition-all cursor-pointer select-none overflow-hidden bg-white dark:bg-stone-900 ${
                    isSelected
                      ? 'ring-2 ring-gold-500 border-emerald-700 dark:border-gold-400 shadow-xl scale-[1.03] z-20'
                      : 'border-ivory-300 dark:border-stone-700 shadow-sm hover:shadow-md hover:border-emerald-700/50 z-10'
                  } ${isDimmed ? 'opacity-25' : 'opacity-100'}`}
                >
                  {/* Top gender accent bar */}
                  <div
                    className={`h-1.5 w-full ${
                      isMale
                        ? 'bg-gradient-to-l from-emerald-700 to-emerald-900'
                        : 'bg-gradient-to-l from-rose-600 to-amber-600'
                    }`}
                  />

                  <div className="p-2.5 flex items-center gap-2.5 h-[calc(100%-6px)]">
                    {/* Avatar */}
                    {p.photo ? (
                      <img
                        src={p.photo}
                        alt={p.fullName}
                        className="w-12 h-12 rounded-xl object-cover border border-ivory-300 dark:border-stone-700 shrink-0"
                      />
                    ) : (
                      <div
                        className={`w-12 h-12 rounded-xl flex items-center justify-center text-sm font-extrabold shrink-0 border ${
                          isMale
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                        }`}
                      >
                        {getInitials(p.fullName)}
                      </div>
                    )}

                    {/* Text */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="text-[13px] font-bold text-stone-900 dark:text-stone-100 truncate">
                          {p.fullName}
                        </h3>
                        <span
                          title={p.isAlive ? 'در قید حیات' : 'درگذشته'}
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            p.isAlive ? 'bg-emerald-500' : 'bg-stone-400'
                          }`}
                        />
                      </div>
                      {p.nickname && (
                        <p className="text-[11px] text-gold-700 dark:text-gold-400 truncate mt-0.5">
                          {p.nickname}
                        </p>
                      )}
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-1">
                        {formatLifespan(p.birthDate, p.deathDate, p.isAlive)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Highlighted Kinship Path Banner */}
        {highlightedPathIds && highlightedPathIds.length > 0 && (
          <div className="absolute top-3 right-3 left-3 sm:left-auto z-20 flex items-center justify-between gap-3 px-3.5 py-2 rounded-2xl bg-emerald-900 text-white text-xs font-bold shadow-lg">
            <span>مسیر نسبت فامیلی روی نمودار نمایش داده شد ({toPersianDigits(highlightedPathIds.length)} عضو)</span>
            <button
              onClick={onClearHighlightedPath}
              className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white shrink-0"
            >
              نمایش همه
            </button>
          </div>
        )}

        {/* Zoom controls */}
        {people.length > 0 && (
          <div className="absolute left-3 bottom-3 z-20 flex flex-col gap-1.5 bg-white/95 dark:bg-stone-900/95 backdrop-blur border border-ivory-300 dark:border-stone-700 p-1.5 rounded-2xl shadow-md">
            <button
              onClick={() => setScale((s) => Math.min(2.2, s * 1.18))}
              title="بزرگ‌نمایی"
              className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-ivory-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={() => setScale((s) => Math.max(0.25, s * 0.85))}
              title="کوچک‌نمایی"
              className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-ivory-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              onClick={fitToScreen}
              title="نمایش کامل نمودار"
              className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-ivory-100 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-200"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Selected Person Quick Action Bar */}
        {selectedPerson && (
          <div className="absolute bottom-3 right-3 left-16 sm:left-auto sm:max-w-xl z-20 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-gold-500/40 rounded-2xl shadow-xl p-3">
            <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-ivory-200 dark:border-stone-800">
              <div className="min-w-0">
                <div className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                  {selectedPerson.fullName}
                </div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400">
                  {formatParentNames(people, selectedPerson)
                    ? `فرزند ${formatParentNames(people, selectedPerson)}`
                    : selectedPerson.occupation || formatLifespan(selectedPerson.birthDate, selectedPerson.deathDate, selectedPerson.isAlive)}
                </div>
              </div>
              <button
                onClick={() => {
                  onSelect(null);
                  setHighlightLineage(false);
                }}
                className="p-1 rounded-lg hover:bg-ivory-100 dark:hover:bg-stone-800 text-stone-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {perms.canOpenPersonEditor(people, selectedPerson.id) && (
                <button
                  onClick={() => onEditPerson(selectedPerson)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {perms.canEditPersonStructure(people, selectedPerson.id)
                    ? 'ویرایش پرونده'
                    : 'ویرایش خاطرات'}
                </button>
              )}
              {perms.canAddRelativeTo(people, selectedPerson.id, 'child') && (
                <button
                  onClick={() => onAddRelative(selectedPerson.id, 'child')}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-semibold border border-ivory-300 dark:border-stone-700"
                >
                  <Baby className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  افزودن فرزند
                </button>
              )}
              {perms.canAddRelativeTo(people, selectedPerson.id, 'spouse') && (
                <button
                  onClick={() => onAddRelative(selectedPerson.id, 'spouse')}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-semibold border border-ivory-300 dark:border-stone-700"
                >
                  <Heart className="w-3.5 h-3.5 text-rose-500" />
                  افزودن همسر
                </button>
              )}
              {selectedPerson.parentIds.length < 2 &&
                perms.canAddRelativeTo(people, selectedPerson.id, 'parent') && (
                  <button
                    onClick={() => onAddRelative(selectedPerson.id, 'parent')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-semibold border border-ivory-300 dark:border-stone-700"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-gold-600" />
                    افزودن والد
                  </button>
                )}
              <button
                type="button"
                disabled={exportingCardId === selectedPerson.id}
                onClick={async () => {
                  setExportingCardId(selectedPerson.id);
                  try {
                    await exportMemberCardPng(selectedPerson, people, projectTitle);
                  } catch {
                    // Ignore user cancel
                  } finally {
                    setExportingCardId(null);
                  }
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gold-500/15 hover:bg-gold-500/25 text-gold-800 dark:text-gold-300 text-xs font-semibold border border-gold-500/35 disabled:opacity-60"
              >
                {exportingCardId === selectedPerson.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageDown className="w-3.5 h-3.5" />
                )}
                کارت تصویری
              </button>
              <button
                onClick={() => setHighlightLineage((v) => !v)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  highlightLineage
                    ? 'bg-gold-500 text-white border-gold-600'
                    : 'bg-ivory-100 dark:bg-stone-800 text-stone-800 dark:text-stone-100 border-ivory-300 dark:border-stone-700'
                }`}
              >
                <Network className="w-3.5 h-3.5" />
                {highlightLineage ? 'نمایش همه' : 'مسیر دودمان'}
              </button>
              {perms.canDeletePerson(people, selectedPerson.id) && (
                <button
                  onClick={() => onDeletePerson(selectedPerson)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-400 text-xs font-semibold border border-rose-200 dark:border-rose-900"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  حذف
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
