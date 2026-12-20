import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Baby,
  ChevronsUpDown,
  Edit3,
  Frame,
  GitBranch,
  Heart,
  ImageDown,
  Loader2,
  Maximize2,
  Minus,
  Network,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Person } from '../types/family';
import { buildPatronymicChain } from '../utils/smartSearch';
import { getProjectPermissions, ProjectPermissions } from '../utils/permissions';
import { computeTreeLayout } from '../utils/layoutEngine';
import { computeVisiblePeople, expandCollapsedForTargets } from '../utils/treeCollapse';
import { canonicalEdgeKey, KinshipTreePath } from '../utils/kinshipPath';
import { extractUniqueClans, normalizePersianText } from '../utils/smartSearch';
import {
  clampZoom,
  computeFitToBounds,
  computeNodesBounds,
  MAX_ZOOM,
  MIN_ZOOM,
  ViewportState,
  zoomAroundPoint,
} from '../utils/treeViewport';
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
  highlightedKinshipPath?: KinshipTreePath | null;
  onClearHighlightedPath?: () => void;
  activeClanFilter?: string;
  onClanFilterChange?: (clanKey: string) => void;
  onOpenKinship: (initialPersonId?: string | null) => void;
  onOpenBatchAdd?: (initialParentId?: string | null) => void;
  onOpenShareLink?: () => void;
  onOpenPoster?: () => void;
  projectId?: string;
  projectTitle?: string;
  permissions?: ProjectPermissions;
}

interface PointerPoint {
  x: number;
  y: number;
}

interface GestureState {
  mode: 'idle' | 'pan-pending' | 'pan' | 'pinch';
  pointerId: number | null;
  startX: number;
  startY: number;
  startViewport: ViewportState;
  didDrag: boolean;
  pinchStartDist: number;
  pinchStartMidX: number;
  pinchStartMidY: number;
}

const DRAG_TAP_THRESHOLD_PX = 6;
const BUTTON_ZOOM_STEP = 1.25;

export const TreeCanvas: React.FC<TreeCanvasProps> = ({
  people,
  selectedId,
  onSelect,
  onEditPerson,
  onAddRootPerson,
  onAddRelative,
  onDeletePerson,
  focusRequest,
  highlightedKinshipPath,
  onClearHighlightedPath,
  activeClanFilter,
  onClanFilterChange,
  onOpenKinship,
  onOpenBatchAdd,
  onOpenShareLink,
  onOpenPoster,
  projectId,
  projectTitle = 'شجره‌نامه خانوادگی',
  permissions,
}) => {
  const perms = permissions ?? getProjectPermissions('owner');
  const containerRef = useRef<HTMLDivElement>(null);

  const [viewport, setViewport] = useState<ViewportState>({ scale: 0.9, x: 0, y: 0 });
  const viewportRef = useRef<ViewportState>(viewport);
  const [isDragging, setIsDragging] = useState(false);

  const activePointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const gestureRef = useRef<GestureState>({
    mode: 'idle',
    pointerId: null,
    startX: 0,
    startY: 0,
    startViewport: { scale: 0.9, x: 0, y: 0 },
    didDrag: false,
    pinchStartDist: 1,
    pinchStartMidX: 0,
    pinchStartMidY: 0,
  });
  const suppressClickUntilRef = useRef<number>(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [highlightLineage, setHighlightLineage] = useState(false);
  const [viewMode, setViewMode] = useState<'tree' | 'fan'>('tree');
  const [exportingCardId, setExportingCardId] = useState<string | null>(null);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [localClanFilter, setLocalClanFilter] = useState<string>('');
  const clanFilter = activeClanFilter !== undefined ? activeClanFilter : localClanFilter;
  const setClanFilter = useCallback(
    (val: string) => {
      if (onClanFilterChange) onClanFilterChange(val);
      else setLocalClanFilter(val);
    },
    [onClanFilterChange]
  );

  const uniqueClans = useMemo(() => extractUniqueClans(people), [people]);

  const clanFilterOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    for (const c of uniqueClans) {
      opts.push({ value: c, label: c });
      const normC = normalizePersianText(c);
      const subMap = new Map<string, string>();
      for (const p of people) {
        if (normalizePersianText(p.clan) === normC && p.subBranch?.trim()) {
          const sb = p.subBranch.trim();
          const key = normalizePersianText(sb);
          if (key && !subMap.has(key)) subMap.set(key, sb);
        }
      }
      for (const sb of subMap.values()) {
        opts.push({ value: `${c}::${sb}`, label: `↳ ${c} / ${sb}` });
      }
    }
    return opts;
  }, [people, uniqueClans]);

  const clanMatchIds = useMemo<Set<string> | null>(() => {
    const raw = clanFilter.trim();
    if (!raw) return null;
    const [clanPart, subPart] = raw.split('::');
    const normClan = normalizePersianText(clanPart);
    const normSub = subPart ? normalizePersianText(subPart) : '';
    const matched = new Set<string>();
    for (const p of people) {
      if (normalizePersianText(p.clan) !== normClan) continue;
      if (normSub && normalizePersianText(p.subBranch) !== normSub) continue;
      matched.add(p.id);
    }
    return matched;
  }, [people, clanFilter]);
  const pendingPathFitRef = useRef<KinshipTreePath | null>(null);

  // Reset collapsed branches cleanly when switching projects
  useEffect(() => {
    setCollapsedIds(new Set());
  }, [projectId, projectTitle]);

  const toggleBranchCollapse = useCallback((personId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(personId)) {
        next.delete(personId);
      } else {
        next.add(personId);
      }
      return next;
    });
  }, []);

  const updateViewport = useCallback((next: ViewportState) => {
    viewportRef.current = next;
    setViewport(next);
  }, []);

  const collapseState = useMemo(
    () => computeVisiblePeople(people, collapsedIds),
    [people, collapsedIds]
  );
  const layout = useMemo(
    () => computeTreeLayout(collapseState.visiblePeople),
    [collapseState.visiblePeople]
  );
  const nodesBounds = useMemo(() => computeNodesBounds(layout.nodes), [layout.nodes]);
  const stats = useMemo(() => getFamilyStats(people), [people]);

  const selectedPerson = useMemo(
    () => people.find((p) => p.id === selectedId) ?? null,
    [people, selectedId]
  );

  const lineageSet = useMemo(() => {
    if (highlightedKinshipPath && highlightedKinshipPath.nodeIds.size > 0) {
      return highlightedKinshipPath.nodeIds;
    }
    if (!highlightLineage || !selectedId) return null;
    return getLineage(people, selectedId);
  }, [highlightedKinshipPath, highlightLineage, selectedId, people]);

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
    if (!el || !nodesBounds) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return false;

    const fitted = computeFitToBounds(nodesBounds, rect.width, rect.height, 36, MIN_ZOOM, 1.15);
    updateViewport(fitted);
    return true;
  }, [nodesBounds, updateViewport]);

  const zoomByFactor = useCallback(
    (factor: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const anchorX = rect.width / 2;
      const anchorY = rect.height / 2;
      const next = zoomAroundPoint(
        viewportRef.current,
        viewportRef.current.scale * factor,
        anchorX,
        anchorY,
        MIN_ZOOM,
        MAX_ZOOM
      );
      updateViewport(next);
    },
    [updateViewport]
  );

  const resetZoomTo100 = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (nodesBounds) {
      const centerX = (nodesBounds.minX + nodesBounds.maxX) / 2;
      const centerY = (nodesBounds.minY + nodesBounds.maxY) / 2;
      updateViewport({
        scale: 1,
        x: rect.width / 2 - centerX,
        y: rect.height / 2 - centerY,
      });
    } else {
      updateViewport(
        zoomAroundPoint(viewportRef.current, 1, rect.width / 2, rect.height / 2, MIN_ZOOM, MAX_ZOOM)
      );
    }
  }, [nodesBounds, updateViewport]);

  const centerOnPerson = useCallback(
    (personId: string) => {
      const el = containerRef.current;
      const node = layout.nodeMap[personId];
      if (!el || !node) return;
      const rect = el.getBoundingClientRect();
      const targetScale = clampZoom(Math.max(viewportRef.current.scale, 0.95), MIN_ZOOM, MAX_ZOOM);
      const cx = node.x + node.width / 2;
      const cy = node.y + node.height / 2;
      updateViewport({
        scale: targetScale,
        x: rect.width / 2 - cx * targetScale,
        y: rect.height / 2 - cy * targetScale,
      });
    },
    [layout.nodeMap, updateViewport]
  );

  // Auto-fit when tree mounts, switches project, switches from fan->tree, or container resizes from 0
  const fitSignature = useMemo(() => {
    const firstId = people[0]?.id ?? '';
    return `${projectTitle}::${firstId}::${people.length > 0 ? 1 : 0}::${viewMode}`;
  }, [projectTitle, people, viewMode]);

  const fittedSignatureRef = useRef<string>('');

  useEffect(() => {
    if (viewMode !== 'tree' || !nodesBounds) return;
    if (fittedSignatureRef.current === fitSignature) return;

    const tryFit = () => {
      if (fitToScreen()) {
        fittedSignatureRef.current = fitSignature;
      }
    };

    const rafId = requestAnimationFrame(tryFit);
    const el = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (fittedSignatureRef.current !== fitSignature) {
          tryFit();
        }
      });
      observer.observe(el);
    }

    return () => {
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [fitSignature, viewMode, nodesBounds, fitToScreen]);

  // Handle external focus request (e.g. from Directory)
  useEffect(() => {
    if (focusRequest?.personId) {
      setCollapsedIds((prev) =>
        expandCollapsedForTargets(people, prev, [focusRequest.personId])
      );
      onSelect(focusRequest.personId);
      requestAnimationFrame(() => centerOnPerson(focusRequest.personId));
    }
  }, [focusRequest, centerOnPerson, onSelect, people]);

  // When a kinship path highlight is activated, switch to tree view, auto-expand any
  // collapsed branches hiding nodes on the path, and schedule auto-fit around the path.
  useEffect(() => {
    if (!highlightedKinshipPath || highlightedKinshipPath.nodeIds.size === 0) {
      pendingPathFitRef.current = null;
      return;
    }
    setViewMode('tree');
    setCollapsedIds((prev) =>
      expandCollapsedForTargets(people, prev, highlightedKinshipPath.nodeIds)
    );
    pendingPathFitRef.current = highlightedKinshipPath;
  }, [highlightedKinshipPath, people]);

  // Auto-fit & center viewport around the highlighted kinship path once its nodes are laid out
  useEffect(() => {
    const targetPath = pendingPathFitRef.current;
    if (!targetPath || viewMode !== 'tree') return;
    const pathNodes = layout.nodes.filter((n) => targetPath.nodeIds.has(n.person.id));
    if (pathNodes.length < targetPath.nodeIds.size) return;

    const el = containerRef.current;
    if (!el) return;
    const pathBounds = computeNodesBounds(pathNodes);
    if (!pathBounds) return;

    const rafId = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;
      const fitted = computeFitToBounds(pathBounds, rect.width, rect.height, 68, MIN_ZOOM, 1.08);
      updateViewport(fitted);
      pendingPathFitRef.current = null;
    });

    return () => cancelAnimationFrame(rafId);
  }, [layout.nodes, viewMode, updateViewport]);

  // Desktop wheel zoom centered around the cursor (non-passive so preventDefault works cleanly)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || viewMode !== 'tree') return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const anchorX = e.clientX - rect.left;
      const anchorY = e.clientY - rect.top;
      const deltaFactor = Math.exp(-e.deltaY * 0.0016);
      const clampedFactor = Math.min(1.28, Math.max(0.78, deltaFactor));
      const next = zoomAroundPoint(
        viewportRef.current,
        viewportRef.current.scale * clampedFactor,
        anchorX,
        anchorY,
        MIN_ZOOM,
        MAX_ZOOM
      );
      updateViewport(next);
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', onNativeWheel);
  }, [viewMode, updateViewport]);

  // Helper to initialize 2-finger pinch from activePointersRef
  const beginPinch = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return;
    const rect = el.getBoundingClientRect();
    const p1x = pts[0].x - rect.left;
    const p1y = pts[0].y - rect.top;
    const p2x = pts[1].x - rect.left;
    const p2y = pts[1].y - rect.top;

    gestureRef.current = {
      mode: 'pinch',
      pointerId: null,
      startX: 0,
      startY: 0,
      startViewport: { ...viewportRef.current },
      didDrag: true,
      pinchStartDist: Math.max(10, Math.hypot(p2x - p1x, p2y - p1y)),
      pinchStartMidX: (p1x + p2x) / 2,
      pinchStartMidY: (p1y + p2y) / 2,
    };
    setIsDragging(true);
  }, []);

  // Unified Pointer Events: 1-finger/mouse pan + 2-finger pinch-to-zoom & pan
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only primary mouse button for mouse pointers
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Never hijack taps on floating UI buttons/panels
    if ((e.target as HTMLElement).closest('[data-canvas-ui="true"]')) return;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      gestureRef.current = {
        mode: 'pan-pending',
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startViewport: { ...viewportRef.current },
        didDrag: false,
        pinchStartDist: 1,
        pinchStartMidX: 0,
        pinchStartMidY: 0,
      };
    } else if (activePointersRef.current.size >= 2) {
      // Immediately enter pinch-zoom + 2-finger pan even if started on a person card
      suppressClickUntilRef.current = Date.now() + 300;
      beginPinch();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const g = gestureRef.current;

    if (activePointersRef.current.size >= 2) {
      if (g.mode !== 'pinch') {
        beginPinch();
        return;
      }
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pts = Array.from(activePointersRef.current.values());
      const p1x = pts[0].x - rect.left;
      const p1y = pts[0].y - rect.top;
      const p2x = pts[1].x - rect.left;
      const p2y = pts[1].y - rect.top;

      const dist = Math.max(10, Math.hypot(p2x - p1x, p2y - p1y));
      const midX = (p1x + p2x) / 2;
      const midY = (p1y + p2y) / 2;

      const targetScale = clampZoom(
        g.startViewport.scale * (dist / g.pinchStartDist),
        MIN_ZOOM,
        MAX_ZOOM
      );
      const zoomed = zoomAroundPoint(
        g.startViewport,
        targetScale,
        g.pinchStartMidX,
        g.pinchStartMidY,
        MIN_ZOOM,
        MAX_ZOOM
      );
      updateViewport({
        scale: zoomed.scale,
        x: zoomed.x + (midX - g.pinchStartMidX),
        y: zoomed.y + (midY - g.pinchStartMidY),
      });
      return;
    }

    // 1-pointer pan
    if (g.mode === 'pan-pending' && g.pointerId === e.pointerId) {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (Math.hypot(dx, dy) >= DRAG_TAP_THRESHOLD_PX) {
        g.mode = 'pan';
        g.didDrag = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if capture is unsupported
        }
        updateViewport({
          scale: g.startViewport.scale,
          x: g.startViewport.x + dx,
          y: g.startViewport.y + dy,
        });
      }
    } else if (g.mode === 'pan' && g.pointerId === e.pointerId) {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      updateViewport({
        scale: g.startViewport.scale,
        x: g.startViewport.x + dx,
        y: g.startViewport.y + dy,
      });
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.delete(e.pointerId);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (gestureRef.current.didDrag) {
      suppressClickUntilRef.current = Date.now() + 260;
    }

    if (activePointersRef.current.size === 1) {
      // Smoothly transition from 2-finger pinch back to 1-finger pan without jumping
      const [remainingId, pt] = Array.from(activePointersRef.current.entries())[0];
      gestureRef.current = {
        mode: 'pan',
        pointerId: remainingId,
        startX: pt.x,
        startY: pt.y,
        startViewport: { ...viewportRef.current },
        didDrag: true,
        pinchStartDist: 1,
        pinchStartMidX: 0,
        pinchStartMidY: 0,
      };
      setIsDragging(true);
    } else if (activePointersRef.current.size >= 2) {
      beginPinch();
    } else {
      gestureRef.current.mode = 'idle';
      gestureRef.current.pointerId = null;
      setIsDragging(false);
    }
  };

  const zoomPercent = Math.round(viewport.scale * 100);

  return (
    <div className="flex flex-col h-[calc(100dvh-8.25rem)] min-h-[420px] md:h-[calc(100dvh-4rem)] relative">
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
                      setCollapsedIds((prev) => expandCollapsedForTargets(people, prev, [m.id]));
                      onSelect(m.id);
                      requestAnimationFrame(() => centerOnPerson(m.id));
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

          {uniqueClans.length > 0 && viewMode === 'tree' && (
            <div className="flex items-center gap-1 shrink-0">
              <select
                value={clanFilter}
                onChange={(e) => setClanFilter(e.target.value)}
                title="فیلتر و هایلایت اعضای یک طایفه یا تیره روی درخت"
                className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors max-w-[165px] ${
                  clanFilter
                    ? 'bg-teal-50 dark:bg-teal-950/70 text-teal-900 dark:text-teal-200 border-teal-400 dark:border-teal-700'
                    : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-ivory-300 dark:border-stone-700'
                }`}
              >
                <option value="">فیلتر طایفه (همه)</option>
                {clanFilterOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {clanFilter && (
                <button
                  type="button"
                  onClick={() => setClanFilter('')}
                  title="پاک کردن فیلتر طایفه"
                  className="px-2 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-extrabold shrink-0"
                >
                  × {toPersianDigits(clanMatchIds?.size ?? 0)}
                </button>
              )}
            </div>
          )}

          {collapsedIds.size > 0 && viewMode === 'tree' && (
            <button
              type="button"
              onClick={() => setCollapsedIds(new Set())}
              title="باز کردن همه شاخه‌های جمع‌شده"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/40 text-xs font-bold shrink-0 transition-colors"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              <span>باز کردن همه شاخه‌ها</span>
            </button>
          )}

          <button
            onClick={() => onOpenKinship(selectedId)}
            title="محاسبه و نمایش مسیر خویشاوندی روی درخت"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-emerald-900 dark:text-emerald-300 border border-ivory-300 dark:border-stone-700 text-xs font-bold shrink-0"
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">مسیر خویشاوندی</span>
          </button>

          {onOpenPoster && (
            <button
              type="button"
              onClick={onOpenPoster}
              title="ساخت پوستر دیواری چاپی A3 و A1 (SVG / PNG / PDF)"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-emerald-900 dark:text-emerald-300 border border-ivory-300 dark:border-stone-700 text-xs font-bold shrink-0"
            >
              <Frame className="w-3.5 h-3.5 text-gold-600 dark:text-gold-400" />
              <span className="hidden md:inline">پوستر دیواری A3/A1</span>
              <span className="md:hidden">پوستر</span>
            </button>
          )}

          {onOpenShareLink && (
            <button
              type="button"
              onClick={onOpenShareLink}
              title="لینک اشتراک‌گذاری فقط‌خواندنی با حفظ حریم خصوصی"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-gold-500/15 hover:bg-gold-500/25 text-emerald-950 dark:text-gold-300 border border-gold-500/40 text-xs font-bold shrink-0 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5 text-gold-700 dark:text-gold-400" />
              <span className="hidden lg:inline">لینک اشتراک‌گذاری</span>
            </button>
          )}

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
        /* Interactive Tree Canvas */
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onClick={() => {
            if (Date.now() < suppressClickUntilRef.current) return;
            if (selectedId) {
              onSelect(null);
              setHighlightLineage(false);
            }
          }}
          style={{ touchAction: 'none' }}
          className={`flex-1 min-h-0 relative overflow-hidden tree-canvas-bg select-none touch-none ${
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
                data-canvas-ui="true"
                onPointerDown={(e) => e.stopPropagation()}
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
                position: 'absolute',
                top: 0,
                left: 0,
                transform: `translate3d(${viewport.x}px, ${viewport.y}px, 0) scale(${viewport.scale})`,
                transformOrigin: '0 0',
                width: layout.width,
                height: layout.height,
                willChange: isDragging ? 'transform' : undefined,
              }}
            >
              {/* SVG Connections Layer */}
              <svg
                width={layout.width}
                height={layout.height}
                className="absolute inset-0 pointer-events-none overflow-visible"
              >
                <defs>
                  <filter id="kinship-glow" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Parent-Child orthogonal rounded-elbow connectors */}
                {layout.edges.map((edge) => {
                  const isKinshipEdge = Boolean(
                    highlightedKinshipPath &&
                      edge.fromIds.some((id) =>
                        highlightedKinshipPath.edgeKeys.has(canonicalEdgeKey(id, edge.childId))
                      )
                  );
                  const isLineageEdge = Boolean(
                    !highlightedKinshipPath &&
                      lineageSet &&
                      lineageSet.has(edge.childId) &&
                      edge.fromIds.some((id) => lineageSet.has(id))
                  );
                  const isClanEdge = Boolean(
                    !highlightedKinshipPath &&
                      clanMatchIds &&
                      clanMatchIds.has(edge.childId) &&
                      edge.fromIds.some((id) => clanMatchIds.has(id))
                  );
                  const isDimmed = Boolean(
                    highlightedKinshipPath
                      ? !isKinshipEdge
                      : clanMatchIds
                        ? !isClanEdge
                        : lineageSet && !isLineageEdge
                  );
                  return (
                    <path
                      key={edge.id}
                      d={edge.path}
                      fill="none"
                      stroke={isKinshipEdge ? '#F59E0B' : isClanEdge ? '#0D9488' : isLineageEdge ? '#059669' : '#A67C2E'}
                      strokeWidth={isKinshipEdge ? 4 : isLineageEdge ? 3 : 2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      filter={isKinshipEdge ? 'url(#kinship-glow)' : undefined}
                      opacity={isKinshipEdge ? 1 : isDimmed ? 0.16 : 0.78}
                    />
                  );
                })}

                {/* Spouse connectors (styled by marriage status: married / widowed / divorced) */}
                {layout.spouseLinks.map((link) => {
                  const isKinshipSpouse = Boolean(
                    highlightedKinshipPath &&
                      highlightedKinshipPath.edgeKeys.has(
                        canonicalEdgeKey(link.personAId, link.personBId)
                      )
                  );
                  const isDimmed = Boolean(
                    highlightedKinshipPath
                      ? !isKinshipSpouse
                      : clanMatchIds
                        ? !clanMatchIds.has(link.personAId) && !clanMatchIds.has(link.personBId)
                        : lineageSet &&
                            !lineageSet.has(link.personAId) &&
                            !lineageSet.has(link.personBId)
                  );
                  const midX = (link.x1 + link.x2) / 2;
                  const midY = (link.y1 + link.y2) / 2;
                  const status = link.status ?? 'married';
                  const baseStrokeColor =
                    status === 'divorced'
                      ? '#E11D48'
                      : status === 'widowed'
                        ? '#64748B'
                        : '#C49A45';
                  const strokeColor = isKinshipSpouse ? '#F59E0B' : baseStrokeColor;
                  const dashArray = isKinshipSpouse
                    ? undefined
                    : status === 'divorced'
                      ? '4 4'
                      : status === 'widowed'
                        ? '6 4'
                        : undefined;
                  const dotFill = isKinshipSpouse
                    ? '#D97706'
                    : status === 'divorced'
                      ? '#F59E0B'
                      : status === 'widowed'
                        ? '#64748B'
                        : '#E11D48';
                  return (
                    <g
                      key={link.id}
                      data-marriage-status={status}
                      filter={isKinshipSpouse ? 'url(#kinship-glow)' : undefined}
                      opacity={isKinshipSpouse ? 1 : isDimmed ? 0.18 : 0.92}
                    >
                      {link.path ? (
                        <path
                          d={link.path}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={isKinshipSpouse ? '4' : '2.2'}
                          strokeDasharray={dashArray}
                          strokeLinecap="round"
                        />
                      ) : (
                        <line
                          x1={link.x1}
                          y1={link.y1}
                          x2={link.x2}
                          y2={link.y2}
                          stroke={strokeColor}
                          strokeWidth={isKinshipSpouse ? '4' : '2.5'}
                          strokeDasharray={dashArray}
                          strokeLinecap="round"
                        />
                      )}
                      <circle
                        cx={midX}
                        cy={midY}
                        r={isKinshipSpouse ? '6.5' : '5.5'}
                        fill={isKinshipSpouse ? '#FFFBEB' : '#FDFBF7'}
                        stroke={strokeColor}
                        strokeWidth={isKinshipSpouse ? '2.2' : '1.8'}
                      />
                      <circle cx={midX} cy={midY} r={isKinshipSpouse ? '2.6' : '2.1'} fill={dotFill} />
                    </g>
                  );
                })}
              </svg>

              {/* Person Cards Layer */}
              {layout.nodes.map((node) => {
                const p = node.person;
                const isSelected = p.id === selectedId;
                const isOnKinshipPath = Boolean(
                  highlightedKinshipPath && highlightedKinshipPath.nodeIds.has(p.id)
                );
                const isClanMatch = Boolean(
                  !highlightedKinshipPath && clanMatchIds && clanMatchIds.has(p.id)
                );
                const isDimmed = highlightedKinshipPath
                  ? !isOnKinshipPath
                  : clanMatchIds
                    ? !isClanMatch
                    : lineageSet
                      ? !lineageSet.has(p.id)
                      : false;
                const isMale = p.gender === 'male';
                const hasChildren = collapseState.hasChildrenSet.has(p.id);
                const isCollapsed = collapsedIds.has(p.id);
                const hiddenCount = collapseState.hiddenDescendantCountById.get(p.id) ?? 0;

                return (
                  <div
                    key={p.id}
                    dir="rtl"
                    data-person-card="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (Date.now() < suppressClickUntilRef.current) return;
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
                    className={`absolute rounded-2xl border transition-all cursor-pointer select-none bg-white dark:bg-stone-900 ${
                      isOnKinshipPath
                        ? 'ring-2 ring-amber-400 border-amber-500 dark:border-amber-400 shadow-[0_0_24px_rgba(245,158,11,0.48)] z-20'
                        : isClanMatch
                          ? 'ring-2 ring-teal-500/80 border-teal-500 dark:border-teal-400 shadow-[0_0_16px_rgba(20,184,166,0.28)] z-15'
                          : isSelected
                          ? 'ring-2 ring-gold-500 border-emerald-700 dark:border-gold-400 shadow-xl z-20'
                          : 'border-ivory-300 dark:border-stone-700 shadow-sm hover:shadow-md hover:border-emerald-700/50 z-10'
                    } ${isDimmed ? 'opacity-35' : 'opacity-100'}`}
                  >
                    <div className="w-full h-full rounded-2xl overflow-hidden">
                      {/* Top gender accent bar */}
                      <div
                        className={`h-1.5 w-full ${
                          isOnKinshipPath
                            ? 'bg-gradient-to-l from-amber-500 to-yellow-400'
                            : isMale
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
                            draggable={false}
                            className="w-12 h-12 rounded-xl object-cover border border-ivory-300 dark:border-stone-700 shrink-0 pointer-events-none"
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
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                            {formatLifespan(p.birthDate, p.deathDate, p.isAlive)}
                          </p>
                          {(p.clan || p.subBranch) && (
                            <div className="mt-0.5 flex items-center gap-1 overflow-hidden">
                              <span className="inline-block max-w-full truncate px-1.5 py-[1px] rounded-md text-[9.5px] font-bold bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70">
                                {p.clan && p.subBranch ? `${p.clan} · ${p.subBranch}` : (p.clan || p.subBranch)}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Branch Collapse / Expand Toggle Pill */}
                    {hasChildren && (
                      <button
                        type="button"
                        data-canvas-ui="true"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleBranchCollapse(p.id);
                        }}
                        title={
                          isCollapsed
                            ? `باز کردن شاخه (${toPersianDigits(hiddenCount)} نفر پنهان)`
                            : 'جمع کردن شاخه فرزندان'
                        }
                        aria-label={
                          isCollapsed
                            ? `باز کردن شاخه ${p.fullName}`
                            : `جمع کردن شاخه ${p.fullName}`
                        }
                        className={`absolute -bottom-3.5 left-1/2 -translate-x-1/2 z-30 inline-flex items-center justify-center gap-1 rounded-full border shadow-sm font-extrabold transition-transform active:scale-95 ${
                          isCollapsed
                            ? 'px-2.5 h-6 text-[11px] bg-amber-500 hover:bg-amber-600 text-white border-amber-600 dark:border-amber-400'
                            : 'w-6 h-6 bg-white hover:bg-ivory-100 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 border-ivory-300 dark:border-stone-600'
                        }`}
                      >
                        {isCollapsed ? (
                          <span>+{toPersianDigits(hiddenCount)} نفر</span>
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Highlighted Kinship Path Banner */}
          {highlightedKinshipPath && highlightedKinshipPath.nodeIds.size > 0 && (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-3 right-3 left-3 sm:left-auto z-30 flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-amber-950/95 dark:bg-stone-900/95 border border-amber-400/60 text-amber-50 text-xs font-bold shadow-xl backdrop-blur-md"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">
                  مسیر خویشاوندی: {highlightedKinshipPath.personAName} ←{' '}
                  {highlightedKinshipPath.personBName} ({highlightedKinshipPath.label})
                </span>
              </div>
              <button
                type="button"
                onClick={onClearHighlightedPath}
                className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-100 shrink-0 transition-colors"
              >
                × بستن هایلایت
              </button>
            </div>
          )}

          {/* Floating Mobile-Friendly Zoom Toolbar (40x40+ tap targets, isolated from canvas pan) */}
          {people.length > 0 && (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute left-3 bottom-3 z-30 flex flex-col gap-1 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-ivory-300 dark:border-stone-700 p-1.5 rounded-2xl shadow-lg"
            >
              <button
                type="button"
                onClick={() => zoomByFactor(BUTTON_ZOOM_STEP)}
                title="بزرگ‌نمایی"
                aria-label="بزرگ‌نمایی"
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-ivory-100 active:bg-ivory-200 dark:hover:bg-stone-800 dark:active:bg-stone-700 text-stone-800 dark:text-stone-100 transition-colors"
              >
                <ZoomIn className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={resetZoomTo100}
                title="بازگشت به زوم ۱۰۰٪"
                aria-label="بازگشت به زوم ۱۰۰٪"
                className="w-10 h-9 rounded-xl flex items-center justify-center text-[11px] font-extrabold tabular-nums text-emerald-900 dark:text-emerald-300 bg-ivory-100/80 dark:bg-stone-800/90 hover:bg-ivory-200 dark:hover:bg-stone-700 transition-colors"
              >
                {toPersianDigits(zoomPercent)}٪
              </button>
              <button
                type="button"
                onClick={() => zoomByFactor(1 / BUTTON_ZOOM_STEP)}
                title="کوچک‌نمایی"
                aria-label="کوچک‌نمایی"
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-ivory-100 active:bg-ivory-200 dark:hover:bg-stone-800 dark:active:bg-stone-700 text-stone-800 dark:text-stone-100 transition-colors"
              >
                <ZoomOut className="w-5 h-5" />
              </button>
              <div className="h-px bg-ivory-200 dark:bg-stone-700 mx-1" />
              <button
                type="button"
                onClick={fitToScreen}
                title="نمایش کل درخت"
                aria-label="نمایش کل درخت"
                className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-emerald-50 active:bg-emerald-100 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 transition-colors"
              >
                <Maximize2 className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* Selected Person Quick Action Bar */}
          {selectedPerson && (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="absolute bottom-3 right-3 left-[4.5rem] sm:left-auto sm:max-w-xl z-20 bg-white/95 dark:bg-stone-900/95 backdrop-blur-md border border-gold-500/40 rounded-2xl shadow-xl p-3"
            >
              <div className="flex items-center justify-between gap-2 mb-2.5 pb-2 border-b border-ivory-200 dark:border-stone-800">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                    {selectedPerson.fullName}
                  </div>
                  {buildPatronymicChain(selectedPerson, people) && (
                    <div className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                      {buildPatronymicChain(selectedPerson, people)}
                    </div>
                  )}
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    {formatParentNames(people, selectedPerson)
                      ? `فرزند ${formatParentNames(people, selectedPerson)}`
                      : selectedPerson.occupation ||
                        formatLifespan(
                          selectedPerson.birthDate,
                          selectedPerson.deathDate,
                          selectedPerson.isAlive
                        )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onSelect(null);
                    setHighlightLineage(false);
                  }}
                  className="p-1.5 rounded-lg hover:bg-ivory-100 dark:hover:bg-stone-800 text-stone-400"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {perms.canOpenPersonEditor(people, selectedPerson.id) && (
                  <button
                    type="button"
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
                    type="button"
                    onClick={() => onAddRelative(selectedPerson.id, 'child')}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-ivory-100 dark:bg-stone-800 hover:bg-ivory-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-100 text-xs font-semibold border border-ivory-300 dark:border-stone-700"
                  >
                    <Baby className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    افزودن فرزند
                  </button>
                )}
                {perms.canAddRelativeTo(people, selectedPerson.id, 'spouse') && (
                  <button
                    type="button"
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
                      type="button"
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
                  type="button"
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
                    type="button"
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
