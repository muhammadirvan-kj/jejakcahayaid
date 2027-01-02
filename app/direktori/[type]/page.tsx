"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";
import {
  Camera,
  CheckCircle2,
  CircleDashed,
  Download,
  Eye,
  MapPin,
  Pencil,
  PlusCircle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import {
  ENTITY_CONFIG,
  STATUS_BADGE,
  type LocationType,
} from "@/lib/constants";
import { formatNumber } from "@/lib/utils";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import SimasStagingTable from "@/components/direktori/SimasStagingTable";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  DynamicFilterModal,
  type DynamicFieldDef,
  type DynamicFilterState,
} from "@/components/ui/DynamicFilterModal";
import { useRegionScope } from "@/lib/useRegionScope";

interface LocationRow {
  id: string;
  name: string;
  address: string | null;
  region_name: string | null;
  prov_name?: string | null;
  kab_name?: string | null;
  kec_name?: string | null;
  region_code: string;
  status: string;
  lat: string | null;
  lng: string | null;
  phone?: string | null;
  has_photo?: boolean;
  is_marked?: boolean;
  level_masjid?: string | null;
  skor_ipmi_total?: number | null;
  nama_kontak_dkm?: string | null;
  nomor_kontak_dkm?: string | null;
}

interface RegionOpt {
  code: string;
  name: string;
}

export default function DirektoriTypePage() {
  const confirm = useConfirm();
  const params = useParams<{ type: string }>();
  const type = (params?.type || "mosque") as LocationType;
  const meta = ENTITY_CONFIG[type] ?? ENTITY_CONFIG.mosque;
  const scope = useRegionScope();

  const [rows, setRows] = useState<LocationRow[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({ total: 0, marked: 0, unmarked: 0 });
  const [loading, setLoading] = useState(true);

  // Core filters
  const [searchInput, setSearchInput] = useState("");
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [markedFilter, setMarkedFilter] = useState<"" | "marked" | "unmarked">("");
  const [photoFilter, setPhotoFilter] = useState<"" | "true" | "false">("");
  const [contactFilter, setContactFilter] = useState<"" | "true" | "false">("");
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
  const [fieldDefs, setFieldDefs] = useState<DynamicFieldDef[]>([]);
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
    const initialQ = sp.get("q") ?? "";
    setSearchInput(initialQ);
    setQ(initialQ);
    setStatusFilter(sp.get("status") ?? "");
    const hp = sp.get("has_photo");
    setPhotoFilter(hp === "true" || hp === "false" ? hp : "");
    const hc = sp.get("has_contact");
    setContactFilter(hc === "true" || hc === "false" ? hc : "");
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
    if (photoFilter) sp.set("has_photo", photoFilter);
    if (contactFilter) sp.set("has_contact", contactFilter);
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
    photoFilter,
    contactFilter,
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
      if (markedFilter) sp.set("marked", markedFilter);
      if (photoFilter) sp.set("has_photo", photoFilter);
      if (contactFilter) sp.set("has_contact", contactFilter);
      if (effectiveRegion) sp.set("region", effectiveRegion);
      if (activeDynamicCount > 0) {
        sp.set("df", JSON.stringify(cleanedDynamicFilters));
      }

      const res = await fetch(`/api/locations?${sp.toString()}`);
      const json = await res.json();
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
      if (json.summary) setSummary(json.summary);
    } finally {
      setLoading(false);
    }
  }, [
    hydrated,
    type,
    q,
    statusFilter,
    markedFilter,
    photoFilter,
    contactFilter,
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

  const applySearch = () => {
    setQ(searchInput.trim());
    setPage(1);
  };

  const resetAllFilters = () => {
    setSearchInput("");
    setQ("");
    setStatusFilter("");
    setMarkedFilter("");
    setPhotoFilter("");
    setContactFilter("");
    setProvCode(scope.isProvAdmin || scope.isKabAdmin ? scope.provCode : "");
    setKabCode(scope.isKabAdmin ? scope.kabCode : "");
    setKecCode("");
    setDesaCode("");
    setDynamicFilters({});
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
          setSearchInput("");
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
    if (photoFilter) {
      chips.push({
        id: "has_photo",
        label: photoFilter === "true" ? "Foto: Ada Foto" : "Foto: Tanpa Foto",
        onRemove: () => {
          setPhotoFilter("");
          setPage(1);
        },
      });
    }
    if (contactFilter) {
      chips.push({
        id: "has_contact",
        label:
          contactFilter === "true"
            ? "Kontak: Tersedia"
            : "Kontak: Belum Ada",
        onRemove: () => {
          setContactFilter("");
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
    photoFilter,
    contactFilter,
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
    const ok = await confirm({
      title: "Konfirmasi Simpan Perubahan",
      description: `Simpan perubahan data lokasi "${editName.trim() || editRow.name}"?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;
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
        const updatedId = editRow.id;
        const nextName = editName.trim();
        const nextAddr = editAddress.trim() || null;
        const nextStatus = editStatus;
        setRows((prev) =>
          prev.map((row) =>
            row.id === updatedId
              ? { ...row, name: nextName, address: nextAddr, status: nextStatus }
              : row
          )
        );
        setEditRow(null);
        toast.success(`Perubahan "${nextName}" berhasil disimpan.`);
      } else {
        toast.error("Gagal menyimpan perubahan lokasi.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRevertMarking = async (r: LocationRow) => {
    const ok = await confirm({
      title: "Batalkan Status Termarking",
      description: `Kembalikan status "${r.name}" menjadi Belum Termarking? Data level & skor IPMI pada lokasi ini akan di-reset.`,
      confirmLabel: "Ya, Revert",
      cancelLabel: "Tidak",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/marking/${r.id}`, { method: "DELETE" });
    if (res.ok) {
      setRows((prev) =>
        markedFilter === "marked"
          ? prev.filter((row) => row.id !== r.id)
          : prev.map((row) =>
              row.id === r.id
                ? {
                    ...row,
                    is_marked: false,
                    level_masjid: null,
                    skor_ipmi_total: null,
                  }
                : row
            )
      );
      setSummary((prev) => ({
        ...prev,
        marked: Math.max(0, prev.marked - 1),
        unmarked: prev.unmarked + 1,
      }));
      if (markedFilter === "marked") {
        setTotal((prev) => Math.max(0, prev - 1));
      }
      toast.success(`Status marking "${r.name}" berhasil di-revert.`);
    } else {
      toast.error("Gagal membatalkan status marking.");
    }
  };

  const handleDelete = async (r: LocationRow) => {
    const ok = await confirm({
      title: "Hapus Lokasi",
      description: `Hapus "${r.name}" dari direktori?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/locations/${r.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success(`"${r.name}" berhasil dihapus.`);
      await load();
    } else {
      toast.error("Gagal menghapus lokasi.");
    }
  };

  const exportXlsxUrl = useMemo(() => {
    const sp = new URLSearchParams();
    sp.set("type", type);
    if (q.trim()) sp.set("q", q.trim());
    if (statusFilter) sp.set("status", statusFilter);
    if (photoFilter) sp.set("has_photo", photoFilter);
    if (contactFilter) sp.set("has_contact", contactFilter);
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
          {/* Scorecard Ringkas: Total, Sudah Termarking, Belum Termarking */}
          <div className="grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setMarkedFilter("");
                setPage(1);
              }}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                markedFilter === ""
                  ? "border-emerald-500/50 bg-[var(--bg-card)] ring-1 ring-emerald-500/30"
                  : "border-[var(--border-color)] bg-[var(--bg-card)] hover:border-[var(--text-muted)]"
              }`}
            >
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                Total {meta.plural}
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-xl font-bold">
                {loading && summary.total === 0 ? (
                  <span className="inline-block h-5 w-20 animate-pulse rounded-md bg-[var(--bg-hover)]" />
                ) : (
                  formatNumber(summary.total)
                )}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setMarkedFilter((c) => (c === "marked" ? "" : "marked"));
                setPage(1);
              }}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                markedFilter === "marked"
                  ? "border-purple-500 bg-purple-500/15 ring-1 ring-purple-500/40"
                  : "border-purple-500/30 bg-purple-500/5 hover:bg-purple-500/10"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-purple-600 dark:text-purple-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Sudah Termarking
                </span>
                <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px]">
                  {loading
                    ? "..."
                    : `${summary.total > 0 ? Math.round((summary.marked / summary.total) * 100) : 0}%`}
                </span>
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-xl font-bold">
                {loading && summary.total === 0 ? (
                  <span className="inline-block h-5 w-16 animate-pulse rounded-md bg-purple-500/15" />
                ) : (
                  formatNumber(summary.marked)
                )}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setMarkedFilter((c) => (c === "unmarked" ? "" : "unmarked"));
                setPage(1);
              }}
              className={`rounded-xl border p-3.5 text-left transition-all ${
                markedFilter === "unmarked"
                  ? "border-slate-500 bg-slate-500/15 ring-1 ring-slate-500/40"
                  : "border-[var(--border-color)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)]"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <CircleDashed className="h-3.5 w-3.5" />
                  Belum Termarking
                </span>
                <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px]">
                  {loading
                    ? "..."
                    : `${summary.total > 0 ? Math.round((summary.unmarked / summary.total) * 100) : 0}%`}
                </span>
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-xl font-bold">
                {loading && summary.total === 0 ? (
                  <span className="inline-block h-5 w-20 animate-pulse rounded-md bg-[var(--bg-hover)]" />
                ) : (
                  formatNumber(summary.unmarked)
                )}
              </div>
            </button>
          </div>

          {/* Filter Utama + Region Cascade + Modal Filter Lanjutan */}
          <div className="space-y-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <DataTableSearch
                value={searchInput}
                onChange={setSearchInput}
                onSubmit={applySearch}
                placeholder={`Cari nama ${meta.label.toLowerCase()} (tekan Enter atau klik Cari)...`}
              />
              <button
                type="button"
                onClick={applySearch}
                className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-emerald-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                <Search className="h-3.5 w-3.5" />
                Cari
              </button>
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
                    onClick={() => {
                      setMarkedFilter(opt.value);
                      setPage(1);
                    }}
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
                className="w-40"
              />
              <SearchableSelect
                value={photoFilter}
                onChange={(v) => {
                  setPhotoFilter(v as "" | "true" | "false");
                  setPage(1);
                }}
                options={[
                  { value: "", label: "Semua Foto" },
                  { value: "true", label: "Ada Foto" },
                  { value: "false", label: "Tanpa Foto" },
                ]}
                placeholder="Semua Foto"
                className="w-36"
              />
              <SearchableSelect
                value={contactFilter}
                onChange={(v) => {
                  setContactFilter(v as "" | "true" | "false");
                  setPage(1);
                }}
                options={[
                  { value: "", label: "Semua Kontak" },
                  { value: "true", label: "Kontak Tersedia" },
                  { value: "false", label: "Belum Ada Kontak" },
                ]}
                placeholder="Semua Kontak"
                className="w-44"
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
              {(activeChips.length > 0 || markedFilter || photoFilter || contactFilter || searchInput.trim()) && (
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

            {/* Modal Pop-up Compact untuk Filter Dinamis */}
            <DynamicFilterModal
              open={showAdvanced}
              onClose={() => setShowAdvanced(false)}
              label={meta.plural}
              type={type}
              fieldDefs={fieldDefs}
              dynamicFilters={dynamicFilters}
              onChange={(updater) => {
                setDynamicFilters(updater);
                setPage(1);
              }}
              onReset={() => {
                setDynamicFilters({});
                setPage(1);
              }}
            />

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
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">No</th>
                    <th className="px-4 py-3">Nama</th>
                    <th className="px-4 py-3">Provinsi</th>
                    <th className="px-4 py-3">Kab / Kota</th>
                    <th className="px-4 py-3">Kecamatan / Desa</th>
                    {type === "mosque" && (
                      <th className="px-4 py-3">Kontak DKM</th>
                    )}
                    <th className="px-4 py-3">Marking &amp; Level</th>
                    <th className="px-4 py-3">Verifikasi</th>
                    <th className="px-4 py-3">Koordinat</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--table-border)]">
                  {loading && rows.length > 0 && (
                    <tr className="bg-emerald-500/5">
                      <td
                        colSpan={type === "mosque" ? 10 : 9}
                        className="px-4 py-2 text-center"
                      >
                        <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-600">
                          <span className="h-3 w-3 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                          Memperbarui daftar {meta.plural.toLowerCase()}...
                        </div>
                      </td>
                    </tr>
                  )}
                  {loading && rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={type === "mosque" ? 10 : 9}
                        className="px-6 py-12 text-center"
                      >
                        <div className="mx-auto flex max-w-sm flex-col items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10">
                            <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-[var(--heading-text)]">
                              Memuat data {meta.plural.toLowerCase()}...
                            </p>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              Menyiapkan daftar lokasi, status verifikasi, dan ringkasan marking.
                            </p>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                  {!loading && rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={type === "mosque" ? 10 : 9}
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
                  {rows.length > 0 &&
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
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/lokasi/${r.id}`}
                                className="font-semibold text-[var(--heading-text)] hover:text-emerald-500 hover:underline"
                              >
                                {r.name}
                              </Link>
                              {r.has_photo && (
                                <span
                                  title="Lokasi ini memiliki foto"
                                  className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-300"
                                >
                                  <Camera className="h-2.5 w-2.5" />
                                  Foto
                                </span>
                              )}
                            </div>
                            {r.address && (
                              <div className="text-xs text-[var(--text-muted)]">
                                {r.address}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--text-main)]">
                            {r.prov_name ?? "—"}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--text-main)]">
                            {r.kab_name ?? "—"}
                          </td>
                          <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                            {r.kec_name && r.region_name && r.region_name !== r.kec_name ? (
                              <>
                                <div className="font-medium text-[var(--text-main)]">
                                  Kec. {r.kec_name}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)]">
                                  Desa/Kel. {r.region_name}
                                </div>
                              </>
                            ) : (
                              r.kec_name ?? r.region_name ?? r.region_code
                            )}
                          </td>
                          {type === "mosque" && (
                            <td className="px-4 py-3 text-xs">
                              {r.nama_kontak_dkm || r.nomor_kontak_dkm || r.phone ? (
                                <div className="space-y-0.5">
                                  {r.nama_kontak_dkm && (
                                    <div className="font-medium text-[var(--text-main)]">
                                      {r.nama_kontak_dkm}
                                    </div>
                                  )}
                                  {(r.nomor_kontak_dkm || r.phone) && (
                                    <div className="text-[11px] text-[var(--text-muted)]">
                                      {r.nomor_kontak_dkm || r.phone}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[var(--text-dim)]">—</span>
                              )}
                            </td>
                          )}
                          <td className="px-4 py-3">
                            <div className="flex flex-col items-start gap-1">
                              {r.is_marked ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-600 dark:text-indigo-300">
                                  <CheckCircle2 className="h-2.5 w-2.5" />
                                  Termarking
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                                  <CircleDashed className="h-2.5 w-2.5" />
                                  Belum
                                </span>
                              )}
                              {type === "mosque" && (r.level_masjid || r.skor_ipmi_total != null) && (
                                <span className="text-[11px] text-[var(--text-muted)]">
                                  {r.level_masjid || "Belum pilih level"}
                                  {r.skor_ipmi_total != null
                                    ? ` · IPMI ${Number(r.skor_ipmi_total).toLocaleString("id-ID", { maximumFractionDigits: 1 })}`
                                    : ""}
                                </span>
                              )}
                            </div>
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
                              {r.is_marked && (
                                <button
                                  type="button"
                                  onClick={() => handleRevertMarking(r)}
                                  title="Revert / Batalkan Status Marking"
                                  className="rounded-lg border border-amber-500/40 p-1.5 text-amber-600 hover:bg-amber-500/10"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                              )}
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
