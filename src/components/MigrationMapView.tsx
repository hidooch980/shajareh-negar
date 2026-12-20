import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Edit3,
  Filter,
  GitFork,
  Globe2,
  Home,
  Map as MapIcon,
  MapPin,
  Navigation,
  Sparkles,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { Person } from '../types/family';
import {
  GeoCityNode,
  GeoMigrationFlow,
  buildFamilyGeoMigration,
} from '../utils/geoMigration';
import { generationLabel, getInitials, toPersianDigits } from '../utils/persian';

interface MigrationMapViewProps {
  people: Person[];
  onJumpToTree: (personId: string) => void;
  onEditPerson: (person: Person) => void;
  canEditPerson?: (personId: string) => boolean;
}

type MapCameraMode = 'iran' | 'family' | 'world';
type MapDataMode = 'all' | 'birth' | 'residence' | 'flows';

interface LatLng {
  lat: number;
  lng: number;
}

interface Bounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

// Accurate simplified geographic border of Iran (lat, lng) for 100% offline SVG rendering
const IRAN_BORDER: readonly LatLng[] = [
  { lat: 39.77, lng: 44.78 },
  { lat: 39.42, lng: 45.45 },
  { lat: 38.88, lng: 46.52 },
  { lat: 39.55, lng: 47.96 },
  { lat: 38.45, lng: 48.86 }, // Astara
  { lat: 37.45, lng: 49.45 }, // Anzali / Rasht
  { lat: 36.85, lng: 50.85 },
  { lat: 36.68, lng: 52.35 },
  { lat: 36.92, lng: 53.95 }, // Gorgan bay
  { lat: 37.45, lng: 53.92 },
  { lat: 37.85, lng: 55.25 },
  { lat: 38.18, lng: 56.65 },
  { lat: 37.75, lng: 58.42 },
  { lat: 36.52, lng: 61.18 }, // Sarakhs
  { lat: 35.15, lng: 61.15 },
  { lat: 33.85, lng: 60.58 },
  { lat: 31.42, lng: 60.86 },
  { lat: 31.02, lng: 61.82 }, // Zabol / Hirmand
  { lat: 29.85, lng: 60.88 }, // Zahedan border
  { lat: 29.02, lng: 61.55 }, // Mirjaveh
  { lat: 27.68, lng: 63.15 }, // Saravan / Jaleq eastmost
  { lat: 27.08, lng: 63.28 }, // East of Hidooch
  { lat: 26.25, lng: 62.18 }, // Pishin / Rask
  { lat: 25.18, lng: 61.48 }, // Gwadar bay / Chabahar east
  { lat: 25.28, lng: 60.62 }, // Chabahar
  { lat: 25.42, lng: 59.12 },
  { lat: 25.66, lng: 57.76 }, // Jask
  { lat: 26.58, lng: 57.08 },
  { lat: 27.18, lng: 56.28 }, // Bandar Abbas
  { lat: 26.56, lng: 54.82 }, // Bandar Lengeh
  { lat: 27.25, lng: 52.68 },
  { lat: 28.92, lng: 50.82 }, // Bushehr
  { lat: 30.12, lng: 49.55 },
  { lat: 29.96, lng: 48.56 }, // Abadan / Arvand
  { lat: 31.02, lng: 47.92 },
  { lat: 32.42, lng: 47.32 },
  { lat: 33.65, lng: 45.82 },
  { lat: 34.82, lng: 45.45 },
  { lat: 35.85, lng: 46.15 },
  { lat: 36.85, lng: 44.82 },
  { lat: 38.25, lng: 44.32 },
  { lat: 39.32, lng: 44.12 },
];

// Stylized Caspian Sea water outline (north of Iran)
const CASPIAN_SEA: readonly LatLng[] = [
  { lat: 38.45, lng: 48.86 },
  { lat: 39.95, lng: 49.35 },
  { lat: 40.35, lng: 50.45 },
  { lat: 40.35, lng: 53.35 },
  { lat: 38.85, lng: 53.85 },
  { lat: 37.45, lng: 53.92 },
  { lat: 36.92, lng: 53.95 },
  { lat: 36.68, lng: 52.35 },
  { lat: 36.85, lng: 50.85 },
  { lat: 37.45, lng: 49.45 },
];

// Stylized Persian Gulf & Sea of Oman water strip (south of Iran)
const PERSIAN_GULF: readonly LatLng[] = [
  { lat: 29.96, lng: 48.56 },
  { lat: 30.12, lng: 49.55 },
  { lat: 28.92, lng: 50.82 },
  { lat: 27.25, lng: 52.68 },
  { lat: 26.56, lng: 54.82 },
  { lat: 27.18, lng: 56.28 },
  { lat: 26.58, lng: 57.08 },
  { lat: 25.66, lng: 57.76 },
  { lat: 25.42, lng: 59.12 },
  { lat: 25.28, lng: 60.62 },
  { lat: 25.18, lng: 61.48 },
  { lat: 23.6, lng: 61.8 },
  { lat: 23.5, lng: 58.5 },
  { lat: 24.4, lng: 56.6 },
  { lat: 25.5, lng: 55.6 },
  { lat: 24.2, lng: 54.1 },
  { lat: 24.4, lng: 51.6 },
  { lat: 25.8, lng: 50.5 },
  { lat: 27.8, lng: 49.1 },
  { lat: 29.3, lng: 48.0 },
];

// Soft highlight of Sistan & Baluchestan region (SE Iran)
const BALUCHESTAN_REGION: readonly LatLng[] = [
  { lat: 31.42, lng: 60.86 },
  { lat: 31.02, lng: 61.82 },
  { lat: 29.85, lng: 60.88 },
  { lat: 29.02, lng: 61.55 },
  { lat: 27.68, lng: 63.15 },
  { lat: 27.08, lng: 63.28 },
  { lat: 26.25, lng: 62.18 },
  { lat: 25.18, lng: 61.48 },
  { lat: 25.28, lng: 60.62 },
  { lat: 25.42, lng: 59.12 },
  { lat: 26.6, lng: 59.0 },
  { lat: 28.4, lng: 59.3 },
  { lat: 30.2, lng: 59.8 },
];

const SVG_WIDTH = 800;
const SVG_HEIGHT = 500;
const SVG_PAD_X = 46;
const SVG_PAD_Y = 38;

const IRAN_BOUNDS: Bounds = {
  minLat: 24.0,
  maxLat: 40.3,
  minLng: 43.2,
  maxLng: 64.2,
};

function computeBounds(mode: MapCameraMode, nodes: GeoCityNode[]): Bounds {
  if (mode === 'iran') return IRAN_BOUNDS;

  const activeNodes = nodes.filter((n) => n.totalPeople > 0);
  if (activeNodes.length === 0) {
    return mode === 'world'
      ? { minLat: 18, maxLat: 54, minLng: 12, maxLng: 72 }
      : IRAN_BOUNDS;
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const n of activeNodes) {
    if (n.lat < minLat) minLat = n.lat;
    if (n.lat > maxLat) maxLat = n.lat;
    if (n.lng < minLng) minLng = n.lng;
    if (n.lng > maxLng) maxLng = n.lng;
  }

  if (mode === 'world') {
    minLat = Math.min(minLat, 23.0);
    maxLat = Math.max(maxLat, 41.0);
    minLng = Math.min(minLng, 42.0);
    maxLng = Math.max(maxLng, 65.0);
  }

  const latSpan = Math.max(3.6, maxLat - minLat);
  const lngSpan = Math.max(5.2, maxLng - minLng);
  const padLat = Math.max(1.2, latSpan * 0.22);
  const padLng = Math.max(1.6, lngSpan * 0.2);

  return {
    minLat: minLat - padLat,
    maxLat: maxLat + padLat,
    minLng: minLng - padLng,
    maxLng: maxLng + padLng,
  };
}

function createProjector(bounds: Bounds) {
  const meanLat = (bounds.minLat + bounds.maxLat) / 2;
  const cosLat = Math.max(0.35, Math.cos((meanLat * Math.PI) / 180));

  const geoWidth = Math.max(1, (bounds.maxLng - bounds.minLng) * cosLat);
  const geoHeight = Math.max(1, bounds.maxLat - bounds.minLat);

  const availW = SVG_WIDTH - SVG_PAD_X * 2;
  const availH = SVG_HEIGHT - SVG_PAD_Y * 2;
  const scale = Math.min(availW / geoWidth, availH / geoHeight);

  const renderedW = geoWidth * scale;
  const renderedH = geoHeight * scale;
  const offsetX = SVG_PAD_X + (availW - renderedW) / 2;
  const offsetY = SVG_PAD_Y + (availH - renderedH) / 2;

  return (lat: number, lng: number): { x: number; y: number } => ({
    x: offsetX + (lng - bounds.minLng) * cosLat * scale,
    y: offsetY + (bounds.maxLat - lat) * scale,
  });
}

function polygonToPath(
  points: readonly LatLng[],
  project: (lat: number, lng: number) => { x: number; y: number }
): string {
  if (points.length === 0) return '';
  return (
    points
      .map((pt, idx) => {
        const { x, y } = project(pt.lat, pt.lng);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

function buildCurvedArcPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curveSign: number
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return `M${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}`;

  // Trim endpoints slightly so arrowheads sit cleanly next to city pin edges
  const trimEnd = Math.min(13, dist * 0.22);
  const ux = dx / dist;
  const uy = dy / dist;
  const ex = x2 - ux * trimEnd;
  const ey = y2 - uy * trimEnd;

  const mx = (x1 + ex) / 2;
  const my = (y1 + ey) / 2;
  const bend = Math.min(72, Math.max(16, dist * 0.2)) * curveSign;
  const cx = mx - uy * bend;
  const cy = my + ux * bend;

  return `M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`;
}

export const MigrationMapView: React.FC<MigrationMapViewProps> = ({
  people,
  onJumpToTree,
  onEditPerson,
  canEditPerson,
}) => {
  const [dataMode, setDataMode] = useState<MapDataMode>('all');
  const [generationFilter, setGenerationFilter] = useState<number | 'all'>('all');
  const [clanFilter, setClanFilter] = useState<string | 'all'>('all');
  const [cameraOverride, setCameraOverride] = useState<MapCameraMode | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [animateFlows, setAnimateFlows] = useState<boolean>(true);

  const migration = useMemo(
    () =>
      buildFamilyGeoMigration(people, {
        generation: generationFilter,
        clan: clanFilter,
      }),
    [people, generationFilter, clanFilter]
  );

  // Default camera: Iran when all cities are inside Iran, else World/Family view
  const cameraMode: MapCameraMode =
    cameraOverride ?? (migration.stats.hasDiasporaCities ? 'world' : 'iran');

  const visibleNodes = useMemo(() => {
    return migration.cityNodes.filter((node) => {
      if (dataMode === 'birth') return node.bornCount > 0;
      if (dataMode === 'residence') return node.residenceCount > 0;
      return node.totalPeople > 0;
    });
  }, [migration.cityNodes, dataMode]);

  const visibleFlows = useMemo(() => {
    if (dataMode === 'birth' || dataMode === 'residence') return [];
    return migration.migrationFlows;
  }, [migration.migrationFlows, dataMode]);

  const bounds = useMemo(
    () => computeBounds(cameraMode, visibleNodes.length > 0 ? visibleNodes : migration.cityNodes),
    [cameraMode, visibleNodes, migration.cityNodes]
  );

  const project = useMemo(() => createProjector(bounds), [bounds]);

  const iranPath = useMemo(() => polygonToPath(IRAN_BORDER, project), [project]);
  const caspianPath = useMemo(() => polygonToPath(CASPIAN_SEA, project), [project]);
  const gulfPath = useMemo(() => polygonToPath(PERSIAN_GULF, project), [project]);
  const baluchestanPath = useMemo(() => polygonToPath(BALUCHESTAN_REGION, project), [project]);

  const selectedCity: GeoCityNode | null = useMemo(() => {
    if (!selectedCityId) return null;
    return migration.cityNodes.find((n) => n.id === selectedCityId) ?? null;
  }, [migration.cityNodes, selectedCityId]);

  const maxNodeCount = useMemo(() => {
    let max = 1;
    for (const n of visibleNodes) {
      const c =
        dataMode === 'birth'
          ? n.bornCount
          : dataMode === 'residence'
            ? n.residenceCount
            : n.totalPeople;
      if (c > max) max = c;
    }
    return max;
  }, [visibleNodes, dataMode]);

  // Subtle lat/lng grid lines
  const gridLines = useMemo(() => {
    const lats: number[] = [];
    const lngs: number[] = [];
    const latStep = bounds.maxLat - bounds.minLat > 24 ? 10 : 4;
    const lngStep = bounds.maxLng - bounds.minLng > 30 ? 10 : 4;
    for (
      let lat = Math.ceil(bounds.minLat / latStep) * latStep;
      lat <= bounds.maxLat;
      lat += latStep
    ) {
      lats.push(lat);
    }
    for (
      let lng = Math.ceil(bounds.minLng / lngStep) * lngStep;
      lng <= bounds.maxLng;
      lng += lngStep
    ) {
      lngs.push(lng);
    }
    return { lats, lngs };
  }, [bounds]);

  const getPinCount = (node: GeoCityNode): number => {
    if (dataMode === 'birth') return node.bornCount;
    if (dataMode === 'residence') return node.residenceCount;
    return node.totalPeople;
  };

  const getPinRadius = (count: number): number => {
    if (maxNodeCount <= 1) return 10;
    const ratio = Math.sqrt(count / maxNodeCount);
    return 7.5 + ratio * 11;
  };

  const getPinFill = (node: GeoCityNode): string => {
    if (dataMode === 'birth') return '#059669'; // Emerald
    if (dataMode === 'residence') return '#2563eb'; // Blue
    if (node.bornCount > 0 && node.residenceCount === 0) return '#059669';
    if (node.residenceCount > 0 && node.bornCount === 0) return '#2563eb';
    return node.bornCount >= node.residenceCount ? '#0d9488' : '#3b82f6';
  };

  const hasAnyPlaceData =
    migration.cityNodes.some((n) => n.totalPeople > 0) || migration.unmappedPlaces.length > 0;

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
            <span>اعضای مکان‌یابی‌شده</span>
            <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-emerald-950 dark:text-ivory-100">
            {toPersianDigits(migration.stats.totalMappedPeople)}
            <span className="text-xs font-bold text-stone-400 mr-1">
              از {toPersianDigits(migration.stats.totalPeople)}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
            <span>شهرهای خاندان</span>
            <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-emerald-950 dark:text-ivory-100">
            {toPersianDigits(migration.stats.uniqueCitiesCount)}
            <span className="text-xs font-bold text-stone-400 mr-1">شهر</span>
          </div>
        </div>

        <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
            <span>مسیرهای مهاجرت</span>
            <Navigation className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-1.5 text-2xl font-black text-emerald-950 dark:text-ivory-100">
            {toPersianDigits(migration.stats.migrationFlowsCount)}
            <span className="text-xs font-bold text-stone-400 mr-1">مسیر</span>
          </div>
        </div>

        <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500 dark:text-stone-400">
            <span>خاستگاه اصلی</span>
            <Home className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-1.5 text-base sm:text-lg font-black text-emerald-950 dark:text-ivory-100 truncate">
            {migration.stats.topOriginCity ? (
              <>
                {migration.stats.topOriginCity.name}
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mr-1.5">
                  ({toPersianDigits(migration.stats.topOriginCity.count)})
                </span>
              </>
            ) : migration.stats.topResidenceCity ? (
              migration.stats.topResidenceCity.name
            ) : (
              <span className="text-stone-400 text-sm">ثبت نشده</span>
            )}
          </div>
        </div>
      </div>

      {/* Filter & Camera Controls */}
      <div className="rounded-2xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-3.5 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          {/* Data Mode Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'همه' },
                { id: 'birth', label: 'زادگاه‌ها' },
                { id: 'residence', label: 'محل سکونت فعلی' },
                { id: 'flows', label: 'مسیرهای مهاجرت' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDataMode(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  dataMode === opt.id
                    ? 'bg-emerald-800 text-white shadow-sm'
                    : 'bg-ivory-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-ivory-200 dark:hover:bg-stone-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Camera Framing Toggle */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-stone-400 flex items-center gap-1 ml-1">
              <Globe2 className="w-3.5 h-3.5" />
              کادر نقشه:
            </span>
            {(
              [
                { id: 'iran', label: 'نمای ایران' },
                { id: 'family', label: 'تمرکز روی خاندان' },
                { id: 'world', label: 'نمای منطقه و جهان' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => setCameraOverride(cam.id)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                  cameraMode === cam.id
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border-teal-400 dark:border-teal-700'
                    : 'bg-transparent text-stone-500 dark:text-stone-400 border-ivory-300 dark:border-stone-700 hover:bg-ivory-100 dark:hover:bg-stone-800'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>

        {/* Generation, Clan & Flow Animation Controls */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-ivory-200 dark:border-stone-800">
          <div className="flex items-center gap-1.5 text-xs font-bold text-stone-500 dark:text-stone-400">
            <Filter className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>فیلتر:</span>
          </div>

          <select
            aria-label="فیلتر بر اساس نسل"
            value={generationFilter === 'all' ? 'all' : String(generationFilter)}
            onChange={(e) =>
              setGenerationFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
            }
            className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-ivory-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 border border-ivory-300 dark:border-stone-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">همه نسل‌ها</option>
            {migration.availableGenerations.map((g) => (
              <option key={g} value={String(g)}>
                {generationLabel(g - 1)}
              </option>
            ))}
          </select>

          {migration.availableClans.length > 0 && (
            <select
              aria-label="فیلتر بر اساس طایفه"
              value={clanFilter}
              onChange={(e) => setClanFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-ivory-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200 border border-ivory-300 dark:border-stone-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">همه طایفه‌ها</option>
              {migration.availableClans.map((clan) => (
                <option key={clan} value={clan}>
                  طایفه {clan}
                </option>
              ))}
            </select>
          )}

          {visibleFlows.length > 0 && (
            <button
              type="button"
              onClick={() => setAnimateFlows((prev) => !prev)}
              className={`mr-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                animateFlows
                  ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                  : 'bg-ivory-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 border-ivory-300 dark:border-stone-700'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{animateFlows ? 'حرکت مسیرها روشن' : 'حرکت مسیرها خاموش'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Interactive Offline SVG Map Card */}
      {!hasAnyPlaceData ? (
        <div className="rounded-3xl border border-ivory-300 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center space-y-2.5">
          <MapIcon className="w-10 h-10 text-teal-600/70 mx-auto" />
          <h3 className="text-base font-extrabold text-emerald-950 dark:text-ivory-100">
            هنوز زادگاه یا محل سکونتی ثبت نشده است
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto leading-6">
            با ثبت «محل تولد» یا «محل سکونت» در پروفایل اعضای خاندان، شهرها و مسیرهای مهاجرت نسل‌ها به‌صورت کاملاً آفلاین روی نقشه ایران و جهان نمایش داده می‌شود.
          </p>
        </div>
      ) : (
        <div className="rounded-3xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-ivory-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span className="text-xs sm:text-sm font-extrabold text-emerald-950 dark:text-ivory-100">
                نقشه تعاملی مهاجرت و پراکندگی خاندان
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                ۱۰۰٪ آفلاین
              </span>
            </div>
            <span className="text-[11px] text-stone-500 dark:text-stone-400">
              روی هر شهر ضربه بزنید تا اعضای آن نمایش داده شوند
            </span>
          </div>

          <div className="relative bg-gradient-to-b from-sky-50/70 via-ivory-50 to-emerald-50/40 dark:from-stone-950 dark:via-stone-900 dark:to-emerald-950/30">
            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              className="w-full h-auto block select-none"
              role="img"
              aria-label="نقشه جغرافیایی مهاجرت و شهرهای خاندان"
            >
              <defs>
                <style>
                  {`
                    @keyframes geoFlowDash {
                      from { stroke-dashoffset: 28; }
                      to { stroke-dashoffset: 0; }
                    }
                    .geo-flow-animated {
                      stroke-dasharray: 8 6;
                      animation: geoFlowDash 1.6s linear infinite;
                    }
                  `}
                </style>
                <marker
                  id="arrow-personal"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#d97706" />
                </marker>
                <marker
                  id="arrow-generational"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0d9488" />
                </marker>
                <radialGradient id="iranLandGrad" cx="50%" cy="45%" r="65%">
                  <stop offset="0%" stopColor="#fdfaf2" />
                  <stop offset="100%" stopColor="#efe8d5" />
                </radialGradient>
                <radialGradient id="iranLandGradDark" cx="50%" cy="45%" r="65%">
                  <stop offset="0%" stopColor="#1c2422" />
                  <stop offset="100%" stopColor="#141a18" />
                </radialGradient>
              </defs>

              {/* Graticule grid */}
              <g className="stroke-stone-300/45 dark:stroke-stone-700/40" strokeWidth="0.7" strokeDasharray="3 4">
                {gridLines.lats.map((lat) => {
                  const p1 = project(lat, bounds.minLng);
                  const p2 = project(lat, bounds.maxLng);
                  return (
                    <line
                      key={`lat-${lat}`}
                      x1={0}
                      y1={p1.y}
                      x2={SVG_WIDTH}
                      y2={p2.y}
                    />
                  );
                })}
                {gridLines.lngs.map((lng) => {
                  const p1 = project(bounds.maxLat, lng);
                  const p2 = project(bounds.minLat, lng);
                  return (
                    <line
                      key={`lng-${lng}`}
                      x1={p1.x}
                      y1={0}
                      x2={p2.x}
                      y2={SVG_HEIGHT}
                    />
                  );
                })}
              </g>

              {/* Water bodies: Caspian Sea & Persian Gulf / Oman Sea */}
              <path
                d={caspianPath}
                className="fill-sky-200/70 dark:fill-sky-950/60 stroke-sky-400/50 dark:stroke-sky-800/60"
                strokeWidth="1"
              />
              <path
                d={gulfPath}
                className="fill-sky-200/65 dark:fill-sky-950/55 stroke-sky-400/40 dark:stroke-sky-800/50"
                strokeWidth="1"
              />

              {/* Iran Landmass Outline */}
              <path
                d={iranPath}
                className="fill-[#f8f3e6] dark:fill-[#1a2320] stroke-emerald-700/65 dark:stroke-emerald-500/50"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />

              {/* Subtle Sistan & Baluchestan Regional Accent */}
              <path
                d={baluchestanPath}
                className="fill-emerald-500/[0.08] dark:fill-emerald-400/[0.09] stroke-emerald-600/25 dark:stroke-emerald-400/25"
                strokeWidth="1"
                strokeDasharray="3 3"
              />

              {/* Subtle Water Labels (only in Iran/Family view when within canvas) */}
              {(() => {
                const gulfPt = project(26.1, 52.4);
                const caspianPt = project(38.5, 51.3);
                return (
                  <g className="fill-sky-700/55 dark:fill-sky-400/45 text-[10px] font-bold pointer-events-none">
                    {gulfPt.x > 40 && gulfPt.x < SVG_WIDTH - 40 && gulfPt.y > 20 && gulfPt.y < SVG_HEIGHT - 20 && (
                      <text x={gulfPt.x} y={gulfPt.y} textAnchor="middle">
                        خلیج فارس
                      </text>
                    )}
                    {caspianPt.x > 40 && caspianPt.x < SVG_WIDTH - 40 && caspianPt.y > 20 && caspianPt.y < SVG_HEIGHT - 20 && (
                      <text x={caspianPt.x} y={caspianPt.y} textAnchor="middle">
                        دریای خزر
                      </text>
                    )}
                  </g>
                );
              })()}

              {/* Migration Arcs */}
              <g>
                {visibleFlows.map((flow, idx) => {
                  const p1 = project(flow.fromLat, flow.fromLng);
                  const p2 = project(flow.toLat, flow.toLng);
                  const curveSign = flow.type === 'personal' ? 1 : -1;
                  const d = buildCurvedArcPath(p1.x, p1.y, p2.x, p2.y, curveSign);
                  const isConnected =
                    !selectedCityId ||
                    flow.fromId === selectedCityId ||
                    flow.toId === selectedCityId;
                  const strokeWidth = Math.min(5, 1.7 + Math.log2(flow.count + 1) * 1.15);
                  const strokeColor = flow.type === 'personal' ? '#d97706' : '#0d9488';
                  const markerEnd =
                    flow.type === 'personal'
                      ? 'url(#arrow-personal)'
                      : 'url(#arrow-generational)';

                  return (
                    <g key={flow.id || idx} opacity={isConnected ? 0.92 : 0.2}>
                      {/* Soft under-glow */}
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={strokeWidth + 2.5}
                        strokeOpacity="0.14"
                        strokeLinecap="round"
                      />
                      {/* Main directional arc */}
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                        markerEnd={markerEnd}
                        className={animateFlows ? 'geo-flow-animated' : undefined}
                      />
                    </g>
                  );
                })}
              </g>

              {/* Interactive City Pins */}
              <g>
                {visibleNodes.map((node) => {
                  const { x, y } = project(node.lat, node.lng);
                  const count = getPinCount(node);
                  const radius = getPinRadius(count);
                  const fill = getPinFill(node);
                  const isMultiGen = node.generations.length >= 2;
                  const isSelected = selectedCityId === node.id;

                  return (
                    <g
                      key={node.id}
                      transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`}
                      onClick={() =>
                        setSelectedCityId((prev) => (prev === node.id ? null : node.id))
                      }
                      className="cursor-pointer group"
                      role="button"
                      tabIndex={0}
                      aria-label={`${node.name} — ${toPersianDigits(count)} نفر`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedCityId((prev) => (prev === node.id ? null : node.id));
                        }
                      }}
                    >
                      {/* Selection pulse halo */}
                      {isSelected && (
                        <circle
                          r={radius + 8}
                          fill={fill}
                          fillOpacity="0.18"
                          stroke={fill}
                          strokeWidth="1.8"
                          strokeDasharray="3 2"
                        />
                      )}

                      {/* Multi-generation gold ring */}
                      {isMultiGen && (
                        <circle
                          r={radius + 3}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="2.4"
                        />
                      )}

                      {/* Main pin circle */}
                      <circle
                        r={radius}
                        fill={fill}
                        stroke="#ffffff"
                        strokeWidth="2"
                      />

                      {/* Persian-digit count inside pin */}
                      <text
                        y={3.5}
                        textAnchor="middle"
                        className="fill-white font-black pointer-events-none"
                        style={{ fontSize: radius >= 12 ? '11px' : '9.5px' }}
                      >
                        {toPersianDigits(count)}
                      </text>

                      {/* Crisp Persian city name label */}
                      <text
                        y={radius + 14}
                        textAnchor="middle"
                        className="fill-stone-900 dark:fill-stone-100 font-extrabold pointer-events-none"
                        style={{
                          fontSize: isSelected ? '12.5px' : '11px',
                          paintOrder: 'stroke',
                          stroke: 'rgba(255,255,255,0.88)',
                          strokeWidth: 3.2,
                          strokeLinejoin: 'round',
                        }}
                      >
                        {node.name}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Compass Rose (top-left) */}
              <g transform="translate(36, 36)" className="pointer-events-none opacity-80">
                <circle
                  r="18"
                  className="fill-white/80 dark:fill-stone-900/80 stroke-emerald-700/40 dark:stroke-emerald-400/40"
                  strokeWidth="1"
                />
                <path d="M 0 -13 L 3.5 -2 L 0 -5 L -3.5 -2 Z" fill="#059669" />
                <path d="M 0 13 L 3.5 2 L 0 5 L -3.5 2 Z" fill="#94a3b8" />
                <text
                  y="-19"
                  textAnchor="middle"
                  className="fill-emerald-800 dark:fill-emerald-300 text-[9px] font-black"
                >
                  ش
                </text>
              </g>
            </svg>

            {/* Compact Legend Footer */}
            <div className="px-4 py-2.5 bg-white/90 dark:bg-stone-900/90 border-t border-ivory-200 dark:border-stone-800 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-bold text-stone-600 dark:text-stone-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-600 border border-white shadow-sm" />
                زادگاه
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-blue-600 border border-white shadow-sm" />
                محل سکونت
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-full bg-teal-600 ring-2 ring-amber-400" />
                چندنسلی
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-5 h-0.5 bg-amber-600 rounded-full" />
                مهاجرت فردی (زادگاه ← سکونت)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-5 h-0.5 bg-teal-600 rounded-full" />
                مهاجرت بین‌نسلی (والد ← فرزند)
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Selected City Drawer / Panel */}
      {selectedCity && (
        <div className="rounded-3xl border-2 border-emerald-500/40 dark:border-emerald-700/60 bg-white dark:bg-stone-900 p-4 sm:p-5 shadow-md space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-emerald-950 dark:text-ivory-100 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{selectedCity.name}</span>
                </h3>
                {selectedCity.province && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-ivory-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                    {selectedCity.province}
                  </span>
                )}
                {selectedCity.generations.length >= 2 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    کانون {toPersianDigits(selectedCity.generations.length)} نسل
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-stone-500 dark:text-stone-400">
                <span>کل اعضا: {toPersianDigits(selectedCity.totalPeople)} نفر</span>
                <span>•</span>
                <span className="text-emerald-700 dark:text-emerald-400">
                  زادگاه: {toPersianDigits(selectedCity.bornCount)} نفر
                </span>
                <span>•</span>
                <span className="text-blue-700 dark:text-blue-400">
                  سکونت فعلی: {toPersianDigits(selectedCity.residenceCount)} نفر
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedCityId(null)}
              className="p-1.5 rounded-xl bg-ivory-100 dark:bg-stone-800 text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 transition"
              aria-label="بستن جزئیات شهر"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pl-1">
            {selectedCity.people.map((person) => {
              const isBornHere = selectedCity.bornPeople.some((p) => p.id === person.id);
              const isResidingHere = selectedCity.residencePeople.some((p) => p.id === person.id);
              const gen = migration.personGenerations[person.id] ?? 1;
              const editable = canEditPerson ? canEditPerson(person.id) : true;

              return (
                <div
                  key={person.id}
                  className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border border-ivory-200 dark:border-stone-800 bg-ivory-50/70 dark:bg-stone-950/60"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {person.photo ? (
                      <img
                        src={person.photo}
                        alt={person.fullName}
                        className="w-9 h-9 rounded-full object-cover border border-ivory-300 dark:border-stone-700 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-black text-xs flex items-center justify-center shrink-0">
                        {getInitials(person.fullName)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                        {person.fullName}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 mt-0.5">
                        {isBornHere && (
                          <span className="px-1.5 py-0.2 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
                            زادگاه
                          </span>
                        )}
                        {isResidingHere && (
                          <span className="px-1.5 py-0.2 rounded-md text-[10px] font-bold bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300">
                            سکونت
                          </span>
                        )}
                        <span className="px-1.5 py-0.2 rounded-md text-[10px] font-bold bg-stone-200/70 dark:bg-stone-800 text-stone-600 dark:text-stone-400">
                          {generationLabel(gen - 1)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onJumpToTree(person.id)}
                      className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition"
                      title="مشاهده روی درخت"
                    >
                      <GitFork className="w-3.5 h-3.5" />
                    </button>
                    {editable && (
                      <button
                        type="button"
                        onClick={() => onEditPerson(person)}
                        className="p-1.5 rounded-lg bg-ivory-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-ivory-300 dark:hover:bg-stone-700 transition"
                        title="ویرایش مشخصات"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Migration Routes List */}
      {migration.migrationFlows.length > 0 && (
        <div className="rounded-3xl border border-ivory-300/90 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-emerald-950 dark:text-ivory-100 flex items-center gap-2">
              <Navigation className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>مسیرهای اصلی مهاجرت خاندان</span>
            </h3>
            <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400">
              {toPersianDigits(migration.migrationFlows.length)} مسیر ثبت‌شده
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {migration.migrationFlows.slice(0, 10).map((flow: GeoMigrationFlow) => (
              <div
                key={flow.id}
                className="rounded-2xl border border-ivory-200 dark:border-stone-800 bg-ivory-50/70 dark:bg-stone-950/50 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-stone-900 dark:text-stone-100">
                    <button
                      type="button"
                      onClick={() => setSelectedCityId(flow.fromId)}
                      className="hover:text-emerald-700 dark:hover:text-emerald-400 transition"
                    >
                      {flow.fromName}
                    </button>
                    <ArrowLeft className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <button
                      type="button"
                      onClick={() => setSelectedCityId(flow.toId)}
                      className="hover:text-emerald-700 dark:hover:text-emerald-400 transition"
                    >
                      {flow.toName}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        flow.type === 'personal'
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                          : 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                      }`}
                    >
                      {flow.type === 'personal' ? 'مهاجرت فردی' : 'بین‌نسلی'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-800 text-white">
                      {toPersianDigits(flow.count)} نفر
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1">
                  {flow.people.slice(0, 6).map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => onJumpToTree(person.id)}
                      className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-white dark:bg-stone-900 border border-ivory-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:border-emerald-500 transition"
                    >
                      {person.fullName}
                    </button>
                  ))}
                  {flow.people.length > 6 && (
                    <span className="px-2 py-0.5 text-[11px] font-bold text-stone-400">
                      +{toPersianDigits(flow.people.length - 6)} نفر دیگر
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unmapped Custom Places Card (never silently drop any town/village) */}
      {migration.unmappedPlaces.length > 0 && (
        <div className="rounded-3xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">
                سایر روستاها و مکان‌های ثبت‌شده (خارج از فهرست مختصات نقشه)
              </h3>
            </div>
            <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
              {toPersianDigits(migration.unmappedPlaces.length)} مکان
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {migration.unmappedPlaces.map((place) => (
              <div
                key={place.name}
                className="rounded-2xl border border-amber-200/70 dark:border-amber-900/50 bg-white dark:bg-stone-900 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-stone-900 dark:text-stone-100 truncate">
                    {place.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 shrink-0">
                    {toPersianDigits(place.count)} نفر
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {place.people.slice(0, 5).map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => onJumpToTree(person.id)}
                      className="px-2 py-0.5 rounded-lg text-[11px] font-bold bg-ivory-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition"
                    >
                      {person.fullName}
                    </button>
                  ))}
                  {place.people.length > 5 && (
                    <span className="text-[11px] text-stone-400 font-bold">
                      +{toPersianDigits(place.people.length - 5)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
