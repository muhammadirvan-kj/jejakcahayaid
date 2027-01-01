"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Map as MapIcon,
  Table2,
  Target,
  X,
} from "lucide-react";
import { formatNumber } from "@/lib/utils";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import MarkingMapWrapper from "@/components/marking/MarkingMapWrapper";
import type { MarkingItem } from "@/components/marking/MarkingMap";

interface Summary {
  total_locations: number;
  marked_level: number;
  level_1_plus: number;
  marked_ipmi: number;
}

interface LeaderboardRow {
  prov_code: string;
  prov_name: string;
  total_masjid: number;
  marked_count: number;
  level_1_plus: number;
  avg_ipmi: number | null;
}

const LEVELS = [
  "Level 0",
  "Level 1",
  "Level 2",
  "Level 3",
  "Level 4",
  "Level 5",
];

const IPMI_DIMS = [
  { key: "ipmi_kelembagaan", label: "Kelembagaan", weight: 15 },
  { key: "ipmi_sdm", label: "SDM Pengurus", weight: 15 },
  { key: "ipmi_dakwah", label: "Dakwah & Ibadah", weight: 15 },
  { key: "ipmi_jamaah", label: "Jamaah", weight: 10 },
  { key: "ipmi_sosial", label: "Sosial", weight: 10 },
  { key: "ipmi_ekonomi", label: "Ekonomi", weight: 15 },
  { key: "ipmi_aset", label: "Aset & Fasilitas", weight: 10 },
  { key: "ipmi_digitalisasi", label: "Digitalisasi", weight: 10 },
];

export default function TugasMarkingPage() {
  const [tab, setTab] = useState<"table" | "map" | "leaderboard">("table");
  const [rows, setRows] = useState<MarkingItem[]>([]);
  const [mapItems, setMapItems] = useState<MarkingItem[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<Summary>({
    total_locations: 0,
    marked_level: 0,
    level_1_plus: 0,
    marked_ipmi: 0,
  });
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [markingFilter, setMarkingFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modal marking state
  const [selected, setSelected] = useState<MarkingItem | null>(null);
  const [formVals, setFormVals] = useState<Record<string, string | boolean>>({});
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadTable = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
      if (q.trim()) sp.set("q", q.trim());
      if (markingFilter) sp.set("marking", markingFilter);
      if (levelFilter) sp.set("level", levelFilter);

      const res = await fetch(`/api/marking?${sp.toString()}`);
      const json = await res.json();
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
      if (json.summary) setSummary(json.summary);
      if (json.leaderboard) setLeaderboard(json.leaderboard);
    } finally {
      setLoading(false);
    }
  }, [q, markingFilter, levelFilter, page, pageSize]);

  const loadMapItems = useCallback(async () => {
    const sp = new URLSearchParams({ limit: "500", offset: "0" });
    if (markingFilter) sp.set("marking", markingFilter);
    const res = await fetch(`/api/marking?${sp.toString()}`);
    const json = await res.json();
    setMapItems(json.data ?? []);
  }, [markingFilter]);

  useEffect(() => {
    const t = setTimeout(() => void loadTable(), 200);
    return () => clearTimeout(t);
  }, [loadTable]);

  useEffect(() => {
    if (tab === "map") void loadMapItems();
  }, [tab, loadMapItems]);

  const openMarking = useCallback(async (item: MarkingItem) => {
    setSelected(item);
    setLoadingDetail(true);
    setFormVals({ level_masjid: item.level_masjid || "Level 1" });
    try {
      const res = await fetch(`/api/marking/${item.id}`);
      const json = await res.json();
      const v = json.values ?? {};
      const next: Record<string, string | boolean> = {
        level_masjid: v.level_masjid || item.level_masjid || "Level 1",
      };
      for (const d of IPMI_DIMS) {
        if (v[d.key] != null) next[d.key] = String(v[d.key]);
      }
      if (v.jumlah_jamaah != null) next.jumlah_jamaah = String(v.jumlah_jamaah);
      if (v.jumlah_pengurus != null) next.jumlah_pengurus = String(v.jumlah_pengurus);
      next.memiliki_sk_dkm = Boolean(v.memiliki_sk_dkm);
      next.punya_unit_ekonomi = Boolean(v.punya_unit_ekonomi);
      next.laporan_keuangan_rutin = Boolean(v.laporan_keuangan_rutin);
      next.butuh_renovasi = Boolean(v.butuh_renovasi);
      setFormVals(next);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const previewIpmi = useMemo(() => {
    let sum = 0;
    let has = false;
    for (const d of IPMI_DIMS) {
      const val = Number(formVals[d.key]);
      if (formVals[d.key] !== "" && formVals[d.key] !== undefined && Number.isFinite(val)) {
        sum += val * (d.weight / 100);
        has = true;
      }
    }
    return has ? Math.round(sum * 10) / 10 : null;
  }, [formVals]);

  const handleSaveMarking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/marking/${selected.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: formVals }),
      });
      if (res.ok) {
        setSelected(null);
        await loadTable();
        if (tab === "map") await loadMapItems();
      }
    } finally {
      setSaving(false);
    }
  };

  const okrTarget = 100;
  const pctLevel = Math.min(100, Math.round((summary.level_1_plus / okrTarget) * 100));
  const pctIpmi = Math.min(100, Math.round((summary.marked_ipmi / okrTarget) * 100));

  return (
    <div className="space-y-5">
      {/* Banner Target OKR & Panduan */}
      <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <Target className="h-3.5 w-3.5" />
              Target OKR Q1 2027 · Admin Provinsi &amp; Kab/Kota
            </div>
            <h2 className="mt-2 font-[family-name:var(--font-cabin)] text-xl font-bold">
              Tugas Marking Levelisasi &amp; Penilaian IPMI Masjid
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              1. Pilih masjid <strong>Belum Di-marking</strong> lewat <strong>Tabel</strong> atau klik titik oranye di <strong>Peta</strong> → 2. Isi Level Masjid (0–5) &amp; 8 dimensi IPMI → 3. Simpan, progres OKR &amp; Leaderboard langsung naik.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:min-w-[300px]">
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-3">
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                Naik Level ≥ 1
              </div>
              <div className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {formatNumber(summary.level_1_plus)} / {okrTarget}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pctLevel}%` }} />
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-3">
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">
                Dinilai IPMI
              </div>
              <div className="mt-1 text-lg font-bold text-sky-600 dark:text-sky-400">
                {formatNumber(summary.marked_ipmi)} / {okrTarget}
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className="h-full rounded-full bg-sky-500" style={{ width: `${pctIpmi}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher Tabs + Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div className="flex items-center gap-1.5 rounded-[10px] bg-[var(--bg-card-subtle)] p-1">
          <button
            type="button"
            onClick={() => setTab("table")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === "table"
                ? "bg-emerald-500 text-white"
                : "text-[var(--text-muted)] hover:text-[var(--heading-text)]"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Daftar Tabel
          </button>
          <button
            type="button"
            onClick={() => setTab("map")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === "map"
                ? "bg-emerald-500 text-white"
                : "text-[var(--text-muted)] hover:text-[var(--heading-text)]"
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Peta Interaktif
          </button>
          <button
            type="button"
            onClick={() => setTab("leaderboard")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
              tab === "leaderboard"
                ? "bg-emerald-500 text-white"
                : "text-[var(--text-muted)] hover:text-[var(--heading-text)]"
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            Leaderboard Wilayah
          </button>
        </div>

        {tab !== "leaderboard" && (
          <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
            {tab === "table" && (
              <DataTableSearch
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setPage(1);
                }}
                placeholder="Cari masjid atau wilayah..."
              />
            )}
            <select
              value={markingFilter}
              onChange={(e) => {
                setMarkingFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
            >
              <option value="">Semua Status Marking</option>
              <option value="unmarked">Belum Di-marking</option>
              <option value="marked">Sudah Di-marking</option>
            </select>
            {tab === "table" && (
              <select
                value={levelFilter}
                onChange={(e) => {
                  setLevelFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
              >
                <option value="">Semua Level</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: TABLE */}
      {tab === "table" && (
        <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="w-12 px-4 py-3 text-center">No</th>
                  <th className="px-4 py-3">Masjid</th>
                  <th className="px-4 py-3">Wilayah</th>
                  <th className="px-4 py-3">Level</th>
                  <th className="px-4 py-3">Skor IPMI</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--table-border)]">
                {loading && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                      Memuat daftar tugas marking...
                    </td>
                  </tr>
                )}
                {!loading && rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                      Tidak ada masjid yang cocok dengan filter.
                    </td>
                  </tr>
                )}
                {!loading &&
                  rows.map((r, idx) => {
                    const isMarked = Boolean(r.level_masjid || r.skor_ipmi_total != null);
                    return (
                      <tr key={r.id} className="hover:bg-[var(--bg-hover)]">
                        <td className="px-4 py-3 text-center text-xs text-[var(--text-dim)]">
                          {(page - 1) * pageSize + idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[var(--heading-text)]">
                            {r.name}
                          </div>
                          {r.address && (
                            <div className="text-xs text-[var(--text-muted)] line-clamp-1">
                              {r.address}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                          {r.region_name ?? r.region_code}
                          {r.prov_name ? `, ${r.prov_name}` : ""}
                        </td>
                        <td className="px-4 py-3">
                          {r.level_masjid ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" />
                              {r.level_masjid}
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              Belum Di-marking
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          {r.skor_ipmi_total != null ? `${r.skor_ipmi_total}` : "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void openMarking(r)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#10B981] to-[#059669] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            <ClipboardCheck className="h-3.5 w-3.5" />
                            {isMarked ? "Edit Marking" : "Tandai"}
                          </button>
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
        </section>
      )}

      {/* TAB 2: MAP */}
      {tab === "map" && (
        <MarkingMapWrapper items={mapItems} onSelect={(item) => void openMarking(item)} />
      )}

      {/* TAB 3: LEADERBOARD */}
      {tab === "leaderboard" && (
        <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
          <div className="flex items-center gap-2 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
            <Award className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-bold">Leaderboard Ketercapaian Marking per Provinsi</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="w-16 px-4 py-3 text-center">Rank</th>
                  <th className="px-4 py-3">Provinsi</th>
                  <th className="px-4 py-3">Total Masjid</th>
                  <th className="px-4 py-3">Sudah Di-marking</th>
                  <th className="px-4 py-3">Naik Level ≥ 1</th>
                  <th className="px-4 py-3">Rata-rata IPMI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--table-border)]">
                {leaderboard.map((lb, idx) => (
                  <tr key={lb.prov_code} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-4 py-3 text-center font-bold text-emerald-600 dark:text-emerald-400">
                      #{idx + 1}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--heading-text)]">
                      {lb.prov_name}
                    </td>
                    <td className="px-4 py-3">{formatNumber(lb.total_masjid)}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatNumber(lb.marked_count)}
                    </td>
                    <td className="px-4 py-3">{formatNumber(lb.level_1_plus)}</td>
                    <td className="px-4 py-3">{lb.avg_ipmi ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* MODAL MARKING */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[16px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-color)] pb-4">
              <div>
                <div className="text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                  Form Marking Levelisasi &amp; IPMI
                </div>
                <h3 className="mt-0.5 text-lg font-bold">{selected.name}</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {selected.region_name ?? selected.region_code}
                  {selected.address ? ` · ${selected.address}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingDetail ? (
              <div className="py-10 text-center text-sm text-[var(--text-muted)]">
                Memuat data field masjid...
              </div>
            ) : (
              <form onSubmit={handleSaveMarking} className="mt-4 space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                      Level Masjid (0–5) *
                    </label>
                    <select
                      value={String(formVals.level_masjid || "Level 1")}
                      onChange={(e) =>
                        setFormVals((p) => ({ ...p, level_masjid: e.target.value }))
                      }
                      className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm"
                    >
                      {LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                    <div className="text-[11px] font-semibold uppercase text-emerald-600 dark:text-emerald-400">
                      Skor IPMI Total (Otomatis)
                    </div>
                    <div className="mt-0.5 text-2xl font-bold">
                      {previewIpmi != null ? `${previewIpmi} / 100` : "Isi dimensi di bawah"}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    8 Dimensi IPMI (Nilai 0–100)
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {IPMI_DIMS.map((d) => (
                      <div key={d.key}>
                        <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                          {d.label} ({d.weight}%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={String(formVals[d.key] ?? "")}
                          onChange={(e) =>
                            setFormVals((p) => ({ ...p, [d.key]: e.target.value }))
                          }
                          placeholder="0-100"
                          className="h-9 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-2.5 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Field Khusus Masjid
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-[var(--text-muted)]">
                        Jumlah Jamaah
                      </label>
                      <input
                        type="number"
                        value={String(formVals.jumlah_jamaah ?? "")}
                        onChange={(e) =>
                          setFormVals((p) => ({ ...p, jumlah_jamaah: e.target.value }))
                        }
                        className="h-9 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-[var(--text-muted)]">
                        Jumlah Pengurus
                      </label>
                      <input
                        type="number"
                        value={String(formVals.jumlah_pengurus ?? "")}
                        onChange={(e) =>
                          setFormVals((p) => ({ ...p, jumlah_pengurus: e.target.value }))
                        }
                        className="h-9 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm"
                      />
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 text-xs">
                    {[
                      { key: "memiliki_sk_dkm", label: "Memiliki SK DKM" },
                      { key: "punya_unit_ekonomi", label: "Punya Unit Ekonomi" },
                      { key: "laporan_keuangan_rutin", label: "Laporan Keuangan Rutin" },
                      { key: "butuh_renovasi", label: "Butuh Renovasi" },
                    ].map((chk) => (
                      <label
                        key={chk.key}
                        className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-2 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(formVals[chk.key])}
                          onChange={(e) =>
                            setFormVals((p) => ({ ...p, [chk.key]: e.target.checked }))
                          }
                          className="h-4 w-4 accent-emerald-500"
                        />
                        <span>{chk.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-2 border-t border-[var(--border-color)] pt-4">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-[10px] border border-[var(--border-color)] px-4 py-2 text-sm font-medium text-[var(--text-muted)]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {saving ? "Menyimpan..." : "Simpan Marking & Update OKR"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
