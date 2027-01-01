"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  MapPin,
  Pencil,
  PlusCircle,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  ENTITY_CONFIG,
  STATUS_BADGE,
  type LocationType,
} from "@/lib/constants";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import SimasStagingTable from "@/components/direktori/SimasStagingTable";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { RangeSlider } from "@/components/ui/RangeSlider";
import { MultiCheckSelect } from "@/components/ui/MultiCheckSelect";
import { useRegionScope } from "@/lib/useRegionScope";
import { IPMI_DIMENSIONS } from "@/lib/ipmi";

interface LocationRow {
  id: string;
  name: string;
  address: string | null;
  region_name: string | null;
  region_code: string;
  status: string;
  lat: string | null;
  lng: string | null;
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
  group_label: string | null;
}

type DynamicFilterState = Record<
  string,
  string | string[] | { min?: string; max?: string }
>;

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

export default function DirektoriTypePage() {
  const params = useParams<{ type: string }>();
  const type = (params?.type || "mosque") as LocationType;
  const meta = ENTITY_CONFIG[type] ?? ENTITY_CONFIG.mosque;
  const scope = useRegionScope();

  const [rows, setRows] = useState<LocationRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Core filters
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [provCode, setProvCode] = useState("");
  const [kabCode, setKabCode] = useState("");
  const [kecCode, setKecCode] = useState("");
  const [desaCode, setDesaCode] = useState("");

  useEffect(() => {
    if (scope.loading) return;
    if (scope.isProvAdmin && scope.provCode) {
      setProvCode(scope.provCode);
    } else if (scope.isKabAdmin && scope.provCode && scope.kabCode) {
      setProvCode(scope.provCode);
      setKabCode(scope.kabCode);
    }
  }, [scope.loading, scope.isProvAdmin, scope.isKabAdmin, scope.provCode, scope.kabCode]);

  // Region options
  const [provs, setProvs] = useState<RegionOpt[]>([]);
  const [kabs, setKabs] = useState<RegionOpt[]>([]);
  const [kecs, setKecs] = useState<RegionOpt[]>([]);
  const [desas, setDesas] = useState<RegionOpt[]>([]);

  // Dynamic field definitions & advanced filters
  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [dynamicFilters, setDynamicFilters] = useState<DynamicFilterState>({});
  const [hydrated, setHydrated] = useState(false);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [activeTab, setActiveTab] = useState<"locations" | "simas">("locations");

  const [editRow, setEditRow] = useState<LocationRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editStatus, setEditStatus] = useState("verified");
  const [saving, setSaving] = useState(false);

  // Hydrate filters from URL query string on mount / segment change
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    setQ(sp.get("q") ?? "");
    setStatusFilter(sp.get("status") ?? "");
    setProvCode(sp.get("prov") ?? "");
    setKabCode(sp.get("kab") ?? "");
    setKecCode(sp.get("kec") ?? "");
    setDesaCode(sp.get("desa") ?? "");
    const rawDf = sp.get("df");
    if (rawDf) {
      try {
        const parsed = JSON.parse(rawDf);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          setDynamicFilters(parsed);
          if (Object.keys(parsed).length > 0) setShowAdvanced(true);
        }
      } catch {
        setDynamicFilters({});
      }
    } else {
      setDynamicFilters({});
    }
    setPage(1);
    setHydrated(true);
  }, [type]);

  // Load provinces & dynamic field definitions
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

  // Cascade region fetches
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

  // Clean dynamic filters for API & URL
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

  // Sync filters to URL query params (without triggering Next.js navigation)
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (statusFilter) sp.set("status", statusFilter);
    if (provCode) sp.set("prov", provCode);
    if (kabCode) sp.set("kab", kabCode);
    if (kecCode) sp.set("kec", kecCode);
    if (desaCode) sp.set("desa", desaCode);
    if (activeDynamicCount > 0) {
      sp.set("df", JSON.stringify(cleanedDynamicFilters));
    }
    const qs = sp.toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    window.history.replaceState(null, "", nextUrl);
  }, [
    hydrated,
    q,
    statusFilter,
    provCode,
    kabCode,
    kecCode,
    desaCode,
    activeDynamicCount,
    cleanedDynamicFilters,
  ]);

  const load = useCallback(async () => {
    if (!hydrated) return;
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        type,
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
      if (q.trim()) sp.set("q", q.trim());
      if (statusFilter) sp.set("status", statusFilter);
      if (effectiveRegion) sp.set("region", effectiveRegion);
      if (activeDynamicCount > 0) {
        sp.set("df", JSON.stringify(cleanedDynamicFilters));
      }

      const res = await fetch(`/api/locations?${sp.toString()}`);
      const json = await res.json();
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [
    hydrated,
    type,
    q,
    statusFilter,
    effectiveRegion,
    activeDynamicCount,
    cleanedDynamicFilters,
    page,
    pageSize,
  ]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  const resetAllFilters = () => {
    setQ("");
    setStatusFilter("");
    setProvCode(scope.isProvAdmin || scope.isKabAdmin ? scope.provCode : "");
    setKabCode(scope.isKabAdmin ? scope.kabCode : "");
    setKecCode("");
    setDesaCode("");
    setDynamicFilters({});
    setPage(1);
  };

  const setDynamicValue = (key: string, val: string) => {
    setDynamicFilters((prev) => {
      const next = { ...prev };
      if (!val) delete next[key];
      else next[key] = val;
      return next;
    });
    setPage(1);
  };

  const setDynamicMulti = (key: string, vals: string[]) => {
    setDynamicFilters((prev) => {
      const next = { ...prev };
      if (vals.length === 0) delete next[key];
      else next[key] = vals;
      return next;
    });
    setPage(1);
  };

  const setDynamicRangePair = (key: string, min?: number, max?: number) => {
    setDynamicFilters((prev) => {
      const next = { ...prev };
      if (min === undefined && max === undefined) {
        delete next[key];
      } else {
        next[key] = {
          ...(min !== undefined ? { min: String(min) } : {}),
          ...(max !== undefined ? { max: String(max) } : {}),
        };
      }
      return next;
    });
    setPage(1);
  };

  // Active filter chips
  const activeChips = useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];
    if (q.trim()) {
      chips.push({
        id: "q",
        label: `Cari: "${q.trim()}"`,
        onRemove: () => {
          setQ("");
          setPage(1);
        },
      });
    }
    if (statusFilter) {
      const lbl = STATUS_BADGE[statusFilter]?.label ?? statusFilter;
      chips.push({
        id: "status",
        label: `Status: ${lbl}`,
        onRemove: () => {
          setStatusFilter("");
          setPage(1);
        },
      });
    }
    if (provCode) {
      const name = provs.find((p) => p.code === provCode)?.name ?? provCode;
      chips.push({
        id: "prov",
        label: `Provinsi: ${name}`,
        onRemove: () => {
          setProvCode("");
          setKabCode("");
          setKecCode("");
          setDesaCode("");
          setPage(1);
        },
      });
    }
    if (kabCode) {
      const name = kabs.find((k) => k.code === kabCode)?.name ?? kabCode;
      chips.push({
        id: "kab",
        label: `Kab/Kota: ${name}`,
        onRemove: () => {
          setKabCode("");
          setKecCode("");
          setDesaCode("");
          setPage(1);
        },
      });
    }
    if (kecCode) {
      const name = kecs.find((k) => k.code === kecCode)?.name ?? kecCode;
      chips.push({
        id: "kec",
        label: `Kecamatan: ${name}`,
        onRemove: () => {
          setKecCode("");
          setDesaCode("");
          setPage(1);
        },
      });
    }
    if (desaCode) {
      const name = desas.find((d) => d.code === desaCode)?.name ?? desaCode;
      chips.push({
        id: "desa",
        label: `Desa: ${name}`,
        onRemove: () => {
          setDesaCode("");
          setPage(1);
        },
      });
    }
    for (const [k, v] of Object.entries(cleanedDynamicFilters)) {
      const fd = fieldDefs.find((f) => f.key === k);
      const fname = fd?.label ?? k;
      let valText = "";
      if (typeof v === "string") {
        valText =
          fd?.field_type === "boolean"
            ? v === "true"
              ? "Ya"
              : "Tidak"
            : v;
      } else if (Array.isArray(v)) {
        valText = v.join(", ");
      } else {
        const parts: string[] = [];
        if (v.min !== undefined) parts.push(`≥ ${v.min}`);
        if (v.max !== undefined) parts.push(`≤ ${v.max}`);
        valText = parts.join(" s/d ");
      }
      chips.push({
        id: `df-${k}`,
        label: `${fname}: ${valText}`,
        onRemove: () => {
          setDynamicFilters((prev) => {
            const next = { ...prev };
            delete next[k];
            return next;
          });
          setPage(1);
        },
      });
    }
    return chips;
  }, [
    q,
    statusFilter,
    provCode,
    kabCode,
    kecCode,
    desaCode,
    provs,
    kabs,
    kecs,
    desas,
    cleanedDynamicFilters,
    fieldDefs,
  ]);

  const openEdit = (r: LocationRow) => {
    setEditRow(r);
    setEditName(r.name);
    setEditAddress(r.address || "");
    setEditStatus(r.status);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/locations/${editRow.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          address: editAddress,
          status: editStatus,
        }),
      });
      if (res.ok) {
        setEditRow(null);
        await load();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: LocationRow) => {
    if (!confirm(`Hapus "${r.name}"?`)) return;
    const res = await fetch(`/api/locations/${r.id}`, { method: "DELETE" });
    if (res.ok) await load();
  };

  const exportXlsxUrl = useMemo(() => {
    const sp = new URLSearchParams();
    sp.set("type", type);
    if (q.trim()) sp.set("q", q.trim());
    if (statusFilter) sp.set("status", statusFilter);
    if (provCode) sp.set("prov", provCode);
    if (kabCode) sp.set("kab", kabCode);
    if (kecCode) sp.set("kec", kecCode);
    return `/api/analytics/export?${sp.toString()}`;
  }, [type, q, statusFilter, provCode, kabCode, kecCode]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div>
          <h2 className="text-base font-bold">Direktori {meta.plural}</h2>
          <p className="text-xs text-[var(--text-muted)]">{meta.shortDesc}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={exportXlsxUrl}
            className="inline-flex items-center gap-2 rounded-[10px] border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-sm font-semibold text-emerald-500 hover:bg-emerald-500/20"
          >
            <Download className="h-4 w-4" />
            Export Excel (.xlsx)
          </a>
          <Link
            href={`/kontribusi/tambah?type=${type}`}
            className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
          >
            <PlusCircle className="h-4 w-4" />
            Tambah {meta.label}
          </Link>
        </div>
      </div>

      {type === "mosque" && (
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] pb-2">
          <button
            type="button"
            onClick={() => setActiveTab("locations")}
            className={`rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "locations"
                ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-500"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            Data Masjid (Locations)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("simas")}
            className={`rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "simas"
                ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-500"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            SIMAS Staging
          </button>
        </div>
      )}

      {type === "mosque" && activeTab === "simas" ? (
        <SimasStagingTable />
      ) : (
        <>
          {/* Filter Utama + Region Cascade + Toggle Filter Lanjutan */}
          <div className="space-y-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
            <div className="flex flex-wrap items-center gap-3">
              <DataTableSearch
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setPage(1);
                }}
                placeholder={`Cari nama ${meta.label.toLowerCase()}...`}
              />
              <SearchableSelect
                value={statusFilter}
                onChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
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
                <span>Filter Lanjutan</span>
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
              {activeChips.length > 0 && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] px-3 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Semua
                </button>
              )}
            </div>

            {/* Region Cascade: Provinsi -> Kab/Kota -> Kecamatan -> Desa */}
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
                    setPage(1);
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
                    setPage(1);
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
                  setPage(1);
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
                  setPage(1);
                }}
                options={[
                  { value: "", label: "Semua Desa/Kelurahan" },
                  ...desas.map((d) => ({ value: d.code, label: d.name })),
                ]}
                placeholder={
                  kecCode ? "Semua Desa/Kelurahan" : "Pilih Kecamatan dulu"
                }
                disabled={!kecCode}
              />
            </div>

            {/* Collapsible Panel: Multi-Filter Field Dinamis per Segmen */}
            {showAdvanced && (
              <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-500">
                    Filter Field Dinamis — {meta.plural} ({fieldDefs.length}{" "}
                    atribut)
                  </div>
                  {activeDynamicCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDynamicFilters({});
                        setPage(1);
                      }}
                      className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--heading-text)]"
                    >
                      Hapus filter dinamis
                    </button>
                  )}
                </div>

                {fieldDefs.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    Belum ada field dinamis aktif untuk segmen {meta.label}.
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
                              onChange={(v) => setDynamicValue(f.key, v)}
                              options={[
                                { value: "", label: `Semua ${f.label}` },
                                ...opts,
                              ]}
                              placeholder={`Semua ${f.label}`}
                            />
                          </div>
                        );
                      }

                      if (f.field_type === "multiselect") {
                        const opts = normalizeOptions(f.options);
                        const selected = Array.isArray(val)
                          ? val
                          : typeof val === "string" && val
                            ? [val]
                            : [];
                        return (
                          <div key={f.key}>
                            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                              {f.label} (Multi-Ceklis)
                            </label>
                            <MultiCheckSelect
                              values={selected}
                              onChange={(vals) => setDynamicMulti(f.key, vals)}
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
                              onChange={(v) => setDynamicValue(f.key, v)}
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

                      const ipmiDim = IPMI_DIMENSIONS.find(
                        (d) => d.key === f.key
                      );
                      if (ipmiDim) {
                        const selected = Array.isArray(val)
                          ? val
                          : typeof val === "string" && val
                            ? [val]
                            : [];
                        return (
                          <div key={f.key}>
                            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                              {f.label} (Ceklis Indikator)
                            </label>
                            <MultiCheckSelect
                              values={selected}
                              onChange={(vals) => setDynamicMulti(f.key, vals)}
                              options={ipmiDim.indicators.map((ind) => ({
                                value: ind.id,
                                label: ind.label,
                              }))}
                              placeholder={`Pilih indikator ${ipmiDim.label}...`}
                            />
                          </div>
                        );
                      }

                      if (
                        f.field_type === "number" ||
                        f.field_type === "integer"
                      ) {
                        const range =
                          val && typeof val === "object" && !Array.isArray(val)
                            ? val
                            : {};
                        const bounds = getRangeBounds(f);
                        const curMin =
                          range.min !== undefined && range.min !== ""
                            ? Number(range.min)
                            : undefined;
                        const curMax =
                          range.max !== undefined && range.max !== ""
                            ? Number(range.max)
                            : undefined;
                        return (
                          <div key={f.key}>
                            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                              {f.label}
                            </label>
                            <RangeSlider
                              minBound={bounds.min}
                              maxBound={bounds.max}
                              step={f.field_type === "number" ? 1 : 1}
                              valueMin={curMin}
                              valueMax={curMax}
                              onChange={(mn, mx) =>
                                setDynamicRangePair(f.key, mn, mx)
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
                            onChange={(e) =>
                              setDynamicValue(f.key, e.target.value)
                            }
                            className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-xs"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Active Filter Chips */}
            {activeChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Filter aktif:
                </span>
                {activeChips.map((chip) => (
                  <span
                    key={chip.id}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                  >
                    {chip.label}
                    <button
                      type="button"
                      onClick={chip.onRemove}
                      className="rounded-full p-0.5 hover:bg-emerald-500/20"
                      aria-label={`Hapus filter ${chip.label}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {editRow && (
            <form
              onSubmit={handleSaveEdit}
              className="space-y-4 rounded-[14px] border border-emerald-500/40 bg-[var(--bg-card)] p-5"
            >
              <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">
                Edit {meta.label}
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Nama *
                  </label>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Alamat
                  </label>
                  <input
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Status
                  </label>
                  <SearchableSelect
                    value={editStatus}
                    onChange={setEditStatus}
                    options={[
                      { value: "verified", label: "Terverifikasi" },
                      { value: "pending", label: "Pending" },
                      { value: "needs_revision", label: "Perlu Revisi" },
                      { value: "rejected", label: "Ditolak" },
                    ]}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditRow(null)}
                  className="rounded-[10px] border border-[var(--border-color)] px-4 py-2 text-sm font-medium text-[var(--text-muted)]"
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">No</th>
                    <th className="px-4 py-3">Nama</th>
                    <th className="px-4 py-3">Wilayah</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Koordinat</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--table-border)]">
                  {loading && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        Memuat data {meta.plural.toLowerCase()}...
                      </td>
                    </tr>
                  )}
                  {!loading && rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        {activeChips.length > 0 ? (
                          <>
                            Tidak ada {meta.label.toLowerCase()} yang cocok
                            dengan filter saat ini.
                          </>
                        ) : (
                          <>
                            Belum ada data {meta.label.toLowerCase()}. Tambahkan
                            lewat tombol <strong>Tambah {meta.label}</strong>.
                          </>
                        )}
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    rows.map((r, idx) => {
                      const badge = STATUS_BADGE[r.status] ?? {
                        label: r.status,
                        className: "bg-slate-500/15 text-slate-500",
                      };
                      return (
                        <tr key={r.id} className="hover:bg-[var(--bg-hover)]">
                          <td className="px-4 py-3 text-center text-xs text-[var(--text-dim)]">
                            {(page - 1) * pageSize + idx + 1}
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              href={`/lokasi/${r.id}`}
                              className="font-semibold text-[var(--heading-text)] hover:text-emerald-500 hover:underline"
                            >
                              {r.name}
                            </Link>
                            {r.address && (
                              <div className="text-xs text-[var(--text-muted)]">
                                {r.address}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-[var(--text-muted)]">
                            {r.region_name ?? r.region_code}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                            {r.lat && r.lng ? (
                              <Link
                                href={`/peta/${type}?focus=${r.id}&lat=${r.lat}&lng=${r.lng}`}
                                title="Lihat titik ini di peta"
                                className="inline-flex items-center gap-1 text-emerald-600 hover:underline dark:text-emerald-400"
                              >
                                <MapPin className="h-3 w-3" />
                                {Number(r.lat).toFixed(4)},{" "}
                                {Number(r.lng).toFixed(4)}
                              </Link>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <Link
                                href={`/lokasi/${r.id}`}
                                title="Lihat Detail"
                                className="rounded-lg border border-emerald-500/30 p-1.5 text-emerald-500 hover:bg-emerald-500/10"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Link>
                              <button
                                type="button"
                                onClick={() => openEdit(r)}
                                title="Edit"
                                className="rounded-lg border border-[var(--border-color)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(r)}
                                title="Hapus"
                                className="rounded-lg border border-red-500/30 p-1.5 text-red-500 hover:bg-red-500/10"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              total={total}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </>
      )}
    </div>
  );
}
