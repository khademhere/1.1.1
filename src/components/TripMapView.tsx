import * as d3 from 'd3';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  BedDouble,
  CarFront,
  Compass,
  Map as MapIcon,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Route,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Friend,
  TripMilestone,
} from '../types/trip';
import {
  formatMilestoneTimeRange,
  getMilestoneCityKey,
  hasMilestoneCoordinates,
} from '../utils/itinerary';
import { formatMinorUnits } from '../utils/currency';
import {
  computeCityTotals,
  estimateTotalRouteKm,
  formatExpenseLocationBadge,
  getExpenseCityKey,
  getExpenseCityLabel,
  getPinnedExpenses,
  hasCoordinates,
  matchesExpenseCity,
} from '../utils/expenseLocation';
import { CATEGORY_LABELS, formatExpensePayersLabel } from '../utils/settlement';

interface TripMapViewProps {
  expenses: Expense[];
  milestones?: TripMilestone[];
  friends: Friend[];
  myFriendId?: string | null;
  currency: CurrencyCode;
  isLocked?: boolean;
  initialCityFilter?: string | null;
  onClearInitialCity?: () => void;
  onEditExpense: (expense: Expense) => void;
  onOpenAddExpense: () => void;
  onFilterCityInLedger?: (cityKey: string) => void;
  onOpenItineraryDay?: (date: string) => void;
}

const CATEGORY_COLORS: Record<
  ExpenseCategory,
  { hex: string; dotClass: string; badgeClass: string }
> = {
  lodging: {
    hex: '#4338ca',
    dotClass: 'bg-indigo-700',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  meals: {
    hex: '#b45309',
    dotClass: 'bg-amber-700',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  transit: {
    hex: '#047857',
    dotClass: 'bg-emerald-700',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  other: {
    hex: '#334155',
    dotClass: 'bg-slate-700',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

const CATEGORY_ICON_MAP: Record<ExpenseCategory, typeof BedDouble> = {
  lodging: BedDouble,
  meals: Utensils,
  transit: CarFront,
  other: Wallet,
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function TripMapView({
  expenses,
  milestones = [],
  friends,
  myFriendId,
  currency,
  isLocked = false,
  initialCityFilter = null,
  onClearInitialCity,
  onEditExpense,
  onOpenAddExpense,
  onFilterCityInLedger,
  onOpenItineraryDay,
}: TripMapViewProps) {
  const isOnline = useOnlineStatus();
  const [cityFilter, setCityFilter] = useState<string | null>(initialCityFilter);
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [layerFilter, setLayerFilter] = useState<'all' | 'receipts' | 'itinerary'>('all');
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null);
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<'tiles' | 'route'>('tiles');
  const [tileWarning, setTileWarning] = useState(false);
  const [mapZoom, setMapZoom] = useState(6);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const tileErrorCountRef = useRef(0);
  const lastFitSignatureRef = useRef('');

  useEffect(() => {
    if (initialCityFilter) {
      setCityFilter(initialCityFilter);
      onClearInitialCity?.();
    }
  }, [initialCityFilter, onClearInitialCity]);

  const friendMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of friends) {
      map.set(f.id, f.name);
    }
    return map;
  }, [friends]);

  const tripExpenses = useMemo(
    () => expenses.filter((e) => !e.isSettlement),
    [expenses],
  );

  const categoryScoped = useMemo(() => {
    if (categoryFilter === 'all') return tripExpenses;
    return tripExpenses.filter((e) => e.category === categoryFilter);
  }, [tripExpenses, categoryFilter]);

  const cityTotals = useMemo(
    () => computeCityTotals(categoryScoped),
    [categoryScoped],
  );

  const maxCityTotalMinor = useMemo(
    () => cityTotals.reduce((max, c) => Math.max(max, c.totalMinor), 0),
    [cityTotals],
  );

  const visibleExpenses = useMemo(
    () => categoryScoped.filter((e) => matchesExpenseCity(e, cityFilter)),
    [categoryScoped, cityFilter],
  );

  const pinnedExpenses = useMemo(
    () => getPinnedExpenses(visibleExpenses),
    [visibleExpenses],
  );

  const unpinnedExpenses = useMemo(
    () =>
      visibleExpenses
        .filter((e) => !hasCoordinates(e))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [visibleExpenses],
  );

  const routeDistanceKm = useMemo(
    () => estimateTotalRouteKm(pinnedExpenses),
    [pinnedExpenses],
  );

  const totalPinnedSpendMinor = useMemo(
    () => pinnedExpenses.reduce((sum, e) => sum + e.amountMinor, 0),
    [pinnedExpenses],
  );

  const pinnedMilestones = useMemo(() => {
    if (layerFilter === 'receipts') return [];
    return milestones
      .filter(hasMilestoneCoordinates)
      .filter((ms) => !cityFilter || getMilestoneCityKey(ms) === cityFilter.toLowerCase())
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
  }, [milestones, layerFilter, cityFilter]);

  const effectivePinnedExpenses = useMemo(
    () => (layerFilter === 'itinerary' ? [] : pinnedExpenses),
    [layerFilter, pinnedExpenses],
  );

  const selectedExpense = useMemo(() => {
    if (!selectedExpenseId) return null;
    return visibleExpenses.find((e) => e.id === selectedExpenseId) ?? null;
  }, [selectedExpenseId, visibleExpenses]);

  const selectedMilestone = useMemo(() => {
    if (!selectedMilestoneId) return null;
    return pinnedMilestones.find((m) => m.id === selectedMilestoneId) ?? null;
  }, [selectedMilestoneId, pinnedMilestones]);

  const activeCitySummary = useMemo(() => {
    if (!cityFilter) return null;
    return cityTotals.find((c) => c.key === cityFilter.toLowerCase()) ?? null;
  }, [cityFilter, cityTotals]);

  useEffect(() => {
    if (cityFilter && !cityTotals.some((c) => c.key === cityFilter.toLowerCase())) {
      setCityFilter(null);
    }
  }, [cityFilter, cityTotals]);

  useEffect(() => {
    if (selectedExpenseId && !visibleExpenses.some((e) => e.id === selectedExpenseId)) {
      setSelectedExpenseId(null);
    }
  }, [selectedExpenseId, visibleExpenses]);

  const effectiveMode = !isOnline ? 'route' : mapMode;

  // Mount and tear down Leaflet map cleanly
  useEffect(() => {
    if (effectiveMode !== 'tiles' || !mapContainerRef.current) return;

    tileErrorCountRef.current = 0;
    setTileWarning(false);
    lastFitSignatureRef.current = '';

    const map = L.map(mapContainerRef.current, {
      center: [35.05, 136.5],
      zoom: 6,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    const tileLayer = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
        maxZoom: 19,
      },
    );

    tileLayer.on('tileerror', () => {
      tileErrorCountRef.current += 1;
      if (tileErrorCountRef.current >= 4) {
        setTileWarning(true);
      }
    });

    tileLayer.addTo(map);
    const layerGroup = L.layerGroup().addTo(map);

    const handleZoomEnd = () => {
      setMapZoom(map.getZoom());
    };
    map.on('zoomend', handleZoomEnd);
    setMapZoom(map.getZoom());

    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(mapContainerRef.current);

    return () => {
      ro.disconnect();
      map.off('zoomend', handleZoomEnd);
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, [effectiveMode]);

  // Fit bounds only when the visible set of pinned items changes (not on selection or zoom)
  useEffect(() => {
    if (effectiveMode !== 'tiles') return;
    const map = mapInstanceRef.current;
    if (!map || (effectivePinnedExpenses.length === 0 && pinnedMilestones.length === 0)) return;

    const signature = [
      ...effectivePinnedExpenses.map(
        (e) => `e:${e.id}:${e.location.lat.toFixed(4)},${e.location.lng.toFixed(4)}`,
      ),
      ...pinnedMilestones.map(
        (m) => `m:${m.id}:${m.lat.toFixed(4)},${m.lng.toFixed(4)}`,
      ),
    ].join('|');
    if (lastFitSignatureRef.current === signature) return;
    lastFitSignatureRef.current = signature;

    const bounds: L.LatLngExpression[] = [
      ...effectivePinnedExpenses.map((e) => [e.location.lat, e.location.lng] as L.LatLngExpression),
      ...pinnedMilestones.map((m) => [m.lat, m.lng] as L.LatLngExpression),
    ];

    if (bounds.length === 1) {
      map.setView(bounds[0], 13, { animate: false });
    } else {
      map.fitBounds(L.latLngBounds(bounds), {
        padding: [56, 56],
        maxZoom: 14,
        animate: false,
      });
    }
    setMapZoom(map.getZoom());
  }, [effectiveMode, effectivePinnedExpenses, pinnedMilestones]);

  // Sync markers (with zoom-aware city grouping/clustering) and itinerary stops
  useEffect(() => {
    if (effectiveMode !== 'tiles') return;
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (effectivePinnedExpenses.length === 0 && pinnedMilestones.length === 0) return;

    // Subtle chronological trip route polyline (receipts when shown, else itinerary)
    const routeSource =
      effectivePinnedExpenses.length >= 2
        ? effectivePinnedExpenses.map((e) => [e.location.lat, e.location.lng] as L.LatLngExpression)
        : pinnedMilestones.length >= 2
          ? pinnedMilestones.map((m) => [m.lat, m.lng] as L.LatLngExpression)
          : [];
    if (routeSource.length >= 2) {
      L.polyline(routeSource, {
        color: layerFilter === 'itinerary' ? '#4f46e5' : '#1d4ed8',
        weight: 2,
        opacity: 0.45,
        dashArray: '6 7',
      }).addTo(layer);
    }

    type PinnedExpense = (typeof effectivePinnedExpenses)[number];
    interface PinCluster {
      items: PinnedExpense[];
      centerLat: number;
      centerLng: number;
      centerPt: L.Point;
    }

    const clusters: PinCluster[] = [];
    const clusterThresholdPx = mapZoom >= 14 ? 0 : 78;

    for (const exp of effectivePinnedExpenses) {
      const pt = map.project(L.latLng(exp.location.lat, exp.location.lng), mapZoom);
      let targetCluster: PinCluster | null = null;
      if (clusterThresholdPx > 0) {
        for (const c of clusters) {
          if (c.centerPt.distanceTo(pt) < clusterThresholdPx) {
            targetCluster = c;
            break;
          }
        }
      }
      if (targetCluster) {
        targetCluster.items.push(exp);
        const n = targetCluster.items.length;
        targetCluster.centerLat =
          targetCluster.items.reduce((sum, i) => sum + i.location.lat, 0) / n;
        targetCluster.centerLng =
          targetCluster.items.reduce((sum, i) => sum + i.location.lng, 0) / n;
        targetCluster.centerPt = map.project(
          L.latLng(targetCluster.centerLat, targetCluster.centerLng),
          mapZoom,
        );
      } else {
        clusters.push({
          items: [exp],
          centerLat: exp.location.lat,
          centerLng: exp.location.lng,
          centerPt: pt,
        });
      }
    }

    // Fan out single pins slightly when zoomed in closely and coordinates still collide
    const placedPts: L.Point[] = [];

    for (const cluster of clusters) {
      if (cluster.items.length === 1) {
        const exp = cluster.items[0];
        let drawLatLng = L.latLng(exp.location.lat, exp.location.lng);
        const basePt = map.project(drawLatLng, mapZoom);
        const collisions = placedPts.filter((p) => p.distanceTo(basePt) < 42).length;
        if (collisions > 0) {
          const angle = ((collisions - 1) * (Math.PI * 2)) / 5 - Math.PI / 2;
          const radius = 36 + Math.floor(collisions / 5) * 20;
          const offsetPt = L.point(
            basePt.x + Math.cos(angle) * radius,
            basePt.y + Math.sin(angle) * radius,
          );
          drawLatLng = map.unproject(offsetPt, mapZoom);
          placedPts.push(offsetPt);
        } else {
          placedPts.push(basePt);
        }

        const isSelected = exp.id === selectedExpenseId;
        const color = CATEGORY_COLORS[exp.category].hex;
        const amountLabel = escapeHtml(formatMinorUnits(exp.amountMinor, currency));
        const safeTitle = escapeHtml(
          `${exp.description} — ${formatMinorUnits(exp.amountMinor, currency)}`,
        );

        const icon = L.divIcon({
          className: 'wayfare-map-pin-wrapper',
          html: `<button type="button" aria-label="${safeTitle}" style="transform:translate(-50%,-100%);display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:8px;border:${isSelected ? '2px solid #0f172a' : '1.5px solid #ffffff'};background:${isSelected ? '#0f172a' : color};color:#ffffff;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;font-weight:700;line-height:1;white-space:nowrap;box-shadow:${isSelected ? '0 8px 20px rgba(15,23,42,0.35)' : '0 4px 12px rgba(15,23,42,0.22)'};cursor:pointer;"><span>${amountLabel}</span></button>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const marker = L.marker(drawLatLng, {
          icon,
          zIndexOffset: isSelected ? 1000 : 100,
        });

        marker.on('click', () => {
          setSelectedMilestoneId(null);
          setSelectedExpenseId(exp.id);
        });

        marker.addTo(layer);
      } else {
        const totalMinor = cluster.items.reduce((sum, i) => sum + i.amountMinor, 0);
        const cityKeys = new Set(
          cluster.items.map((i) => getExpenseCityKey(i.location) ?? i.location.label.toLowerCase()),
        );
        const primaryCityLabel =
          cityKeys.size === 1 ? getExpenseCityLabel(cluster.items[0].location) : null;
        const containsSelected = cluster.items.some((i) => i.id === selectedExpenseId);

        const badgeTitle = primaryCityLabel ?? `${cluster.items.length} stops`;
        const totalText = formatMinorUnits(totalMinor, currency);
        const safeLabel = escapeHtml(
          `${badgeTitle}, ${cluster.items.length} receipts totaling ${totalText}. Click to zoom in.`,
        );

        const icon = L.divIcon({
          className: 'wayfare-map-pin-wrapper',
          html: `<button type="button" aria-label="${safeLabel}" style="transform:translate(-50%,-100%);display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:10px;border:${containsSelected ? '2px solid #0f172a' : '1.5px solid #ffffff'};background:${containsSelected ? '#0f172a' : '#1e3a8a'};color:#ffffff;font-family:ui-sans-serif,system-ui,sans-serif;font-size:11px;font-weight:700;line-height:1;white-space:nowrap;box-shadow:0 6px 18px rgba(15,23,42,0.28);cursor:pointer;"><span>${escapeHtml(badgeTitle)}</span><span style="opacity:0.6;">·</span><span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${escapeHtml(totalText)}</span><span style="display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;padding:0 4px;border-radius:999px;background:rgba(255,255,255,0.2);font-size:10px;">${cluster.items.length}</span></button>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const marker = L.marker([cluster.centerLat, cluster.centerLng], {
          icon,
          zIndexOffset: containsSelected ? 900 : 250,
        });

        marker.on('click', () => {
          const clusterBounds = L.latLngBounds(
            cluster.items.map((i) => [i.location.lat, i.location.lng] as L.LatLngExpression),
          );
          if (clusterBounds.getNorthEast().distanceTo(clusterBounds.getSouthWest()) < 120) {
            map.setView([cluster.centerLat, cluster.centerLng], 15, { animate: true });
          } else {
            map.fitBounds(clusterBounds, {
              padding: [64, 64],
              maxZoom: 15,
              animate: true,
            });
          }
        });

        marker.addTo(layer);
      }
    }

    // Render pinned itinerary stops as distinct outlined indigo badges
    if (pinnedMilestones.length > 0 && (layerFilter === 'itinerary' || mapZoom >= 10)) {
      pinnedMilestones.forEach((ms, idx) => {
        const basePt = map.project(L.latLng(ms.lat, ms.lng), mapZoom);
        const offsetY = layerFilter === 'all' ? 28 : 0;
        const collisions = placedPts.filter((p) => p.distanceTo(basePt) < 42).length;
        const drawPt =
          collisions > 0
            ? L.point(
                basePt.x + Math.cos(idx * 1.4) * 34,
                basePt.y + offsetY + Math.sin(idx * 1.4) * 20,
              )
            : L.point(basePt.x, basePt.y + offsetY);
        const drawLatLng = map.unproject(drawPt, mapZoom);
        placedPts.push(drawPt);

        const isSelected = ms.id === selectedMilestoneId;
        const shortTitle =
          ms.title.length > 20 ? `${ms.title.slice(0, 19)}…` : ms.title;
        const label = escapeHtml(shortTitle);
        const timePart = ms.time ? `${escapeHtml(ms.time)} ` : '';
        const safeAria = escapeHtml(
          `Planned stop: ${ms.title} on ${ms.date}${ms.time ? ` at ${ms.time}` : ''}`,
        );

        const icon = L.divIcon({
          className: 'wayfare-map-pin-wrapper',
          html: `<button type="button" aria-label="${safeAria}" style="transform:translate(-50%,-100%);display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:8px;border:${isSelected ? '2px solid #0f172a' : '1.5px dashed #4338ca'};background:${isSelected ? '#312e81' : '#ffffff'};color:${isSelected ? '#ffffff' : '#312e81'};font-family:ui-sans-serif,system-ui,sans-serif;font-size:10.5px;font-weight:700;line-height:1.1;white-space:nowrap;box-shadow:0 4px 10px rgba(15,23,42,0.18);cursor:pointer;"><span>${timePart}${label}</span></button>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });

        const marker = L.marker(drawLatLng, {
          icon,
          zIndexOffset: isSelected ? 1050 : 180,
        });

        marker.on('click', () => {
          setSelectedExpenseId(null);
          setSelectedMilestoneId(ms.id);
        });

        marker.addTo(layer);
      });
    }
  }, [
    effectiveMode,
    effectivePinnedExpenses,
    pinnedMilestones,
    layerFilter,
    selectedExpenseId,
    selectedMilestoneId,
    currency,
    mapZoom,
  ]);

  // Pure SVG/D3 fallback route diagram (offline-friendly, zero external requests)
  const routePlot = useMemo(() => {
    const width = 760;
    const height = 380;
    const padX = 112;
    const padY = 78;
    if (pinnedExpenses.length === 0) return null;

    const uniqueCities = new Set(
      pinnedExpenses.map((e) => getExpenseCityKey(e.location) ?? e.location.label.toLowerCase()),
    );
    const shouldGroupByCity = !cityFilter && uniqueCities.size >= 2;

    if (shouldGroupByCity) {
      interface CityStopGroup {
        key: string;
        label: string;
        lat: number;
        lng: number;
        totalMinor: number;
        count: number;
        stepNumbers: number[];
        expenseIds: string[];
        primaryCategory: ExpenseCategory;
      }

      const byKey = new Map<string, CityStopGroup>();
      const order: CityStopGroup[] = [];

      pinnedExpenses.forEach((exp, idx) => {
        const key = getExpenseCityKey(exp.location) ?? exp.location.label.toLowerCase();
        const label = getExpenseCityLabel(exp.location) ?? exp.location.label;
        const existing = byKey.get(key);
        const group: CityStopGroup = existing ?? {
          key,
          label,
          lat: 0,
          lng: 0,
          totalMinor: 0,
          count: 0,
          stepNumbers: [],
          expenseIds: [],
          primaryCategory: exp.category,
        };
        if (!existing) {
          byKey.set(key, group);
          order.push(group);
        }
        group.count += 1;
        group.totalMinor += exp.amountMinor;
        group.lat += exp.location.lat;
        group.lng += exp.location.lng;
        group.stepNumbers.push(idx + 1);
        group.expenseIds.push(exp.id);
      });

      const cityNodes = order.map((g) => ({
        ...g,
        lat: g.lat / g.count,
        lng: g.lng / g.count,
      }));

      const lngs = cityNodes.map((n) => n.lng);
      const lats = cityNodes.map((n) => n.lat);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const spanLng = Math.max(0.08, maxLng - minLng);
      const spanLat = Math.max(0.08, maxLat - minLat);

      const xScale = d3
        .scaleLinear()
        .domain([minLng - spanLng * 0.14, maxLng + spanLng * 0.14])
        .range([padX, width - padX]);

      const yScale = d3
        .scaleLinear()
        .domain([minLat - spanLat * 0.18, maxLat + spanLat * 0.18])
        .range([height - padY, padY]);

      const nodes = cityNodes.map((g, i) => ({
        kind: 'city' as const,
        key: g.key,
        label: g.label,
        totalMinor: g.totalMinor,
        count: g.count,
        stepLabel: g.stepNumbers.length === 1 ? `${g.stepNumbers[0]}` : `${g.count}`,
        stepsSummary: g.stepNumbers.join(', '),
        expenseIds: g.expenseIds,
        color: g.count > 1 ? '#1e3a8a' : CATEGORY_COLORS[g.primaryCategory].hex,
        x: xScale(g.lng),
        y: yScale(g.lat),
        orderIndex: i,
      }));

      // Guarantee generous spacing between city hub labels
      for (let pass = 0; pass < 4; pass += 1) {
        for (let i = 0; i < nodes.length; i += 1) {
          for (let j = i + 1; j < nodes.length; j += 1) {
            const dx = nodes[j].x - nodes[i].x;
            const dy = nodes[j].y - nodes[i].y;
            const dist = Math.hypot(dx, dy);
            if (dist < 118) {
              const push = (118 - dist) / 2;
              const ux = dist > 0.01 ? dx / dist : 1;
              const uy = dist > 0.01 ? dy / dist : 0;
              nodes[i].x = Math.min(width - padX, Math.max(padX, nodes[i].x - ux * push));
              nodes[i].y = Math.min(height - padY, Math.max(padY, nodes[i].y - uy * push));
              nodes[j].x = Math.min(width - padX, Math.max(padX, nodes[j].x + ux * push));
              nodes[j].y = Math.min(height - padY, Math.max(padY, nodes[j].y + uy * push));
            }
          }
        }
      }

      // Chronological route connects each expense's city hub in sequence
      const sequencePts = pinnedExpenses
        .map((exp) => {
          const key = getExpenseCityKey(exp.location) ?? exp.location.label.toLowerCase();
          return nodes.find((n) => n.key === key);
        })
        .filter((n): n is (typeof nodes)[number] => Boolean(n));

      const linePath = d3
        .line<{ x: number; y: number }>()
        .x((d) => d.x)
        .y((d) => d.y)(sequencePts);

      return {
        mode: 'city' as const,
        width,
        height,
        nodes,
        linePath: linePath ?? '',
      };
    }

    // Individual stop plot (single city or single expense)
    const lngs = pinnedExpenses.map((e) => e.location.lng);
    const lats = pinnedExpenses.map((e) => e.location.lat);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);

    const spanLng = Math.max(0.02, maxLng - minLng);
    const spanLat = Math.max(0.02, maxLat - minLat);

    const xScale = d3
      .scaleLinear()
      .domain([minLng - spanLng * 0.16, maxLng + spanLng * 0.16])
      .range([padX, width - padX]);

    const yScale = d3
      .scaleLinear()
      .domain([minLat - spanLat * 0.2, maxLat + spanLat * 0.2])
      .range([height - padY, padY]);

    const nodes = pinnedExpenses.map((exp, idx) => ({
      kind: 'expense' as const,
      exp,
      idx,
      x: xScale(exp.location.lng),
      y: yScale(exp.location.lat),
    }));

    // Enforce wide horizontal/vertical spacing so amount and place labels never collide
    for (let pass = 0; pass < 5; pass += 1) {
      for (let i = 0; i < nodes.length; i += 1) {
        for (let j = i + 1; j < nodes.length; j += 1) {
          const dx = nodes[j].x - nodes[i].x;
          const dy = nodes[j].y - nodes[i].y;
          const minDx = 122;
          const minDy = 66;
          if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
            const angle = ((j - i) * 1.9 + pass * 0.4) % (Math.PI * 2);
            const stepX = (minDx - Math.abs(dx)) * 0.55;
            const stepY = (minDy - Math.abs(dy)) * 0.55;
            const sx = dx === 0 ? Math.sign(Math.cos(angle) || 1) : Math.sign(dx);
            const sy = dy === 0 ? Math.sign(Math.sin(angle) || 1) : Math.sign(dy);
            nodes[i].x = Math.min(width - padX, Math.max(padX, nodes[i].x - sx * stepX));
            nodes[j].x = Math.min(width - padX, Math.max(padX, nodes[j].x + sx * stepX));
            nodes[i].y = Math.min(height - padY, Math.max(padY, nodes[i].y - sy * stepY));
            nodes[j].y = Math.min(height - padY, Math.max(padY, nodes[j].y + sy * stepY));
          }
        }
      }
    }

    const linePath = d3
      .line<{ x: number; y: number }>()
      .x((d) => d.x)
      .y((d) => d.y)(nodes);

    return {
      mode: 'expense' as const,
      width,
      height,
      nodes,
      linePath: linePath ?? '',
    };
  }, [pinnedExpenses, cityFilter]);

  const handleSelectCity = (key: string) => {
    setCityFilter((prev) => (prev === key ? null : key));
  };

  return (
    <section
      id="trip-map"
      data-testid="trip-map-view"
      className="space-y-5"
      aria-label="Trip receipt map"
    >
      {/* Header card with summary stats, category filter, and mode toggle */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Trip Receipt Map
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {pinnedExpenses.length > 0 ? (
                <>
                  <span className="font-medium text-slate-700 tabular-nums">
                    {pinnedExpenses.length}{' '}
                    {pinnedExpenses.length === 1 ? 'pinned receipt' : 'pinned receipts'}
                  </span>{' '}
                  across{' '}
                  <span className="font-medium text-slate-700 tabular-nums">
                    {cityTotals.length}{' '}
                    {cityTotals.length === 1 ? 'city' : 'cities'}
                  </span>
                  {' · '}
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatMinorUnits(totalPinnedSpendMinor, currency)}
                  </span>
                  {routeDistanceKm > 0 && (
                    <>
                      {' · '}
                      <span className="tabular-nums">~{routeDistanceKm} km route</span>
                    </>
                  )}
                </>
              ) : (
                'Save locations when scanning or editing receipts to plot them here.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Map display mode"
              className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs"
            >
              <button
                type="button"
                onClick={() => setMapMode('tiles')}
                disabled={!isOnline}
                aria-pressed={effectiveMode === 'tiles'}
                data-testid="map-mode-tiles"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  effectiveMode === 'tiles'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Street Map</span>
              </button>
              <button
                type="button"
                onClick={() => setMapMode('route')}
                aria-pressed={effectiveMode === 'route'}
                data-testid="map-mode-route"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  effectiveMode === 'route'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Route className="h-3.5 w-3.5" aria-hidden="true" />
                <span>City Route</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenAddExpense}
              disabled={isLocked}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Add Receipt</span>
            </button>
          </div>
        </div>

        {/* Layer Filter + Category Filter + Active City chip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Map pin layer"
              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1"
            >
              {(
                [
                  { id: 'all', label: 'All Pins' },
                  { id: 'receipts', label: 'Receipts' },
                  { id: 'itinerary', label: `Itinerary (${milestones.filter(hasMilestoneCoordinates).length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setLayerFilter(tab.id);
                    if (tab.id === 'itinerary') setSelectedExpenseId(null);
                    if (tab.id === 'receipts') setSelectedMilestoneId(null);
                  }}
                  aria-pressed={layerFilter === tab.id}
                  data-testid={`map-layer-${tab.id}`}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    layerFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {layerFilter !== 'itinerary' && (
              <div
                role="group"
                aria-label="Filter map pins by category"
                className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(['all', 'lodging', 'meals', 'transit', 'other'] as const).map((cat) => {
                  const active = categoryFilter === cat;
                  const label = cat === 'all' ? 'All' : CATEGORY_LABELS[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat !== 'all' && (
                        <span
                          className={`h-2 w-2 rounded-full ${CATEGORY_COLORS[cat].dotClass}`}
                          aria-hidden="true"
                        />
                      )}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {activeCitySummary && (
            <div
              data-testid="map-active-city-bar"
              className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs text-blue-900"
            >
              <MapPin className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
              <span className="font-semibold">{activeCitySummary.label}</span>
              <span className="font-mono tabular-nums text-blue-800">
                {formatMinorUnits(activeCitySummary.totalMinor, currency)}
              </span>
              {onFilterCityInLedger && (
                <button
                  type="button"
                  onClick={() => onFilterCityInLedger(activeCitySummary.key)}
                  className="font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  View in Ledger
                </button>
              )}
              <button
                type="button"
                onClick={() => setCityFilter(null)}
                aria-label={`Clear city filter '${activeCitySummary.label}'`}
                className="text-blue-600 hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Map + City Totals Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Map Canvas Card */}
        <div className="lg:col-span-8 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {effectivePinnedExpenses.length === 0 && pinnedMilestones.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
                <Compass className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
                No pinned receipt coordinates yet
              </h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Scan a receipt with photo or device GPS enabled, or edit any receipt to add a location and see it pinned on the trip map.
              </p>
              {unpinnedExpenses.length > 0 && (
                <button
                  type="button"
                  onClick={() => onEditExpense(unpinnedExpenses[0])}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add location to “{unpinnedExpenses[0].description}”</span>
                </button>
              )}
            </div>
          ) : effectiveMode === 'tiles' ? (
            <div className="relative">
              <div
                ref={mapContainerRef}
                data-testid="leaflet-map-container"
                className="h-[420px] w-full bg-slate-100 z-0 [&_.leaflet-tile-pane]:saturate-[0.82] [&_.leaflet-tile-pane]:brightness-[1.02]"
                aria-label="Interactive receipt map"
              />
              {tileWarning && (
                <div className="flex items-center justify-between gap-2 border-t border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <span>
                    Map tiles couldn&apos;t load. You can switch to the offline City Route view.
                  </span>
                  <button
                    type="button"
                    onClick={() => setMapMode('route')}
                    className="font-semibold text-amber-950 underline shrink-0"
                  >
                    Open City Route
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              data-testid="offline-route-plot"
              className="relative bg-slate-50/70 p-4"
            >
              {!isOnline && (
                <p className="mb-2 text-xs font-medium text-amber-800">
                  Offline view · Showing coordinate route plot without external map tiles.
                </p>
              )}
              {routePlot && (
                <svg
                  viewBox={`0 0 ${routePlot.width} ${routePlot.height}`}
                  className="h-[388px] w-full rounded-lg border border-slate-200 bg-white"
                  role="img"
                  aria-label="Trip spending route plot"
                >
                  {/* Subtle coordinate grid */}
                  {[0.2, 0.4, 0.6, 0.8].map((t) => (
                    <g key={t}>
                      <line
                        x1={routePlot.width * t}
                        y1={16}
                        x2={routePlot.width * t}
                        y2={routePlot.height - 16}
                        stroke="#f1f5f9"
                        strokeWidth={1}
                      />
                      <line
                        x1={16}
                        y1={routePlot.height * t}
                        x2={routePlot.width - 16}
                        y2={routePlot.height * t}
                        stroke="#f1f5f9"
                        strokeWidth={1}
                      />
                    </g>
                  ))}

                  {routePlot.linePath && (
                    <path
                      d={routePlot.linePath}
                      fill="none"
                      stroke="#1d4ed8"
                      strokeOpacity={0.45}
                      strokeWidth={2}
                      strokeDasharray="6 6"
                    />
                  )}

                  {routePlot.mode === 'city'
                    ? routePlot.nodes.map((node) => {
                        const isSelected = Boolean(
                          selectedExpenseId && node.expenseIds.includes(selectedExpenseId),
                        );
                        const labelTop = node.y > routePlot.height * 0.55;
                        const amountY = labelTop ? -22 : 28;
                        const cityY = labelTop ? -38 : 44;
                        return (
                          <g
                            key={node.key}
                            transform={`translate(${node.x}, ${node.y})`}
                            onClick={() => {
                              if (node.count === 1) {
                                setSelectedExpenseId(node.expenseIds[0]);
                              } else {
                                setCityFilter(node.key);
                              }
                            }}
                            className="cursor-pointer"
                            role="button"
                            tabIndex={0}
                            aria-label={`${node.label}: ${node.count} receipts totaling ${formatMinorUnits(node.totalMinor, currency)}. ${node.count > 1 ? 'Click to inspect stops.' : 'Click to view details.'}`}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                if (node.count === 1) {
                                  setSelectedExpenseId(node.expenseIds[0]);
                                } else {
                                  setCityFilter(node.key);
                                }
                              }
                            }}
                          >
                            <circle
                              r={isSelected ? 17 : node.count > 1 ? 15 : 12}
                              fill={isSelected ? '#0f172a' : node.color}
                              stroke="#ffffff"
                              strokeWidth={3}
                            />
                            <text
                              y={4}
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize={11}
                              fontWeight={700}
                            >
                              {node.stepLabel}
                            </text>
                            <text
                              y={cityY}
                              textAnchor="middle"
                              fill="#0f172a"
                              fontSize={12}
                              fontWeight={700}
                            >
                              {node.label}
                            </text>
                            <text
                              y={amountY}
                              textAnchor="middle"
                              fill="#334155"
                              fontSize={11}
                              fontWeight={600}
                            >
                              {formatMinorUnits(node.totalMinor, currency)}
                              {node.count > 1 ? ` · ${node.count} stops` : ''}
                            </text>
                          </g>
                        );
                      })
                    : routePlot.nodes.map(({ exp, idx, x, y }) => {
                        const isSelected = exp.id === selectedExpenseId;
                        const color = CATEGORY_COLORS[exp.category].hex;
                        const shortLabel =
                          exp.location.label.split(',')[0]?.trim() ||
                          formatExpenseLocationBadge(exp.location) ||
                          exp.description;
                        return (
                          <g
                            key={exp.id}
                            transform={`translate(${x}, ${y})`}
                            onClick={() => setSelectedExpenseId(exp.id)}
                            className="cursor-pointer"
                            role="button"
                            tabIndex={0}
                            aria-label={`${exp.description} at ${exp.location.label}, ${formatMinorUnits(exp.amountMinor, currency)}`}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedExpenseId(exp.id);
                              }
                            }}
                          >
                            <circle
                              r={isSelected ? 12 : 9.5}
                              fill={isSelected ? '#0f172a' : color}
                              stroke="#ffffff"
                              strokeWidth={2.5}
                            />
                            <text
                              y={3.5}
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize={9.5}
                              fontWeight={700}
                            >
                              {idx + 1}
                            </text>
                            <text
                              y={-17}
                              textAnchor="middle"
                              fill="#0f172a"
                              fontSize={11}
                              fontWeight={700}
                            >
                              {formatMinorUnits(exp.amountMinor, currency)}
                            </text>
                            <text
                              y={24}
                              textAnchor="middle"
                              fill="#475569"
                              fontSize={10.5}
                            >
                              {shortLabel.length > 18 ? `${shortLabel.slice(0, 17)}…` : shortLabel}
                            </text>
                          </g>
                        );
                      })}
                </svg>
              )}
              {routePlot?.mode === 'city' && (
                <p className="mt-2 text-center text-[11px] text-slate-500">
                  Stops grouped by city for readability · Click a city hub to expand individual receipts.
                </p>
              )}
            </div>
          )}

          {/* Selected Pin Detail Bar */}
          {selectedExpense && (
            <div
              data-testid="map-selected-expense"
              className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700">
                  {(() => {
                    const Icon = CATEGORY_ICON_MAP[selectedExpense.category];
                    return <Icon className="h-4 w-4" aria-hidden="true" />;
                  })()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {selectedExpense.description}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600">
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMinorUnits(selectedExpense.amountMinor, currency)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{CATEGORY_LABELS[selectedExpense.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Paid by{' '}
                      {formatExpensePayersLabel(
                        selectedExpense,
                        friendMap,
                        myFriendId,
                        currency,
                      )}
                    </span>
                    {selectedExpense.location && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 text-blue-700 font-medium">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          <span>{selectedExpense.location.label}</span>
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{selectedExpense.date}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onEditExpense(selectedExpense)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedExpenseId(null)}
                  aria-label="Close selected pin details"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {selectedMilestone && (
            <div
              data-testid="map-selected-milestone"
              className="flex flex-col gap-3 border-t border-indigo-200 bg-indigo-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-indigo-950">
                  {selectedMilestone.title}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-indigo-800">
                  <span>{selectedMilestone.date}</span>
                  {formatMilestoneTimeRange(selectedMilestone) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatMilestoneTimeRange(selectedMilestone)}
                      </span>
                    </>
                  )}
                  {selectedMilestone.location && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{selectedMilestone.location}</span>
                    </>
                  )}
                  {selectedMilestone.plannedAmountMinor && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold tabular-nums">
                        Est. {formatMinorUnits(selectedMilestone.plannedAmountMinor, currency)}
                      </span>
                    </>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onOpenItineraryDay && (
                  <button
                    type="button"
                    onClick={() => onOpenItineraryDay(selectedMilestone.date)}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
                  >
                    View Day Plan
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedMilestoneId(null)}
                  aria-label="Close itinerary stop details"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-indigo-400 hover:bg-indigo-200/50 hover:text-indigo-900"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* City Totals Sidebar */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Navigation className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Spending by City
                </h3>
              </div>
              {cityFilter && (
                <button
                  type="button"
                  onClick={() => setCityFilter(null)}
                  className="text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  Show all
                </button>
              )}
            </div>

            {cityTotals.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                No receipt locations saved yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100" data-testid="map-city-totals">
                {cityTotals.map((city) => {
                  const isActive = cityFilter === city.key;
                  const pct =
                    maxCityTotalMinor > 0
                      ? Math.round((city.totalMinor / maxCityTotalMinor) * 100)
                      : 0;
                  return (
                    <li key={city.key}>
                      <button
                        type="button"
                        onClick={() => handleSelectCity(city.key)}
                        aria-pressed={isActive}
                        data-testid={`city-total-${city.key}`}
                        className={`w-full px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                          isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm font-medium text-slate-900">
                            {city.label}
                            {city.countryCode && (
                              <span className="ml-1 text-xs font-normal text-slate-400">
                                {city.countryCode}
                              </span>
                            )}
                          </span>
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                            {formatMinorUnits(city.totalMinor, currency)}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                          <span>
                            {city.count} {city.count === 1 ? 'receipt' : 'receipts'}
                            {city.pinnedCount < city.count
                              ? ` · ${city.pinnedCount} pinned`
                              : ''}
                          </span>
                          <span>{pct}% of top city</span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isActive ? 'bg-blue-700' : 'bg-slate-400'
                            }`}
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Unpinned receipts list (missing GPS) */}
          {unpinnedExpenses.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3">
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Without Map Coordinates ({unpinnedExpenses.length})
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Edit a receipt to add a location label or coordinates.
                </p>
              </div>
              <ul className="divide-y divide-slate-100">
                {unpinnedExpenses.slice(0, 6).map((exp) => {
                  const cityKey = getExpenseCityKey(exp.location);
                  return (
                    <li
                      key={exp.id}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800">
                          {exp.description}
                        </p>
                        <p className="text-slate-500 tabular-nums">
                          {formatMinorUnits(exp.amountMinor, currency)}
                          {cityKey ? ` · ${exp.location?.label}` : ' · No location'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onEditExpense(exp)}
                        aria-label={`Add location to '${exp.description}'`}
                        className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-blue-700 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        Add pin
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Pinned Receipts Chronological List */}
      {pinnedExpenses.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Pinned Stops ({pinnedExpenses.length})
            </h3>
          </div>
          <ul className="divide-y divide-slate-100">
            {pinnedExpenses.map((exp, idx) => {
              const isSelected = exp.id === selectedExpenseId;
              const colorMeta = CATEGORY_COLORS[exp.category];
              return (
                <li key={exp.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedExpenseId(exp.id)}
                    className={`flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${colorMeta.dotClass}`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {exp.description}
                        </p>
                        <p className="text-xs text-slate-500">
                          {exp.location.label} · {exp.date} · {CATEGORY_LABELS[exp.category]}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                      {formatMinorUnits(exp.amountMinor, currency)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {/* Pinned Itinerary Stops List */}
      {pinnedMilestones.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Planned Itinerary Stops ({pinnedMilestones.length})
            </h3>
            <span className="text-xs text-slate-500">
              Dashed indigo pins on Street Map
            </span>
          </div>
          <ul className="divide-y divide-slate-100" data-testid="map-itinerary-stops">
            {pinnedMilestones.map((ms) => {
              const isSelected = ms.id === selectedMilestoneId;
              const timeRange = formatMilestoneTimeRange(ms);
              return (
                <li
                  key={ms.id}
                  className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors ${
                    isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedExpenseId(null);
                      setSelectedMilestoneId(ms.id);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-dashed border-indigo-600 bg-indigo-50 text-[11px] font-bold text-indigo-800">
                      {ms.date.slice(8)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {ms.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ms.date}
                        {timeRange ? ` · ${timeRange}` : ''}
                        {ms.location ? ` · ${ms.location}` : ''}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    {ms.plannedAmountMinor && (
                      <span className="font-mono text-xs font-semibold text-indigo-800 tabular-nums">
                        Est. {formatMinorUnits(ms.plannedAmountMinor, currency)}
                      </span>
                    )}
                    {onOpenItineraryDay && (
                      <button
                        type="button"
                        onClick={() => onOpenItineraryDay(ms.date)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                      >
                        Day Plan
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
