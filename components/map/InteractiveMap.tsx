"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { formatNumber, resolveImageUrl } from "@/lib/utils";
import { useRegionScope } from "@/lib/useRegionScope";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { MultiCheckSelect } from "@/components/ui/MultiCheckSelect";
import { RangeSlider } from "@/components/ui/RangeSlider";
import { DataTableSearch } from "@/components/ui/DataTableControls";
import { IPMI_DIMENSIONS } from "@/lib/ipmi";

export interface MapSummary {
  total: number;
  exact: number;
  kecamatan: number;
  unknown: number;
}

export interface MapPoint {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  prov_name?: string | null;
  kab_name?: string | null;
  kec_name?: string | null;
  status?: string | null;
  level_masjid?: string | null;
  skor_ipmi?: number | null;
  photo_url?: string | null;
}

interface RegionOpt {
  code: string;
  name: string;
}

interface FieldDef {
  id: string;
  key: string;
  label: string;
  field_type: string;
  is_active: boolean;
  applies_to: string[] | null;
  options: Array<string | { value: string; label?: string }> | null;
  validation?: { min?: number; max?: number } | null;
}

type DynamicFilterState = Record<
  string,
  string | string[] | { min?: string; max?: string }
>;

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

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeOptions(
  opts: FieldDef["options"]
): { value: string; label: string }[] {
  if (!Array.isArray(opts)) return [];
  return opts
    .map((o) =>
      typeof o === "string"
        ? { value: o, label: o }
        : { value: String(o.value ?? ""), label: String(o.label ?? o.value ?? "") }
    )
    .filter((o) => o.value !== "");
}

function getRangeBounds(f: FieldDef): { min: number; max: number } {
  const vMin = typeof f.validation?.min === "number" ? f.validation.min : undefined;
  const vMax = typeof f.validation?.max === "number" ? f.validation.max : undefined;
  if (vMin !== undefined && vMax !== undefined && vMax > vMin) {
    return { min: vMin, max: vMax };
  }
  const keyLower = `${f.key} ${f.label}`.toLowerCase();
  if (keyLower.includes("ipmi") || keyLower.includes("skor") || keyLower.includes("persen")) {
    return { min: vMin ?? 0, max: vMax ?? 100 };
  }
  if (keyLower.includes("jamaah") || keyLower.includes("kapasitas") || keyLower.includes("santri") || keyLower.includes("siswa")) {
    return { min: vMin ?? 0, max: vMax ?? 5000 };
  }
  return { min: vMin ?? 0, max: vMax ?? 200 };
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

  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [dynamicFilters, setDynamicFilters] = useState<DynamicFilterState>({});

  // Data & Scorecard
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [summary, setSummary] = useState<MapSummary>(
    initialSummary ?? { total: 0, exact: 0, kecamatan: 0, unknown: 0 }
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/regions?level=1")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});

    fetch("/api/fields")
      .then((r) => r.json())
      .then((j) => {
        const all: FieldDef[] = j.data ?? [];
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
    q.trim() || statusFilter || effectiveRegion || activeDynamicCount > 0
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
      const sp = new URLSearchParams({ type });
      if (effectiveRegion) sp.set("region", effectiveRegion);
      if (q.trim()) sp.set("q", q.trim());
      if (statusFilter) sp.set("status", statusFilter);
      if (activeDynamicCount > 0) {
        sp.set("df", JSON.stringify(cleanedDynamicFilters));
      }

      const res = await fetch(`/api/map/points?${sp.toString()}`);
      const json = await res.json();
      setPoints(json.data ?? []);
      if (json.summary) {
        setSummary(json.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [
    type,
    effectiveRegion,
    q,
    statusFilter,
    activeDynamicCount,
    cleanedDynamicFilters,
  ]);

  useEffect(() => {
    const t = setTimeout(() => void fetchPoints(), 250);
    return () => clearTimeout(t);
  }, [fetchPoints]);

  // Render markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (points.length === 0) return;

    const color = SEGMENT_COLORS[type] ?? "#7C3AED";
    const bounds: L.LatLngExpression[] = [];

    const sp =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const focusId = sp?.get("focus") ?? "";
    const focusLat = sp?.get("lat") ? Number(sp.get("lat")) : NaN;
    const focusLng = sp?.get("lng") ? Number(sp.get("lng")) : NaN;
    let focusedMarker: L.CircleMarker | null = null;

    for (const p of points) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      bounds.push([p.lat, p.lng]);

      const isFocused = Boolean(focusId && p.id === focusId);
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: isFocused ? 9 : 5.5,
        color: isFocused ? "#0f172a" : "#ffffff",
        weight: isFocused ? 2.5 : 1.2,
        fillColor: color,
        fillOpacity: 0.9,
      });

      const regionLine = [p.kec_name, p.kab_name, p.prov_name]
        .filter(Boolean)
        .join(", ");

      const levelLabel = p.level_masjid
        ? LEVEL_LABELS[p.level_masjid] ?? p.level_masjid
        : null;

      const resolvedPhoto = resolveImageUrl(p.photo_url);
      const photoHtml = resolvedPhoto
        ? `<img src="${escapeHtml(resolvedPhoto)}" alt="${escapeHtml(p.name)}" onerror="this.style.display='none'" style="width:100%;height:110px;object-fit:cover;border-radius:8px;margin-bottom:8px;display:block" />`
        : "";

      const badgesHtml =
        levelLabel || p.skor_ipmi != null
          ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:4px">
              ${levelLabel ? `<span style="background:#ede9fe;color:#6d28d9;font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px">${escapeHtml(levelLabel)}</span>` : ""}
              ${p.skor_ipmi != null ? `<span style="background:#e0f2fe;color:#0369a1;font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px">IPMI ${p.skor_ipmi}</span>` : ""}
            </div>`
          : "";

      const popupHtml = `
        <div style="min-width:220px;max-width:260px;font-family:sans-serif;line-height:1.4">
          ${photoHtml}
          <div style="font-weight:700;font-size:13px;color:#0f172a">${escapeHtml(p.name)}</div>
          ${badgesHtml}
          ${regionLine ? `<div style="font-size:11px;color:#475569;margin-top:4px">${escapeHtml(regionLine)}</div>` : ""}
          ${p.address ? `<div style="font-size:11px;color:#64748b;margin-top:2px">${escapeHtml(p.address)}</div>` : ""}
          <div style="margin-top:8px;display:flex;align-items:center;gap:6px;font-size:11px">
            <a href="/lokasi/${p.id}" style="display:inline-flex;align-items:center;gap:4px;background:#059669;color:#ffffff;font-weight:600;padding:4px 10px;border-radius:6px;text-decoration:none">Lihat Detail →</a>
            <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;border:1px solid #cbd5e1;color:#334155;font-weight:600;padding:4px 8px;border-radius:6px;text-decoration:none">GMaps ↗</a>
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml);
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
  }, [points, type, effectiveRegion, q, activeDynamicCount]);

  const resetAllFilters = () => {
    setQ("");
    setStatusFilter("");
    setProvCode("");
    setKabCode("");
    setKecCode("");
    setDesaCode("");
    setDynamicFilters({});
  };

  return (
    <div className="space-y-4">
      {/* Scorecard KPI Dinamis sesuai Filter */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">
            Total Data {hasAnyFilter ? "(Terfilter)" : ""}
          </div>
          <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(summary.total)}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-emerald-500">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Koordinat Akurat
          </div>
          <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(summary.exact)}
          </div>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-amber-500">
            <Clock className="h-3.5 w-3.5" />
            Perkiraan Kec.
          </div>
          <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(summary.kecamatan)}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">
            Belum Ada Koordinat
          </div>
          <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(summary.unknown)}
          </div>
        </div>
      </div>

      {/* Filter Bar + Region Cascade + Dynamic Filters */}
      <div className="space-y-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <DataTableSearch
            value={q}
            onChange={setQ}
            placeholder={`Cari nama ${label.toLowerCase()} di peta...`}
          />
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
            className="w-44"
          />
          <button
            type="button"
            onClick={() => setShowAdvanced((s) => !s)}
            className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-3.5 text-xs font-semibold transition-colors ${
              showAdvanced || activeDynamicCount > 0
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter Dinamis</span>
            {activeDynamicCount > 0 && (
              <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {activeDynamicCount}
              </span>
            )}
            {showAdvanced ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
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
            onChange={setDesaCode}
            options={[
              { value: "", label: "Semua Desa/Kelurahan" },
              ...desas.map((d) => ({ value: d.code, label: d.name })),
            ]}
            placeholder={kecCode ? "Semua Desa/Kelurahan" : "Pilih Kecamatan dulu"}
            disabled={!kecCode}
          />
        </div>

        {/* Collapsible Dynamic Field Filters */}
        {showAdvanced && (
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-500">
                Filter Field Dinamis — {label} ({fieldDefs.length} atribut)
              </div>
              {activeDynamicCount > 0 && (
                <button
                  type="button"
                  onClick={() => setDynamicFilters({})}
                  className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--heading-text)]"
                >
                  Hapus filter dinamis
                </button>
              )}
            </div>
            {fieldDefs.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                Belum ada field dinamis aktif untuk segmen ini.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {fieldDefs.map((f) => {
                  const val = dynamicFilters[f.key];
                  if (f.field_type === "select") {
                    const opts = normalizeOptions(f.options);
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label}
                        </label>
                        <SearchableSelect
                          value={typeof val === "string" ? val : ""}
                          onChange={(v) =>
                            setDynamicFilters((prev) => {
                              const next = { ...prev };
                              if (!v) delete next[f.key];
                              else next[f.key] = v;
                              return next;
                            })
                          }
                          options={[{ value: "", label: `Semua ${f.label}` }, ...opts]}
                          placeholder={`Semua ${f.label}`}
                        />
                      </div>
                    );
                  }
                  if (f.field_type === "multiselect") {
                    const opts = normalizeOptions(f.options);
                    const selected = Array.isArray(val) ? val : [];
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label} (Multi-Ceklis)
                        </label>
                        <MultiCheckSelect
                          values={selected}
                          onChange={(vals) =>
                            setDynamicFilters((prev) => {
                              const next = { ...prev };
                              if (vals.length === 0) delete next[f.key];
                              else next[f.key] = vals;
                              return next;
                            })
                          }
                          options={opts}
                          placeholder={`Pilih ${f.label}...`}
                        />
                      </div>
                    );
                  }
                  if (f.field_type === "boolean") {
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label}
                        </label>
                        <SearchableSelect
                          value={typeof val === "string" ? val : ""}
                          onChange={(v) =>
                            setDynamicFilters((prev) => {
                              const next = { ...prev };
                              if (!v) delete next[f.key];
                              else next[f.key] = v;
                              return next;
                            })
                          }
                          options={[
                            { value: "", label: "Semua" },
                            { value: "true", label: "Ya" },
                            { value: "false", label: "Tidak" },
                          ]}
                          placeholder="Semua"
                        />
                      </div>
                    );
                  }
                  const ipmiDim = IPMI_DIMENSIONS.find((d) => d.key === f.key);
                  if (ipmiDim) {
                    const selected = Array.isArray(val) ? val : [];
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label} (Ceklis Indikator)
                        </label>
                        <MultiCheckSelect
                          values={selected}
                          onChange={(vals) =>
                            setDynamicFilters((prev) => {
                              const next = { ...prev };
                              if (vals.length === 0) delete next[f.key];
                              else next[f.key] = vals;
                              return next;
                            })
                          }
                          options={ipmiDim.indicators.map((ind) => ({
                            value: ind.id,
                            label: ind.label,
                          }))}
                          placeholder={`Pilih indikator ${ipmiDim.label}...`}
                        />
                      </div>
                    );
                  }
                  if (f.field_type === "number" || f.field_type === "integer") {
                    const range =
                      val && typeof val === "object" && !Array.isArray(val)
                        ? val
                        : {};
                    const bounds = getRangeBounds(f);
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label}
                        </label>
                        <RangeSlider
                          minBound={bounds.min}
                          maxBound={bounds.max}
                          valueMin={
                            range.min !== undefined && range.min !== ""
                              ? Number(range.min)
                              : undefined
                          }
                          valueMax={
                            range.max !== undefined && range.max !== ""
                              ? Number(range.max)
                              : undefined
                          }
                          onChange={(mn, mx) =>
                            setDynamicFilters((prev) => {
                              const next = { ...prev };
                              if (mn === undefined && mx === undefined) {
                                delete next[f.key];
                              } else {
                                next[f.key] = {
                                  ...(mn !== undefined ? { min: String(mn) } : {}),
                                  ...(mx !== undefined ? { max: String(mx) } : {}),
                                };
                              }
                              return next;
                            })
                          }
                        />
                      </div>
                    );
                  }
                  return (
                    <div key={f.key}>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        {f.label}
                      </label>
                      <input
                        type={f.field_type === "date" ? "date" : "text"}
                        placeholder={`Filter ${f.label.toLowerCase()}...`}
                        value={typeof val === "string" ? val : ""}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDynamicFilters((prev) => {
                            const next = { ...prev };
                            if (!v) delete next[f.key];
                            else next[f.key] = v;
                            return next;
                          });
                        }}
                        className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-xs"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Map Container */}
      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-2.5 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 text-purple-500" />
            <span>
              Menampilkan{" "}
              <strong className="text-[var(--heading-text)]">
                {formatNumber(points.length)}
              </strong>{" "}
              titik {label} berkoordinat (semua titik tanpa limitasi)
            </span>
          </div>
          {loading && <span className="text-emerald-500">Memuat titik...</span>}
        </div>
        <div ref={mapElRef} className="h-[580px] w-full" />
      </div>
    </div>
  );
}
