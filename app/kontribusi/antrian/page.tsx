"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, RotateCcw, X, MapPin } from "lucide-react";
import {
  ENTITY_CONFIG,
  STATUS_BADGE,
  type LocationType,
} from "@/lib/constants";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";

interface QueueRow {
  id: string;
  name: string;
  type: LocationType;
  region_name: string | null;
  region_code: string;
  status: string;
  lat: string | null;
  lng: string | null;
  address: string | null;
}

export default function AntrianVerifikasiPage() {
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("pending,needs_revision");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        status: statusFilter,
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
      if (q.trim()) sp.set("q", q.trim());
      if (typeFilter) sp.set("type", typeFilter);

      const res = await fetch(`/api/locations?${sp.toString()}`);
      const json = await res.json();
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [q, typeFilter, statusFilter, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  const act = async (id: string, status: "verified" | "needs_revision" | "rejected") => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/locations/${id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <DataTableSearch
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari nama lokasi di antrian..."
        />
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
        >
          <option value="">Semua Segmen</option>
          {(Object.keys(ENTITY_CONFIG) as LocationType[]).map((t) => (
            <option key={t} value={t}>
              {ENTITY_CONFIG[t].label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
        >
          <option value="pending,needs_revision">Pending &amp; Revisi</option>
          <option value="pending">Pending saja</option>
          <option value="needs_revision">Perlu Revisi saja</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-12 px-4 py-3 text-center">No</th>
                <th className="px-4 py-3">Lokasi</th>
                <th className="px-4 py-3">Segmen</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Memuat antrian verifikasi...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Antrian verifikasi kosong. Semua data pending sudah diproses.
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
                        <div className="font-semibold text-[var(--heading-text)]">
                          {r.name}
                        </div>
                        {r.lat && r.lng && (
                          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[var(--text-dim)]">
                            <MapPin className="h-3 w-3" />
                            {Number(r.lat).toFixed(4)}, {Number(r.lng).toFixed(4)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {ENTITY_CONFIG[r.type]?.label ?? r.type}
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
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => act(r.id, "verified")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/30 disabled:opacity-40"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Setujui
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => act(r.id, "needs_revision")}
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-500/20 px-2.5 py-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:bg-orange-500/30 disabled:opacity-40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Revisi
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => act(r.id, "rejected")}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/30 disabled:opacity-40"
                          >
                            <X className="h-3.5 w-3.5" />
                            Tolak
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
    </div>
  );
}
