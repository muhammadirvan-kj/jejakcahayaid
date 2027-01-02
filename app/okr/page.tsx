"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Pencil,
  Plus,
  Save,
  Settings2,
  SlidersHorizontal,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { formatNumber } from "@/lib/utils";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

interface PeriodRow {
  id: string;
  year: number;
  quarter: number | null;
  label: string;
  status: string;
}

interface ObjectiveRow {
  id: string;
  period_id: string;
  region_level: string;
  title: string;
  description: string | null;
  weight: string;
  status: string;
}

interface KrRow {
  id: string;
  objective_id: string;
  title: string;
  unit: string | null;
  data_source: string;
  field_key: string | null;
  target: string;
  weight: string;
}

interface KrSummary {
  id: string;
  objective_id: string;
  title: string;
  measure_type: string;
  unit: string | null;
  data_source: string;
  field_id: string | null;
  field_key: string | null;
  weight: number;
  global_target: number;
  parent_target: number | null;
  allocated_target: number;
  total_actual: number;
  pct: number | null;
}

interface RegionKrItem {
  kr_id: string;
  target: number;
  actual: number;
  pct: number | null;
}

interface LeaderboardRow {
  rank: number | null;
  region_code: string;
  region_name: string;
  region_level: number;
  region_type: string;
  has_children: boolean;
  weighted_score: number | null;
  status: "on_track" | "at_risk" | "off_track" | "no_target";
  total_target: number;
  total_actual: number;
  krs: RegionKrItem[];
}

interface BreadcrumbItem {
  code: string | null;
  name: string;
  level: number;
}

interface LeaderboardResponse {
  parent_region_code: string | null;
  breadcrumbs: BreadcrumbItem[];
  summary: {
    total_regions: number;
    regions_with_target: number;
    on_track_count: number;
    at_risk_count: number;
    off_track_count: number;
    no_target_count: number;
    overall_score: number | null;
    child_level: number;
  };
  kr_summaries: KrSummary[];
  rows: LeaderboardRow[];
  user_scope: {
    role: string;
    region_code: string | null;
    can_manage_master: boolean;
    can_edit_targets: boolean;
  };
}

type ActiveTab = "leaderboard" | "targets" | "master";

function getScoreBadgeClass(score: number | null): string {
  if (score === null) {
    return "border-[var(--border-color)] bg-[var(--bg-hover)] text-[var(--text-muted)]";
  }
  if (score >= 80) {
    return "border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
  }
  if (score >= 40) {
    return "border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-400";
  }
  return "border-red-500/30 bg-red-500/15 text-red-600 dark:text-red-400";
}

function getBarColor(score: number | null): string {
  if (score === null) return "bg-slate-400/40";
  if (score >= 80) return "bg-emerald-500";
  if (score >= 40) return "bg-amber-500";
  return "bg-red-500";
}

function getLevelLabel(level: number): string {
  if (level === 1) return "Provinsi";
  if (level === 2) return "Kabupaten/Kota";
  if (level === 3) return "Kecamatan";
  return "Desa/Kelurahan";
}

export default function OkrPage() {
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState<ActiveTab>("leaderboard");

  // Master data state
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [objectives, setObjectives] = useState<ObjectiveRow[]>([]);
  const [krs, setKrs] = useState<KrRow[]>([]);
  const [loadingMaster, setLoadingMaster] = useState(true);

  // Filter global
  const [periodFilter, setPeriodFilter] = useState("");
  const [objFilter, setObjFilter] = useState("");

  // Leaderboard & Drill-down state
  const [parentCode, setParentCode] = useState<string | null>(null);
  const [lbData, setLbData] = useState<LeaderboardResponse | null>(null);
  const [loadingLb, setLoadingLb] = useState(true);
  const [lbError, setLbError] = useState<string | null>(null);

  const [lbSearch, setLbSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [lbPage, setLbPage] = useState(1);
  const [lbPageSize, setLbPageSize] = useState(15);

  // Tab 2: Alokasi Target Wilayah state
  const [targetSearch, setTargetSearch] = useState("");
  const [draftTargets, setDraftTargets] = useState<Record<string, string>>({});
  const [savingTargets, setSavingTargets] = useState(false);
  const [targetNotice, setTargetNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Tab 3: Master KR state
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [showKrForm, setShowKrForm] = useState(false);
  const [editKrId, setEditKrId] = useState<string | null>(null);
  const [krObjId, setKrObjId] = useState("");
  const [krTitle, setKrTitle] = useState("");
  const [krTarget, setKrTarget] = useState("100");
  const [krUnit, setKrUnit] = useState("masjid");
  const [krWeight, setKrWeight] = useState("25");
  const [saving, setSaving] = useState(false);

  const loadMaster = useCallback(async () => {
    setLoadingMaster(true);
    try {
      const res = await fetch("/api/okr");
      const json = await res.json();
      setPeriods(json.periods ?? []);
      setObjectives(json.objectives ?? []);
      setKrs(json.keyResults ?? []);
      if (!krObjId && json.objectives?.[0]?.id) {
        setKrObjId(json.objectives[0].id);
      }
    } finally {
      setLoadingMaster(false);
    }
  }, [krObjId]);

  const loadLeaderboard = useCallback(async () => {
    setLoadingLb(true);
    setLbError(null);
    try {
      const params = new URLSearchParams();
      if (periodFilter) params.set("period_id", periodFilter);
      if (objFilter) params.set("objective_id", objFilter);
      if (parentCode) params.set("parent_code", parentCode);

      const res = await fetch(`/api/okr/leaderboard?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setLbError(json.error || "Gagal memuat leaderboard OKR.");
        return;
      }
      setLbData(json);
      setDraftTargets({});
    } catch {
      setLbError("Terjadi kesalahan jaringan saat memuat leaderboard OKR.");
    } finally {
      setLoadingLb(false);
    }
  }, [periodFilter, objFilter, parentCode]);

  useEffect(() => {
    void loadMaster();
  }, [loadMaster]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const objMap = useMemo(
    () => new Map(objectives.map((o) => [o.id, o])),
    [objectives]
  );

  // Filtered Leaderboard Rows
  const filteredLbRows = useMemo(() => {
    const rows = lbData?.rows ?? [];
    const term = lbSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (
        term &&
        !r.region_name.toLowerCase().includes(term) &&
        !r.region_code.toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [lbData, lbSearch, statusFilter]);

  const paginatedLbRows = useMemo(() => {
    const start = (lbPage - 1) * lbPageSize;
    return filteredLbRows.slice(start, start + lbPageSize);
  }, [filteredLbRows, lbPage, lbPageSize]);

  // Filtered Target Allocation Rows (sort alphabetically by region name for easy input)
  const filteredTargetRows = useMemo(() => {
    const rows = [...(lbData?.rows ?? [])].sort((a, b) =>
      a.region_name.localeCompare(b.region_name, "id")
    );
    const term = targetSearch.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (r) =>
        r.region_name.toLowerCase().includes(term) ||
        r.region_code.toLowerCase().includes(term)
    );
  }, [lbData, targetSearch]);

  const dirtyCount = Object.keys(draftTargets).length;

  const handleDraftChange = (
    regionCode: string,
    krId: string,
    value: string,
    originalValue: number
  ) => {
    const key = `${regionCode}:${krId}`;
    setTargetNotice(null);
    setDraftTargets((prev) => {
      const next = { ...prev };
      if (value === String(originalValue)) {
        delete next[key];
      } else {
        next[key] = value;
      }
      return next;
    });
  };

  const handleSaveTargets = async () => {
    const entries = Object.entries(draftTargets);
    if (entries.length === 0) return;

    const ok = await confirm({
      title: "Konfirmasi Simpan Alokasi Target",
      description: `Simpan ${entries.length} alokasi target OKR wilayah sekarang?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;

    setSavingTargets(true);
    setTargetNotice(null);
    try {
      const payload = entries.map(([key, val]) => {
        const [region_code, key_result_id] = key.split(":");
        return {
          region_code,
          key_result_id,
          target_value: Math.max(0, Number(val) || 0),
        };
      });

      const res = await fetch("/api/okr/targets", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targets: payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        setTargetNotice({
          type: "error",
          text: json.error || "Gagal menyimpan target wilayah.",
        });
        return;
      }
      setTargetNotice({
        type: "success",
        text: `Berhasil menyimpan ${payload.length} alokasi target wilayah.`,
      });
      await loadLeaderboard();
    } catch {
      setTargetNotice({
        type: "error",
        text: "Terjadi kesalahan jaringan saat menyimpan target.",
      });
    } finally {
      setSavingTargets(false);
    }
  };

  // Filtered Master KRs
  const filteredMasterKrs = useMemo(() => {
    const term = q.trim().toLowerCase();
    return krs.filter((kr) => {
      if (objFilter && kr.objective_id !== objFilter) return false;
      if (
        term &&
        !kr.title.toLowerCase().includes(term) &&
        !(kr.field_key || kr.data_source).toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [krs, q, objFilter]);

  const paginatedMasterKrs = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredMasterKrs.slice(start, start + pageSize);
  }, [filteredMasterKrs, page, pageSize]);

  const resetForm = () => {
    setEditKrId(null);
    setKrTitle("");
    setKrTarget("100");
    setKrUnit("masjid");
    setKrWeight("25");
    setShowKrForm(false);
  };

  const openEdit = (kr: KrRow) => {
    setEditKrId(kr.id);
    setKrObjId(kr.objective_id);
    setKrTitle(kr.title);
    setKrTarget(String(kr.target));
    setKrUnit(kr.unit || "masjid");
    setKrWeight(String(kr.weight));
    setShowKrForm(true);
  };

  const handleSubmitKr = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirm({
      title: editKrId ? "Konfirmasi Simpan Perubahan KR" : "Konfirmasi Tambah Key Result",
      description: editKrId
        ? `Simpan perubahan Key Result "${krTitle}"?`
        : `Tambahkan Key Result baru "${krTitle}"?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const url = editKrId ? `/api/okr/${editKrId}` : "/api/okr";
      const method = editKrId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "kr",
          objective_id: krObjId,
          title: krTitle,
          target: Number(krTarget),
          unit: krUnit,
          weight: Number(krWeight),
        }),
      });
      if (res.ok) {
        resetForm();
        await Promise.all([loadMaster(), loadLeaderboard()]);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteKr = async (kr: KrRow) => {
    const ok = await confirm({
      title: "Hapus Key Result",
      description: `Hapus Key Result "${kr.title}"?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/okr/${kr.id}?entity=kr`, { method: "DELETE" });
    if (res.ok) {
      toast.success(`Key Result "${kr.title}" berhasil dihapus.`);
      await Promise.all([loadMaster(), loadLeaderboard()]);
    } else {
      toast.error("Gagal menghapus Key Result.");
    }
  };

  const handleDrillDown = (code: string | null) => {
    setParentCode(code);
    setLbPage(1);
    setLbSearch("");
    setTargetSearch("");
    setTargetNotice(null);
  };

  const userScope = lbData?.user_scope;
  const isBreadcrumbLocked = (bcCode: string | null) => {
    if (!userScope?.region_code) return false;
    if (
      userScope.role !== "admin_provinsi" &&
      userScope.role !== "admin_kabkota"
    ) {
      return false;
    }
    if (!bcCode) return true;
    return !bcCode.startsWith(userScope.region_code);
  };

  const inputClass =
    "h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  const childLevelLabel = getLevelLabel(lbData?.summary.child_level ?? 1);

  return (
    <div className="space-y-5">
      {/* Header Periode & Filter Global */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-emerald-500" />
            <div>
              <h1 className="font-[family-name:var(--font-cabin)] text-lg font-bold text-[var(--heading-text)]">
                Cascading OKR & Leaderboard Wilayah
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                Pantau capaian berjenjang Nasional → Provinsi → Kab/Kota → Kecamatan
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchableSelect
            value={periodFilter}
            onChange={(v) => {
              setPeriodFilter(v);
              setLbPage(1);
            }}
            options={[
              { value: "", label: "Semua Periode" },
              ...periods.map((p) => ({
                value: p.id,
                label: `${p.label} (${p.status})`,
              })),
            ]}
            placeholder="Semua Periode"
            className="w-48"
          />
          <SearchableSelect
            value={objFilter}
            onChange={(v) => {
              setObjFilter(v);
              setLbPage(1);
              setPage(1);
            }}
            options={[
              { value: "", label: "Semua Objective" },
              ...objectives.map((o) => ({ value: o.id, label: o.title })),
            ]}
            placeholder="Semua Objective"
            className="w-56"
          />
        </div>
      </div>

      {/* 3 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-color)] pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("leaderboard")}
          className={`inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold transition ${
            activeTab === "leaderboard"
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          }`}
        >
          <TrendingUp className="h-4 w-4" />
          Leaderboard & Capaian Wilayah
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("targets")}
          className={`inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold transition ${
            activeTab === "targets"
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Alokasi Target Wilayah
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("master")}
          className={`inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold transition ${
            activeTab === "master"
              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
              : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          }`}
        >
          <Settings2 className="h-4 w-4" />
          Master Key Results ({krs.length})
        </button>
      </div>

      {/* Breadcrumb Drill-Down (tampil di Tab 1 & Tab 2) */}
      {(activeTab === "leaderboard" || activeTab === "targets") && (
        <nav
          aria-label="Breadcrumb wilayah"
          className="flex flex-wrap items-center gap-1.5 rounded-[12px] border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-2.5 text-sm"
        >
          <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">
            Cakupan:
          </span>
          {(lbData?.breadcrumbs ?? [{ code: null, name: "Nasional", level: 0 }]).map(
            (bc, idx, arr) => {
              const isLast = idx === arr.length - 1;
              const locked = isBreadcrumbLocked(bc.code);
              return (
                <React.Fragment key={bc.code ?? "nasional"}>
                  {idx > 0 && (
                    <ChevronRight className="h-3.5 w-3.5 text-[var(--text-dim)]" />
                  )}
                  {isLast || locked ? (
                    <span
                      className={`font-semibold ${
                        isLast
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-[var(--text-dim)]"
                      }`}
                    >
                      {bc.name}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDrillDown(bc.code)}
                      className="font-medium text-[var(--text-muted)] underline-offset-2 hover:text-emerald-500 hover:underline"
                    >
                      {bc.name}
                    </button>
                  )}
                </React.Fragment>
              );
            }
          )}
          <span className="ml-auto text-xs text-[var(--text-muted)]">
            Menampilkan {lbData?.summary.total_regions ?? 0} {childLevelLabel}
          </span>
        </nav>
      )}

      {lbError && (activeTab === "leaderboard" || activeTab === "targets") && (
        <div className="flex items-center gap-2 rounded-[12px] border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {lbError}
        </div>
      )}

      {/* ==================== TAB 1: LEADERBOARD & CAPAIAN ==================== */}
      {activeTab === "leaderboard" && (
        <div className="space-y-5">
          {/* KPI Ringkas Scope Aktif */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Capaian Gabungan Scope
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-[family-name:var(--font-cabin)] text-2xl font-bold text-[var(--heading-text)]">
                  {lbData?.summary.overall_score !== null &&
                  lbData?.summary.overall_score !== undefined
                    ? `${lbData.summary.overall_score}%`
                    : "—"}
                </span>
                <span className="text-xs text-[var(--text-dim)]">
                  tertimbang bobot KR
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
                <div
                  className={`h-full rounded-full ${getBarColor(lbData?.summary.overall_score ?? null)}`}
                  style={{
                    width: `${Math.min(lbData?.summary.overall_score ?? 0, 100)}%`,
                  }}
                />
              </div>
            </div>

            <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                {childLevelLabel} On-Track (≥80%)
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {formatNumber(lbData?.summary.on_track_count ?? 0)}
              </div>
              <div className="mt-1 text-xs text-[var(--text-dim)]">
                dari {formatNumber(lbData?.summary.regions_with_target ?? 0)} bertarget
              </div>
            </div>

            <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Perlu Perhatian (40–79%)
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold text-amber-600 dark:text-amber-400">
                {formatNumber(lbData?.summary.at_risk_count ?? 0)}
              </div>
              <div className="mt-1 text-xs text-[var(--text-dim)]">
                butuh percepatan capaian
              </div>
            </div>

            <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <div className="text-xs font-medium text-[var(--text-muted)]">
                Tertinggal (&lt;40%) / Belum Target
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-[family-name:var(--font-cabin)] text-2xl font-bold text-red-600 dark:text-red-400">
                  {formatNumber(lbData?.summary.off_track_count ?? 0)}
                </span>
                <span className="text-xs text-[var(--text-dim)]">
                  / {formatNumber(lbData?.summary.no_target_count ?? 0)} belum target
                </span>
              </div>
              <div className="mt-1 text-xs text-[var(--text-dim)]">
                set target di tab Alokasi Target
              </div>
            </div>
          </div>

          {/* Breakdown per Key Result di Scope Aktif */}
          {(lbData?.kr_summaries?.length ?? 0) > 0 && (
            <div className="grid gap-3 md:grid-cols-3">
              {lbData!.kr_summaries.map((kr) => {
                const refTarget =
                  kr.parent_target && kr.parent_target > 0
                    ? kr.parent_target
                    : kr.allocated_target > 0
                      ? kr.allocated_target
                      : kr.global_target;
                return (
                  <div
                    key={kr.id}
                    className="rounded-[12px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-[var(--heading-text)] line-clamp-2">
                        {kr.title}
                      </div>
                      <span className="shrink-0 rounded-md border border-[var(--border-color)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                        Bobot {kr.weight}%
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[var(--text-main)]">
                        {formatNumber(kr.total_actual)} / {formatNumber(refTarget)}{" "}
                        {kr.unit ?? ""}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getScoreBadgeClass(kr.pct)}`}
                      >
                        {kr.pct !== null ? `${kr.pct}%` : "—"}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-hover)]">
                      <div
                        className={`h-full rounded-full ${getBarColor(kr.pct)}`}
                        style={{ width: `${Math.min(kr.pct ?? 0, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Filter Toolbar Leaderboard */}
          <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
            <DataTableSearch
              value={lbSearch}
              onChange={(v) => {
                setLbSearch(v);
                setLbPage(1);
              }}
              placeholder={`Cari nama ${childLevelLabel.toLowerCase()}...`}
            />
            <SearchableSelect
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v);
                setLbPage(1);
              }}
              options={[
                { value: "", label: "Semua Status" },
                { value: "on_track", label: "On-Track (≥80%)" },
                { value: "at_risk", label: "Perlu Perhatian (40–79%)" },
                { value: "off_track", label: "Tertinggal (<40%)" },
                { value: "no_target", label: "Belum Ada Target" },
              ]}
              placeholder="Semua Status"
              className="w-52"
            />
          </div>

          {/* Tabel Leaderboard */}
          <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-bold">
                  Leaderboard {childLevelLabel} ({filteredLbRows.length})
                </h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Klik baris wilayah untuk drill-down
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="w-14 px-4 py-3 text-center">Rank</th>
                    <th className="px-4 py-3">{childLevelLabel}</th>
                    {(lbData?.kr_summaries ?? []).map((kr, idx) => (
                      <th key={kr.id} className="px-3 py-3 text-right" title={kr.title}>
                        KR {idx + 1} ({kr.weight}%)
                      </th>
                    ))}
                    <th className="w-44 px-4 py-3">Skor Tertimbang</th>
                    <th className="w-32 px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--table-border)]">
                  {loadingLb && (
                    <tr>
                      <td
                        colSpan={4 + (lbData?.kr_summaries.length ?? 0)}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        Menghitung capaian & leaderboard wilayah...
                      </td>
                    </tr>
                  )}
                  {!loadingLb && paginatedLbRows.length === 0 && (
                    <tr>
                      <td
                        colSpan={4 + (lbData?.kr_summaries.length ?? 0)}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        Tidak ada wilayah yang cocok dengan filter.
                      </td>
                    </tr>
                  )}
                  {!loadingLb &&
                    paginatedLbRows.map((row) => (
                      <tr
                        key={row.region_code}
                        className="hover:bg-[var(--bg-hover)]"
                      >
                        <td className="px-4 py-3 text-center font-semibold text-[var(--text-muted)]">
                          {row.rank !== null ? `#${row.rank}` : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {row.has_children ? (
                            <button
                              type="button"
                              onClick={() => handleDrillDown(row.region_code)}
                              className="text-left font-semibold text-[var(--heading-text)] hover:text-emerald-500"
                            >
                              {row.region_name}
                              <span className="ml-2 font-mono text-[11px] font-normal text-[var(--text-dim)]">
                                {row.region_code}
                              </span>
                            </button>
                          ) : (
                            <div className="font-semibold text-[var(--heading-text)]">
                              {row.region_name}
                              <span className="ml-2 font-mono text-[11px] font-normal text-[var(--text-dim)]">
                                {row.region_code}
                              </span>
                            </div>
                          )}
                        </td>
                        {row.krs.map((krItem) => (
                          <td
                            key={krItem.kr_id}
                            className="px-3 py-3 text-right text-xs"
                          >
                            <div className="font-medium text-[var(--text-main)]">
                              {formatNumber(krItem.actual)} /{" "}
                              {formatNumber(krItem.target)}
                            </div>
                            <div className="text-[11px] text-[var(--text-dim)]">
                              {krItem.pct !== null ? `${krItem.pct}%` : "—"}
                            </div>
                          </td>
                        ))}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-hover)]">
                              <div
                                className={`h-full rounded-full ${getBarColor(row.weighted_score)}`}
                                style={{
                                  width: `${Math.min(row.weighted_score ?? 0, 100)}%`,
                                }}
                              />
                            </div>
                            <span
                              className={`inline-flex min-w-[54px] justify-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${getScoreBadgeClass(row.weighted_score)}`}
                            >
                              {row.weighted_score !== null
                                ? `${row.weighted_score}%`
                                : "—"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {row.has_children ? (
                            <button
                              type="button"
                              onClick={() => handleDrillDown(row.region_code)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400"
                            >
                              Drill-Down
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <Link
                              href={`/direktori/mosque?kec=${encodeURIComponent(row.region_code)}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)]"
                            >
                              Direktori
                              <ExternalLink className="h-3 w-3" />
                            </Link>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              total={filteredLbRows.length}
              page={lbPage}
              pageSize={lbPageSize}
              onPageChange={setLbPage}
              onPageSizeChange={setLbPageSize}
            />
          </section>
        </div>
      )}

      {/* ==================== TAB 2: ALOKASI TARGET WILAYAH ==================== */}
      {activeTab === "targets" && (
        <div className="space-y-4">
          {/* Ringkasan Alokasi vs Target Induk */}
          {(lbData?.kr_summaries?.length ?? 0) > 0 && (
            <div className="grid gap-3 md:grid-cols-3">
              {lbData!.kr_summaries.map((kr) => {
                const parentRef =
                  kr.parent_target !== null ? kr.parent_target : kr.global_target;
                const diff = parentRef - kr.allocated_target;
                return (
                  <div
                    key={kr.id}
                    className="rounded-[12px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4"
                  >
                    <div className="text-xs font-semibold text-[var(--heading-text)] line-clamp-1">
                      {kr.title}
                    </div>
                    <div className="mt-2 flex items-baseline justify-between text-xs">
                      <span className="text-[var(--text-muted)]">
                        Total Dialokasikan:
                      </span>
                      <span className="font-bold text-[var(--heading-text)]">
                        {formatNumber(kr.allocated_target)} {kr.unit ?? ""}
                      </span>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between text-xs">
                      <span className="text-[var(--text-muted)]">
                        {kr.parent_target !== null
                          ? "Target Wilayah Induk:"
                          : "Target Global:"}
                      </span>
                      <span className="font-medium text-[var(--text-main)]">
                        {formatNumber(parentRef)} {kr.unit ?? ""}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[11px] font-medium">
                      {diff > 0 ? (
                        <span className="text-amber-600 dark:text-amber-400">
                          Sisa belum dialokasikan: {formatNumber(diff)}
                        </span>
                      ) : diff < 0 ? (
                        <span className="text-sky-600 dark:text-sky-400">
                          Melebihi target induk: +{formatNumber(Math.abs(diff))}
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Alokasi pas 100% dengan target induk
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Toolbar Alokasi Target */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
            <DataTableSearch
              value={targetSearch}
              onChange={setTargetSearch}
              placeholder={`Cari ${childLevelLabel.toLowerCase()} untuk diatur targetnya...`}
            />
            <div className="flex items-center gap-2">
              {!userScope?.can_edit_targets ? (
                <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                  Mode Read-Only (role Anda tidak dapat mengubah target)
                </span>
              ) : (
                <button
                  type="button"
                  disabled={dirtyCount === 0 || savingTargets}
                  onClick={handleSaveTargets}
                  className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {savingTargets
                    ? "Menyimpan..."
                    : `Simpan Perubahan (${dirtyCount})`}
                </button>
              )}
            </div>
          </div>

          {targetNotice && (
            <div
              className={`rounded-[12px] border px-4 py-3 text-sm ${
                targetNotice.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
              }`}
            >
              {targetNotice.text}
            </div>
          )}

          {/* Tabel Inline Edit Alokasi Target */}
          <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-emerald-500" />
                <h2 className="text-sm font-bold">
                  Alokasi Target per {childLevelLabel} ({filteredTargetRows.length})
                </h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Klik nama wilayah untuk memecah target ke level di bawahnya
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">No</th>
                    <th className="px-4 py-3">{childLevelLabel}</th>
                    {(lbData?.kr_summaries ?? []).map((kr, idx) => (
                      <th key={kr.id} className="px-3 py-3" title={kr.title}>
                        <div>KR {idx + 1}</div>
                        <div className="text-[10px] font-normal normal-case text-[var(--text-dim)]">
                          {kr.unit || "target"}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--table-border)]">
                  {loadingLb && (
                    <tr>
                      <td
                        colSpan={2 + (lbData?.kr_summaries.length ?? 0)}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        Memuat daftar wilayah...
                      </td>
                    </tr>
                  )}
                  {!loadingLb &&
                    filteredTargetRows.map((row, idx) => (
                      <tr
                        key={row.region_code}
                        className="hover:bg-[var(--bg-hover)]"
                      >
                        <td className="px-4 py-2.5 text-center text-xs text-[var(--text-dim)]">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-2.5">
                          {row.has_children ? (
                            <button
                              type="button"
                              onClick={() => handleDrillDown(row.region_code)}
                              className="text-left font-medium text-[var(--heading-text)] hover:text-emerald-500"
                            >
                              {row.region_name}
                              <span className="ml-2 font-mono text-[11px] text-[var(--text-dim)]">
                                {row.region_code}
                              </span>
                            </button>
                          ) : (
                            <span className="font-medium text-[var(--heading-text)]">
                              {row.region_name}
                              <span className="ml-2 font-mono text-[11px] text-[var(--text-dim)]">
                                {row.region_code}
                              </span>
                            </span>
                          )}
                        </td>
                        {row.krs.map((krItem) => {
                          const key = `${row.region_code}:${krItem.kr_id}`;
                          const val =
                            key in draftTargets
                              ? draftTargets[key]
                              : String(krItem.target);
                          const isDirty = key in draftTargets;
                          return (
                            <td key={krItem.kr_id} className="px-3 py-2">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                disabled={!userScope?.can_edit_targets}
                                value={val}
                                onChange={(e) =>
                                  handleDraftChange(
                                    row.region_code,
                                    krItem.kr_id,
                                    e.target.value,
                                    krItem.target
                                  )
                                }
                                className={`h-9 w-28 rounded-lg border px-2.5 text-sm outline-none disabled:opacity-60 ${
                                  isDirty
                                    ? "border-emerald-500 bg-emerald-500/5 font-semibold text-emerald-700 dark:text-emerald-300"
                                    : "border-[var(--border-color)] bg-[var(--input-bg)] text-[var(--text-main)] focus:border-emerald-500"
                                }`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 3: MASTER KEY RESULTS ==================== */}
      {activeTab === "master" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {periods.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5"
              >
                <div>
                  <div className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
                    Periode {p.quarter ? `Kuartal ${p.quarter}` : "Tahunan"}
                  </div>
                  <div className="mt-1 font-[family-name:var(--font-cabin)] text-xl font-bold">
                    {p.label}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" />
                  {p.status}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
            <DataTableSearch
              value={q}
              onChange={(v) => {
                setQ(v);
                setPage(1);
              }}
              placeholder="Cari Key Result atau field sumber..."
            />
            {userScope?.can_manage_master !== false && (
              <button
                type="button"
                onClick={() => (showKrForm ? resetForm() : setShowKrForm(true))}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
              >
                <Plus className="h-4 w-4" />
                {showKrForm ? "Tutup Form" : "Tambah Key Result"}
              </button>
            )}
          </div>

          {showKrForm && (
            <form
              onSubmit={handleSubmitKr}
              className="space-y-4 rounded-[14px] border border-emerald-500/40 bg-[var(--bg-card)] p-5"
            >
              <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">
                {editKrId ? "Edit Key Result" : "Tambah Key Result Baru"}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Objective *
                  </label>
                  <SearchableSelect
                    value={krObjId}
                    onChange={setKrObjId}
                    options={objectives.map((o) => ({
                      value: o.id,
                      label: o.title,
                    }))}
                    placeholder="Pilih Objective"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Judul Key Result *
                  </label>
                  <input
                    value={krTitle}
                    onChange={(e) => setKrTitle(e.target.value)}
                    required
                    placeholder="100 masjid naik ke Level 2"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Target Global
                  </label>
                  <input
                    type="number"
                    value={krTarget}
                    onChange={(e) => setKrTarget(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Satuan
                  </label>
                  <input
                    value={krUnit}
                    onChange={(e) => setKrUnit(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Bobot (%)
                  </label>
                  <input
                    type="number"
                    value={krWeight}
                    onChange={(e) => setKrWeight(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {saving
                    ? "Menyimpan..."
                    : editKrId
                      ? "Simpan Perubahan"
                      : "Simpan Key Result"}
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-[10px] border border-[var(--border-color)] px-4 py-2 text-sm font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
            <div className="flex items-center gap-2 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
              <Target className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-bold">
                Daftar Key Results ({filteredMasterKrs.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">No</th>
                    <th className="px-4 py-3">Key Result</th>
                    <th className="px-4 py-3">Objective</th>
                    <th className="px-4 py-3">Sumber Field</th>
                    <th className="px-4 py-3">Target Global</th>
                    <th className="px-4 py-3">Bobot</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--table-border)]">
                  {loadingMaster && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        Memuat data OKR...
                      </td>
                    </tr>
                  )}
                  {!loadingMaster && paginatedMasterKrs.length === 0 && (
                    <tr>
                      <td
                        colSpan={7}
                        className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                      >
                        Belum ada Key Result yang cocok.
                      </td>
                    </tr>
                  )}
                  {!loadingMaster &&
                    paginatedMasterKrs.map((kr, idx) => (
                      <tr key={kr.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-4 py-3 text-center text-xs text-[var(--text-dim)]">
                          {(page - 1) * pageSize + idx + 1}
                        </td>
                        <td className="px-4 py-3 font-medium text-[var(--heading-text)]">
                          {kr.title}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                          {objMap.get(kr.objective_id)?.title ?? "—"}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-sky-600 dark:text-sky-400">
                          {kr.field_key ?? kr.data_source}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-main)]">
                          {formatNumber(kr.target)} {kr.unit ?? ""}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">
                          {Number(kr.weight)}%
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(kr)}
                              title="Edit"
                              className="rounded-lg border border-[var(--border-color)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteKr(kr)}
                              title="Hapus"
                              className="rounded-lg border border-red-500/30 p-1.5 text-red-500 hover:bg-red-500/10"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <DataTablePagination
              total={filteredMasterKrs.length}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </section>
        </div>
      )}
    </div>
  );
}
