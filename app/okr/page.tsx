"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Pencil, Plus, Target, Trash2 } from "lucide-react";
import { formatNumber } from "@/lib/utils";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";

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

export default function OkrPage() {
  const [periods, setPeriods] = useState<PeriodRow[]>([]);
  const [objectives, setObjectives] = useState<ObjectiveRow[]>([]);
  const [krs, setKrs] = useState<KrRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [objFilter, setObjFilter] = useState("");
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

  const load = useCallback(async () => {
    setLoading(true);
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
      setLoading(false);
    }
  }, [krObjId]);

  useEffect(() => {
    void load();
  }, [load]);

  const objMap = useMemo(
    () => new Map(objectives.map((o) => [o.id, o])),
    [objectives]
  );

  const filtered = useMemo(() => {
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

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
        await load();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (kr: KrRow) => {
    if (!confirm(`Hapus Key Result "${kr.title}"?`)) return;
    const res = await fetch(`/api/okr/${kr.id}?entity=kr`, { method: "DELETE" });
    if (res.ok) await load();
  };

  const inputClass =
    "h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  return (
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

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <DataTableSearch
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari Key Result atau field sumber..."
        />
        <select
          value={objFilter}
          onChange={(e) => {
            setObjFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
        >
          <option value="">Semua Objective</option>
          {objectives.map((o) => (
            <option key={o.id} value={o.id}>
              {o.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => (showKrForm ? resetForm() : setShowKrForm(true))}
          className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <Plus className="h-4 w-4" />
          {showKrForm ? "Tutup Form" : "Tambah Key Result"}
        </button>
      </div>

      {showKrForm && (
        <form
          onSubmit={handleSubmit}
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
              <select
                value={krObjId}
                onChange={(e) => setKrObjId(e.target.value)}
                required
                className={inputClass}
              >
                {objectives.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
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
                Target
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
              {saving ? "Menyimpan..." : editKrId ? "Simpan Perubahan" : "Simpan Key Result"}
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
          <h2 className="text-sm font-bold">Daftar Key Results ({filtered.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-12 px-4 py-3 text-center">No</th>
                <th className="px-4 py-3">Key Result</th>
                <th className="px-4 py-3">Objective</th>
                <th className="px-4 py-3">Sumber Field</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Bobot</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Memuat data OKR...
                  </td>
                </tr>
              )}
              {!loading && paginated.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Belum ada Key Result yang cocok.
                  </td>
                </tr>
              )}
              {!loading &&
                paginated.map((kr, idx) => (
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
                          onClick={() => handleDelete(kr)}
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
          total={filtered.length}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
