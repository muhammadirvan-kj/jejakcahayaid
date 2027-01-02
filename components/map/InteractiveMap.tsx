"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  CheckCircle2,
  CircleDashed,
  MapPin,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { formatNumber, resolveImageUrl } from "@/lib/utils";
import { useRegionScope } from "@/lib/useRegionScope";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { DataTableSearch } from "@/components/ui/DataTableControls";
import {
  ActiveDynamicFilterChips,
  DynamicFilterModal,
  type DynamicFieldDef,
  type DynamicFilterState,
} from "@/components/ui/DynamicFilterModal";

export interface MapSummary {
  total: number;
  exact: number;
  kecamatan: number;
  unknown: number;
  marked?: number;
  unmarked?: number;
}

export interface MapPoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  region_code?: string;
  is_marked?: boolean;
}

export interface MapClusterItem {
  code: string;
  name: string;
  level: 1 | 2 | 3 | 4;
  lat: number;
  lng: number;
  total: number;
  marked: number;
  unmarked: number;
}

interface RegionOpt {
  code: string;
  name: string;
}

const SEGMENT_COLORS: Record<string, string> = {
  mosque: "#7C3AED", // Ungu
  school: "#1D4ED8", // Biru Tua
  pesantren: "#0D9488", // Toska
  university: "#DC2626", // Merah
  business: "#111827", // Hitam
  ngo: "#475569", // Abu Gelap
};

const LEVEL_LABELS: Record<string, string> = {
  level_0: "Level 0 — Pemula",
  level_1: "Level 1 — Dasar",
  level_2: "Level 2 — Berkembang",
  level_3: "Level 3 — Mandiri",
  level_4: "Level 4 — Unggul",
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function interpolateHexColor(fromHex: string, toHex: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = hexToRgb(fromHex);
  const [r2, g2, b2] = hexToRgb(toHex);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export default function InteractiveMap({
  type,
  label,
  initialSummary,
}: {
  type: string;
  label: string;
  initialSummary?: MapSummary;
}) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  // Filters
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [markedFilter, setMarkedFilter] = useState<"" | "marked" | "unmarked">("");
  const [provCode, setProvCode] = useState("");
  const [kabCode, setKabCode] = useState("");
  const [kecCode, setKecCode] = useState("");
  const [desaCode, setDesaCode] = useState("");

  const scope = useRegionScope();
  const [provs, setProvs] = useState<RegionOpt[]>([]);
  const [kabs, setKabs] = useState<RegionOpt[]>([]);
  const [kecs, setKecs] = useState<RegionOpt[]>([]);
  const [desas, setDesas] = useState<RegionOpt[]>([]);

  useEffect(() => {
    if (scope.loading) return;
    if (scope.isProvAdmin && scope.provCode) {
      setProvCode(scope.provCode);
    } else if (scope.isKabAdmin && scope.provCode && scope.kabCode) {
      setProvCode(scope.provCode);
      setKabCode(scope.kabCode);
    }
  }, [scope.loading, scope.isProvAdmin, scope.isKabAdmin, scope.provCode, scope.kabCode]);

  const [fieldDefs, setFieldDefs] = useState<DynamicFieldDef[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [dynamicFilters, setDynamicFilters] = useState<DynamicFilterState>({});

  // Data & Scorecard
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [clusters, setClusters] = useState<MapClusterItem[]>([]);
  const [viewMode, setViewMode] = useState<"auto" | "cluster" | "points">("auto");
  const [activeRenderMode, setActiveRenderMode] = useState<"cluster" | "points">("cluster");
  const [truncated, setTruncated] = useState(false);
  const [summary, setSummary] = useState<MapSummary>(
    initialSummary ?? { total: 0, exact: 0, kecamatan: 0, unknown: 0 }
  );
  const [loading, setLoading] = useState(true);
  const popupCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    fetch("/api/regions?level=1")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});

        fetch("/api/fields")
      .then((r) => r.json())
      .then((j) => {
        const all: DynamicFieldDef[] = j.data ?? [];
        setFieldDefs(
          all.filter(
            (f) =>
              f.is_active &&
              (!f.applies_to || f.applies_to.length === 0 || f.applies_to.includes(type))
          )
        );
      })
      .catch(() => {});
  }, [type]);

  useEffect(() => {
    if (!provCode) {
      setKabs([]);
      return;
    }
    fetch(`/api/regions?parent=${encodeURIComponent(provCode)}`)
      .then((r) => r.json())
      .then((j) => setKabs(j.data ?? []))
      .catch(() => {});
  }, [provCode]);

  useEffect(() => {
    if (!kabCode) {
      setKecs([]);
      return;
    }
    fetch(`/api/regions?parent=${encodeURIComponent(kabCode)}`)
      .then((r) => r.json())
      .then((j) => setKecs(j.data ?? []))
      .catch(() => {});
  }, [kabCode]);

  useEffect(() => {
    if (!kecCode) {
      setDesas([]);
      return;
    }
    fetch(`/api/regions?parent=${encodeURIComponent(kecCode)}`)
      .then((r) => r.json())
      .then((j) => setDesas(j.data ?? []))
      .catch(() => {});
  }, [kecCode]);

  const effectiveRegion = desaCode || kecCode || kabCode || provCode || "";

  const cleanedDynamicFilters = useMemo(() => {
    const out: Record<string, string | string[] | { min?: number; max?: number }> = {};
    for (const [k, v] of Object.entries(dynamicFilters)) {
      if (typeof v === "string") {
        if (v.trim()) out[k] = v.trim();
      } else if (Array.isArray(v)) {
        const arr = v.map((s) => s.trim()).filter(Boolean);
        if (arr.length > 0) out[k] = arr;
      } else if (v && typeof v === "object") {
        const min = v.min?.trim() ? Number(v.min) : undefined;
        const max = v.max?.trim() ? Number(v.max) : undefined;
        if (
          (min !== undefined && Number.isFinite(min)) ||
          (max !== undefined && Number.isFinite(max))
        ) {
          out[k] = {
            ...(min !== undefined && Number.isFinite(min) ? { min } : {}),
            ...(max !== undefined && Number.isFinite(max) ? { max } : {}),
          };
        }
      }
    }
    return out;
  }, [dynamicFilters]);

  const activeDynamicCount = Object.keys(cleanedDynamicFilters).length;
  const hasAnyFilter = Boolean(
    q.trim() || statusFilter || markedFilter || effectiveRegion || activeDynamicCount > 0
  );

  // Init Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [-2.5, 118.0],
      zoom: 5,
      preferCanvas: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  const fetchPoints = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ type, mode: viewMode });
      if (effectiveRegion) sp.set("region", effectiveRegion);
      if (q.trim()) sp.set("q", q.trim());
      if (statusFilter) sp.set("status", statusFilter);
      if (markedFilter) sp.set("marked", markedFilter);
      if (activeDynamicCount > 0) {
        sp.set("df", JSON.stringify(cleanedDynamicFilters));
      }

      const res = await fetch(`/api/map/points?${sp.toString()}`);
      const json = await res.json();
      setActiveRenderMode(json.renderMode === "cluster" ? "cluster" : "points");
      setPoints(json.data ?? []);
      setClusters(json.clusters ?? []);
      setTruncated(Boolean(json.truncated));
      if (json.summary) {
        setSummary(json.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [
    type,
    viewMode,
    effectiveRegion,
    q,
    statusFilter,
    markedFilter,
    activeDynamicCount,
    cleanedDynamicFilters,
  ]);

  useEffect(() => {
    const t = setTimeout(() => void fetchPoints(), 250);
    return () => clearTimeout(t);
  }, [fetchPoints]);

  // Render markers or regional clusters
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const color = SEGMENT_COLORS[type] ?? "#7C3AED";

    if (activeRenderMode === "cluster") {
      if (clusters.length === 0) return;
      const bounds: L.LatLngExpression[] = [];
      const maxTotal = Math.max(...clusters.map((c) => c.total), 1);

      for (const c of clusters) {
        if (Number.isFinite(c.lat) && Number.isFinite(c.lng)) {
          bounds.push([c.lat, c.lng]);
        }
      }

      if (bounds.length > 0 && effectiveRegion) {
        map.fitBounds(L.latLngBounds(bounds), { padding: [45, 45], maxZoom: 11 });
      }

      const renderNonOverlappingClusters = () => {
        layer.clearLayers();
        const validClusters = clusters.filter(
          (c) => Number.isFinite(c.lat) && Number.isFinite(c.lng)
        );
        if (validClusters.length === 0) return;

        // Compact circle sizes for level 2/3 so dense kab/kota fit cleanly
        const minSize = validClusters[0].level === 1 ? 32 : 28;
        const spreadSize = validClusters[0].level === 1 ? 14 : 10;

        const nodes = validClusters.map((c, idx) => {
          const ratio = Math.sqrt(c.total / maxTotal);
          const size = Math.round(minSize + ratio * spreadSize);
          const pt = map.latLngToLayerPoint([c.lat, c.lng]);
          return {
            c,
            idx,
            size,
            r: size / 2,
            origX: pt.x,
            origY: pt.y,
            x: pt.x,
            y: pt.y,
          };
        });

        // Fast iterative 2D circle collision resolution in screen pixels
        const GAP = 4;
        for (let iter = 0; iter < 32; iter++) {
          let moved = false;
          for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
              const a = nodes[i];
              const b = nodes[j];
              let dx = b.x - a.x;
              let dy = b.y - a.y;
              let dist = Math.hypot(dx, dy);
              const minDist = a.r + b.r + GAP;
              if (dist < minDist) {
                if (dist < 0.01) {
                  const angle = ((i * 137.5 + j * 47) % 360) * (Math.PI / 180);
                  dx = Math.cos(angle);
                  dy = Math.sin(angle);
                  dist = 1;
                }
                const overlap = (minDist - dist) / 2;
                const ux = dx / dist;
                const uy = dy / dist;
                a.x -= ux * overlap;
                a.y -= uy * overlap;
                b.x += ux * overlap;
                b.y += uy * overlap;
                moved = true;
              }
            }
          }
          if (!moved) break;
        }

        for (const node of nodes) {
          const { c, size, x, y, origX, origY } = node;
          const markedFraction = c.total > 0 ? c.marked / c.total : 0;
          const markedRatio = Math.round(markedFraction * 1000) / 10;
          const bgColor = interpolateHexColor("#334155", color, markedFraction);
          const compactCount =
            c.total >= 1000
              ? `${(c.total / 1000).toFixed(c.total >= 10000 ? 0 : 1)}rb`
              : String(c.total);
          const fontSize = compactCount.length >= 4 ? 9.5 : 10.5;

          const displaced = Math.hypot(x - origX, y - origY);
          const displayLatLng = map.layerPointToLatLng(L.point(x, y));

          if (displaced > 6) {
            L.polyline([[c.lat, c.lng], [displayLatLng.lat, displayLatLng.lng]], {
              color: "#475569",
              weight: 1.2,
              opacity: 0.45,
              dashArray: "2 3",
              interactive: false,
            }).addTo(layer);
          }

          const icon = L.divIcon({
            className: "jc-cluster-circle",
            html: `<div style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${bgColor};color:#ffffff;border:2px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.32);font-family:sans-serif;font-size:${fontSize}px;font-weight:700;line-height:1;cursor:pointer;transform:translate(-50%,-50%);">${compactCount}</div>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          });

          const marker = L.marker(displayLatLng, { icon });
          marker.bindTooltip(
            `<div style="font-family:sans-serif;font-size:12px;line-height:1.4">
              <strong>${escapeHtml(c.name)}</strong><br/>
              Total: <b>${formatNumber(c.total)}</b> · Termarking: <b>${formatNumber(c.marked)}</b> (${markedRatio}%)<br/>
              <span style="color:#64748b;font-size:10px">Klik untuk lihat titik di wilayah ini</span>
            </div>`,
            { direction: "top", offset: [0, -14] }
          );
          marker.on("click", () => {
            if (c.level === 1) {
              setProvCode(c.code);
              setKabCode("");
              setKecCode("");
              setDesaCode("");
              setViewMode("cluster");
            } else if (c.level === 2) {
              setKabCode(c.code);
              setKecCode("");
              setDesaCode("");
              setViewMode("cluster");
            } else if (c.level === 3) {
              setKecCode(c.code);
              setDesaCode("");
              setViewMode("cluster");
            } else if (c.level === 4) {
              setDesaCode(c.code);
              setViewMode("points");
            }
          });
          marker.addTo(layer);
        }
      };

      renderNonOverlappingClusters();
      map.on("zoomend", renderNonOverlappingClusters);
      return () => {
        map.off("zoomend", renderNonOverlappingClusters);
      };
    }

    if (points.length === 0) return;

    const bounds: L.LatLngExpression[] = [];
    const sp =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const focusId = sp?.get("focus") ?? "";
    const focusLat = sp?.get("lat") ? Number(sp.get("lat")) : NaN;
    const focusLng = sp?.get("lng") ? Number(sp.get("lng")) : NaN;
    let focusedMarker: L.CircleMarker | null = null;

    // Render unmarked first (solid small dots), then marked on top so marked points stand out
    const unmarkedPts: MapPoint[] = [];
    const markedPts: MapPoint[] = [];
    for (const p of points) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      if (p.is_marked) markedPts.push(p);
      else unmarkedPts.push(p);
    }

    const unmarkedRadius = points.length > 3000 ? 2.5 : 3.2;

    const attachLazyPopup = (marker: L.CircleMarker, p: MapPoint) => {
      const isMarked = Boolean(p.is_marked);
      const markingBadge = isMarked
        ? `<span style="background:#ede9fe;color:#6d28d9;font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px">Sudah Termarking</span>`
        : `<span style="background:#f1f5f9;color:#475569;font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px">Belum Termarking</span>`;

      const baseHtml = `
        <div style="min-width:210px;max-width:260px;font-family:sans-serif;line-height:1.4">
          <div style="font-weight:700;font-size:13px;color:#0f172a">${escapeHtml(p.name)}</div>
          <div style="margin-top:4px">${markingBadge}</div>
          <div style="font-size:11px;color:#94a3b8;margin-top:4px">Memuat detail...</div>
          <div style="margin-top:8px;display:flex;align-items:center;gap:6px;font-size:11px">
            <a href="/lokasi/${p.id}" style="display:inline-flex;align-items:center;gap:4px;background:#059669;color:#ffffff;font-weight:600;padding:4px 10px;border-radius:6px;text-decoration:none">Lihat Detail →</a>
            <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;border:1px solid #cbd5e1;color:#334155;font-weight:600;padding:4px 8px;border-radius:6px;text-decoration:none">GMaps ↗</a>
          </div>
        </div>
      `;

      marker.bindPopup(baseHtml);
      marker.on("popupopen", async () => {
        const cached = popupCacheRef.current.get(p.id);
        if (cached) {
          marker.setPopupContent(cached);
          return;
        }
        try {
          const res = await fetch(`/api/locations/${p.id}`);
          if (!res.ok) return;
          const json = await res.json();
          const loc = json.location;
          const fields: Array<{ key: string; value_text?: string | null; value_number?: string | null }> = json.fields ?? [];
          const photos: Array<{ url: string }> = json.photos ?? [];
          if (!loc) return;

          const levelVal = fields.find((f) => f.key === "level_masjid")?.value_text ?? null;
          const ipmiVal = fields.find((f) => f.key === "skor_ipmi_total")?.value_number ?? null;
          const levelLabel = levelVal ? LEVEL_LABELS[levelVal] ?? levelVal : null;
          const regionLine = [loc.kec_name, loc.kab_name, loc.prov_name].filter(Boolean).join(", ");
          const resolvedPhoto = resolveImageUrl(photos[0]?.url || loc.simas_image_url);
          const photoHtml = resolvedPhoto
            ? `<img src="${escapeHtml(resolvedPhoto)}" alt="${escapeHtml(loc.name)}" onerror="this.style.display='none'" style="width:100%;height:110px;object-fit:cover;border-radius:8px;margin-bottom:8px;display:block" />`
            : "";

          const badgesHtml = `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">
            ${markingBadge}
            ${levelLabel ? `<span style="background:#dbeafe;color:#1d4ed8;font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px">${escapeHtml(levelLabel)}</span>` : ""}
            ${ipmiVal != null ? `<span style="background:#e0f2fe;color:#0369a1;font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px">IPMI ${Number(ipmiVal)}</span>` : ""}
          </div>`;

          const fullHtml = `
            <div style="min-width:220px;max-width:260px;font-family:sans-serif;line-height:1.4">
              ${photoHtml}
              <div style="font-weight:700;font-size:13px;color:#0f172a">${escapeHtml(loc.name)}</div>
              ${badgesHtml}
              ${regionLine ? `<div style="font-size:11px;color:#475569;margin-top:4px">${escapeHtml(regionLine)}</div>` : ""}
              ${loc.address ? `<div style="font-size:11px;color:#64748b;margin-top:2px">${escapeHtml(loc.address)}</div>` : ""}
              <div style="margin-top:8px;display:flex;align-items:center;gap:6px;font-size:11px">
                <a href="/lokasi/${p.id}" style="display:inline-flex;align-items:center;gap:4px;background:#059669;color:#ffffff;font-weight:600;padding:4px 10px;border-radius:6px;text-decoration:none">Lihat Detail →</a>
                <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;border:1px solid #cbd5e1;color:#334155;font-weight:600;padding:4px 8px;border-radius:6px;text-decoration:none">GMaps ↗</a>
              </div>
            </div>
          `;
          popupCacheRef.current.set(p.id, fullHtml);
          marker.setPopupContent(fullHtml);
        } catch {
          // keep base popup
        }
      });
    };

    for (const p of unmarkedPts) {
      bounds.push([p.lat, p.lng]);
      const isFocused = Boolean(focusId && p.id === focusId);
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: isFocused ? 8 : unmarkedRadius,
        stroke: isFocused,
        color: "#0f172a",
        weight: isFocused ? 2 : 0,
        fillColor: "#475569",
        fillOpacity: 0.85,
      });
      attachLazyPopup(marker, p);
      marker.addTo(layer);
      if (isFocused) focusedMarker = marker;
    }

    for (const p of markedPts) {
      bounds.push([p.lat, p.lng]);
      const isFocused = Boolean(focusId && p.id === focusId);
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: isFocused ? 9 : 5.5,
        color: isFocused ? "#0f172a" : "#ffffff",
        weight: isFocused ? 2.5 : 1.5,
        fillColor: color,
        fillOpacity: 0.95,
      });
      attachLazyPopup(marker, p);
      marker.addTo(layer);
      if (isFocused) focusedMarker = marker;
    }

    if (focusedMarker) {
      map.setView(focusedMarker.getLatLng(), 15);
      focusedMarker.openPopup();
    } else if (Number.isFinite(focusLat) && Number.isFinite(focusLng)) {
      map.setView([focusLat, focusLng], 15);
    } else if (bounds.length > 0 && (effectiveRegion || q.trim() || activeDynamicCount > 0)) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [30, 30], maxZoom: 13 });
    }
  }, [points, clusters, activeRenderMode, type, effectiveRegion, q, activeDynamicCount]);

  const resetAllFilters = () => {
    setQ("");
    setStatusFilter("");
    setMarkedFilter("");
    if (!scope.isProvAdmin && !scope.isKabAdmin) setProvCode("");
    if (!scope.isKabAdmin) setKabCode("");
    setKecCode("");
    setDesaCode("");
    setDynamicFilters({});
  };

  const markedCount = summary.marked ?? 0;
  const unmarkedCount = summary.unmarked ?? Math.max(0, summary.total - markedCount);
  const markedPct = summary.total > 0 ? Math.round((markedCount / summary.total) * 100) : 0;
  const unmarkedPct = summary.total > 0 ? Math.round((unmarkedCount / summary.total) * 100) : 0;
  const exactPct = summary.total > 0 ? Math.round((summary.exact / summary.total) * 100) : 0;
  const segColor = SEGMENT_COLORS[type] ?? "#7C3AED";

  return (
    <div className="space-y-4">
      {/* Scorecard KPI Dinamis: Total, Sudah Termarking, Belum Termarking, Koordinat Akurat */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => setMarkedFilter("")}
          className={`rounded-xl border p-4 text-left transition-all ${
            markedFilter === ""
              ? "border-emerald-500/50 bg-[var(--bg-card)] ring-1 ring-emerald-500/30"
              : "border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--text-muted)]"
          }`}
        >
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">
            Total Data {hasAnyFilter ? "(Terfilter)" : ""}
          </div>
          <div className="mt-1.5 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(summary.total)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Klik untuk tampilkan semua titik
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setMarkedFilter((cur) => (cur === "marked" ? "" : "marked"))
          }
          className={`rounded-xl border p-4 text-left transition-all ${
            markedFilter === "marked"
              ? "border-purple-500 bg-purple-500/15 ring-1 ring-purple-500/40"
              : "border-purple-500/30 bg-purple-500/5 hover:bg-purple-500/10"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-purple-600 dark:text-purple-400">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Sudah Termarking
            </span>
            <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px]">
              {markedPct}%
            </span>
          </div>
          <div className="mt-1.5 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(markedCount)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Klik untuk filter titik termarking
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setMarkedFilter((cur) => (cur === "unmarked" ? "" : "unmarked"))
          }
          className={`rounded-xl border p-4 text-left transition-all ${
            markedFilter === "unmarked"
              ? "border-slate-500 bg-slate-500/15 ring-1 ring-slate-500/40"
              : "border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)]"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <CircleDashed className="h-3.5 w-3.5" />
              Belum Termarking
            </span>
            <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px]">
              {unmarkedPct}%
            </span>
          </div>
          <div className="mt-1.5 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(unmarkedCount)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Klik untuk filter PR marking
          </div>
        </button>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
            <span className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" />
              Koordinat Akurat
            </span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px]">
              {exactPct}%
            </span>
          </div>
          <div className="mt-1.5 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(summary.exact)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Kec: {formatNumber(summary.kecamatan)} · Kosong:{" "}
            {formatNumber(summary.unknown)}
          </div>
        </div>
      </div>

      {/* Compact Filter Bar + Region Cascade + Modal Trigger */}
      <div className="relative z-30 space-y-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <DataTableSearch
            value={q}
            onChange={setQ}
            placeholder={`Cari nama ${label.toLowerCase()} di peta...`}
          />
          <div className="inline-flex h-10 items-center rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-0.5 text-xs font-semibold">
            {(
              [
                { value: "", label: "Semua" },
                { value: "marked", label: "Termarking" },
                { value: "unmarked", label: "Belum" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value || "all"}
                type="button"
                onClick={() => setMarkedFilter(opt.value)}
                className={`rounded-lg px-2.5 py-1.5 transition-colors ${
                  markedFilter === opt.value
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--heading-text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <SearchableSelect
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "", label: "Semua Status" },
              { value: "verified", label: "Terverifikasi" },
              { value: "pending", label: "Pending" },
              { value: "needs_revision", label: "Perlu Revisi" },
              { value: "rejected", label: "Ditolak" },
            ]}
            placeholder="Semua Status"
            className="w-40"
          />
          <button
            type="button"
            onClick={() => setShowAdvanced(true)}
            className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-3.5 text-xs font-semibold transition-colors ${
              activeDynamicCount > 0
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter Lanjutan</span>
            {activeDynamicCount > 0 && (
              <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeDynamicCount}
              </span>
            )}
          </button>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] px-3 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchPoints()}
            className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] px-3 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Muat Ulang
          </button>
        </div>

        {/* Region Cascade */}
        {scope.scopeBadge && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-500">
            <MapPin className="h-3.5 w-3.5" />
            Wilayah Terkunci: {scope.scopeBadge}
          </div>
        )}
        <div
          className={`grid gap-2.5 sm:grid-cols-2 ${
            scope.isKabAdmin
              ? "lg:grid-cols-2"
              : scope.isProvAdmin
                ? "lg:grid-cols-3"
                : "lg:grid-cols-4"
          }`}
        >
          {!scope.isProvAdmin && !scope.isKabAdmin && (
            <SearchableSelect
              value={provCode}
              onChange={(v) => {
                setProvCode(v);
                setKabCode("");
                setKecCode("");
                setDesaCode("");
              }}
              options={[
                { value: "", label: "Semua Provinsi" },
                ...provs.map((p) => ({ value: p.code, label: p.name })),
              ]}
              placeholder="Semua Provinsi"
            />
          )}
          {!scope.isKabAdmin && (
            <SearchableSelect
              value={kabCode}
              onChange={(v) => {
                setKabCode(v);
                setKecCode("");
                setDesaCode("");
              }}
              options={[
                { value: "", label: "Semua Kab/Kota" },
                ...kabs.map((k) => ({ value: k.code, label: k.name })),
              ]}
              placeholder={provCode ? "Semua Kab/Kota" : "Pilih Provinsi dulu"}
              disabled={!provCode}
            />
          )}
          <SearchableSelect
            value={kecCode}
            onChange={(v) => {
              setKecCode(v);
              setDesaCode("");
              setViewMode("cluster");
            }}
            options={[
              { value: "", label: "Semua Kecamatan" },
              ...kecs.map((k) => ({ value: k.code, label: k.name })),
            ]}
            placeholder={kabCode ? "Semua Kecamatan" : "Pilih Kab/Kota dulu"}
            disabled={!kabCode}
          />
          <SearchableSelect
            value={desaCode}
            onChange={(v) => {
              setDesaCode(v);
              setViewMode(v ? "points" : "cluster");
            }}
            options={[
              { value: "", label: "Semua Desa/Kelurahan" },
              ...desas.map((d) => ({ value: d.code, label: d.name })),
            ]}
            placeholder={kecCode ? "Semua Desa/Kelurahan" : "Pilih Kecamatan dulu"}
            disabled={!kecCode}
          />
        </div>

        {/* Active Dynamic Filter Chips */}
        <ActiveDynamicFilterChips
          fieldDefs={fieldDefs}
          dynamicFilters={dynamicFilters}
          onRemove={(key) =>
            setDynamicFilters((prev) => {
              const next = { ...prev };
              delete next[key];
              return next;
            })
          }
          onClearAll={() => setDynamicFilters({})}
        />
      </div>

      {/* Modal Pop-up Compact untuk Filter Dinamis */}
      <DynamicFilterModal
        open={showAdvanced}
        onClose={() => setShowAdvanced(false)}
        label={label}
        type={type}
        fieldDefs={fieldDefs}
        dynamicFilters={dynamicFilters}
        onChange={setDynamicFilters}
        onReset={() => setDynamicFilters({})}
      />

      {/* Map Container */}
      <div className="relative z-0 isolate overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-color)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-purple-500" />
            {activeRenderMode === "cluster" ? (
              <span>
                Mode <strong className="text-[var(--heading-text)]">Cluster Wilayah</strong>:{" "}
                <strong className="text-[var(--heading-text)]">
                  {formatNumber(clusters.length)}
                </strong>{" "}
                wilayah (klik lingkaran untuk zoom ke titik)
              </span>
            ) : (
              <span>
                Menampilkan{" "}
                <strong className="text-[var(--heading-text)]">
                  {formatNumber(points.length)}
                </strong>{" "}
                titik {label} berkoordinat
                {truncated ? " (sampel merata nasional — pilih provinsi/kab-kota untuk semua titik)" : ""}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-0.5 text-[11px] font-semibold">
              {(
                [
                  { value: "cluster", label: "Cluster Wilayah" },
                  { value: "points", label: "Titik Langsung" },
                ] as const
              ).map((m) => (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => setViewMode(m.value)}
                  className={`rounded-md px-2 py-1 transition-colors ${
                    activeRenderMode === m.value
                      ? "bg-emerald-600 text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--heading-text)]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium">
              {activeRenderMode === "cluster" ? (
                <span className="inline-flex items-center gap-1.5">
                  <span>0%</span>
                  <span
                    className="inline-block h-2.5 w-16 rounded-full border border-white/60"
                    style={{
                      background: `linear-gradient(90deg, #334155 0%, ${segColor} 100%)`,
                    }}
                  />
                  <span>100% Termarking</span>
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="inline-block h-3 w-3 rounded-full border-2 border-white shadow-xs"
                      style={{ backgroundColor: segColor }}
                    />
                    Sudah Termarking
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 rounded-full bg-slate-600" />
                    Belum Termarking
                  </span>
                </>
              )}
            </div>
            {loading && <span className="text-emerald-500">Memuat...</span>}
          </div>
        </div>
        <div className="relative">
          {loading && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] flex flex-col items-center">
              <div className="h-1 w-full overflow-hidden bg-emerald-500/20">
                <div className="h-full w-1/2 animate-pulse rounded-full bg-emerald-500" />
              </div>
              <div className="mt-3 inline-flex items-center gap-2.5 rounded-full border border-emerald-500/30 bg-[var(--bg-card)]/95 px-4 py-2 text-xs font-semibold text-[var(--heading-text)] shadow-lg backdrop-blur-xs">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                <span>
                  {viewMode === "points"
                    ? "Memuat sebaran titik peta..."
                    : "Memuat peta & agregasi wilayah..."}
                </span>
              </div>
            </div>
          )}
          <div ref={mapElRef} className="h-[580px] w-full" />
        </div>
      </div>
    </div>
  );
}
