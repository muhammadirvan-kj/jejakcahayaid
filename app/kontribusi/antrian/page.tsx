"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CheckSquare,
  MapPin,
  RotateCcw,
  Square,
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
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { useConfirm } from "@/components/ui/ConfirmModal";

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
  const confirm = useConfirm();
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("pending,needs_revision");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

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
      setSelectedIds([]);
    } finally {
      setLoading(false);
    }
  }, [q, typeFilter, statusFilter, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  const act = async (
    id: string,
    status: "verified" | "needs_revision" | "rejected"
  ) => {
    const statusLabel =
      status === "verified"
        ? "menyetujui (Verifikasi)"
        : status === "needs_revision"
          ? "menandai Perlu Revisi"
          : "menolak";
    const ok = await confirm({
      title: "Konfirmasi Status Verifikasi",
      description: `Apakah Anda yakin ingin ${statusLabel} lokasi ini?`,
      confirmLabel: "Ya, Lanjutkan",
      cancelLabel: "Tidak",
      variant: status === "rejected" ? "danger" : "default",
    });
    if (!ok) return;
    setBusyId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/locations/${id}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: json.error || "Gagal memproses verifikasi lokasi.",
        });
        return;
      }
      setNotice({
        type: "success",
        text:
          status === "verified"
            ? "Lokasi berhasil disetujui (Terverifikasi)."
            : status === "needs_revision"
              ? "Lokasi ditandai Perlu Revisi."
              : "Lokasi ditolak.",
      });
      await load();
    } catch {
      setNotice({
        type: "error",
        text: "Terjadi kesalahan jaringan saat memproses verifikasi.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const actBulk = async (
    status: "verified" | "needs_revision" | "rejected"
  ) => {
    if (selectedIds.length === 0) return;
    const statusLabel =
      status === "verified"
        ? "menyetujui (Verifikasi)"
        : status === "needs_revision"
          ? "menandai Perlu Revisi"
          : "menolak";
    const ok = await confirm({
      title: "Konfirmasi Verifikasi Massal",
      description: `Apakah Anda yakin ingin ${statusLabel} ${selectedIds.length} lokasi terpilih sekaligus?`,
      confirmLabel: "Ya, Proses",
      cancelLabel: "Tidak",
      variant: status === "rejected" ? "danger" : "default",
    });
    if (!ok) return;
    setBulkBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/locations/verify-bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: json.error || "Gagal memproses verifikasi massal.",
        });
        return;
      }
      const count = json.data?.updated ?? selectedIds.length;
      setNotice({
        type: "success",
        text: `Berhasil memperbarui ${count} lokasi secara massal.`,
      });
      await load();
    } catch {
      setNotice({
        type: "error",
        text: "Terjadi kesalahan jaringan saat memproses verifikasi massal.",
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const allSelected =
    rows.length > 0 && rows.every((r) => selectedIds.includes(r.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map((r) => r.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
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
        <SearchableSelect
          value={typeFilter}
          onChange={(v) => {
            setTypeFilter(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Semua Segmen" },
            ...(Object.keys(ENTITY_CONFIG) as LocationType[]).map((t) => ({
              value: t,
              label: ENTITY_CONFIG[t].label,
            })),
          ]}
          placeholder="Semua Segmen"
          className="w-44"
        />
        <SearchableSelect
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
          options={[
            { value: "pending,needs_revision", label: "Pending & Revisi" },
            { value: "pending", label: "Pending saja" },
            { value: "needs_revision", label: "Perlu Revisi saja" },
          ]}
          className="w-48"
        />
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {selectedIds.length} lokasi dipilih
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => actBulk("verified")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              Setujui Massal ({selectedIds.length})
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => actBulk("needs_revision")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500/20 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-500/30 dark:text-orange-300 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Revisi Massal
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => actBulk("rejected")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-500/30 dark:text-red-300 disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              Tolak Massal
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-[12px] border px-4 py-3 text-xs font-medium ${
            notice.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
          }`}
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          {notice.text}
        </div>
      )}

      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-10 px-4 py-3 text-center">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    title="Pilih semua di halaman ini"
                    className="text-[var(--text-muted)] hover:text-emerald-500"
                  >
                    {allSelected ? (
                      <CheckSquare className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                </th>
                <th className="w-12 px-2 py-3 text-center">No</th>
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
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                  >
                    Memuat antrian verifikasi...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                  >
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
                  const checked = selectedIds.includes(r.id);
                  return (
                    <tr key={r.id} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSelectRow(r.id)}
                          className="text-[var(--text-muted)] hover:text-emerald-500"
                        >
                          {checked ? (
                            <CheckSquare className="h-4 w-4 text-emerald-500" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                      <td className="px-2 py-3 text-center text-xs text-[var(--text-dim)]">
                        {(page - 1) * pageSize + idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/lokasi/${r.id}`}
                          className="font-semibold text-[var(--heading-text)] hover:text-emerald-500"
                        >
                          {r.name}
                        </Link>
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
                            disabled={busyId === r.id || bulkBusy}
                            onClick={() => act(r.id, "verified")}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/30 disabled:opacity-40 dark:text-emerald-400"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Setujui
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id || bulkBusy}
                            onClick={() => act(r.id, "needs_revision")}
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-500/20 px-2.5 py-1.5 text-xs font-semibold text-orange-600 hover:bg-orange-500/30 disabled:opacity-40 dark:text-orange-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Revisi
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id || bulkBusy}
                            onClick={() => act(r.id, "rejected")}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-500/30 disabled:opacity-40 dark:text-red-400"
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
