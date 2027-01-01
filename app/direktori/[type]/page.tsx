"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Eye, MapPin, Pencil, PlusCircle, Trash2 } from "lucide-react";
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

export default function DirektoriTypePage() {
  const params = useParams<{ type: string }>();
  const type = (params?.type || "mosque") as LocationType;
  const meta = ENTITY_CONFIG[type] ?? ENTITY_CONFIG.mosque;

  const [rows, setRows] = useState<LocationRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [activeTab, setActiveTab] = useState<"locations" | "simas">("locations");

  const [editRow, setEditRow] = useState<LocationRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editStatus, setEditStatus] = useState("verified");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        type,
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
      if (q.trim()) sp.set("q", q.trim());
      if (statusFilter) sp.set("status", statusFilter);

      const res = await fetch(`/api/locations?${sp.toString()}`);
      const json = await res.json();
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [type, q, statusFilter, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div>
          <h2 className="text-base font-bold">Direktori {meta.plural}</h2>
          <p className="text-xs text-[var(--text-muted)]">{meta.shortDesc}</p>
        </div>
        <Link
          href={`/kontribusi/tambah?type=${type}`}
          className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <PlusCircle className="h-4 w-4" />
          Tambah {meta.label}
        </Link>
      </div>

      {type === "mosque" && (
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] pb-2">
          <button
            type="button"
            onClick={() => setActiveTab("locations")}
            className={`rounded-[10px] px-4 py-2 text-sm font-semibold transition-colors ${
              activeTab === "locations"
                ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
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
                ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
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
          {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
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
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Memuat data {meta.plural.toLowerCase()}...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Belum ada data {meta.label.toLowerCase()}. Tambahkan lewat tombol{" "}
                    <strong>Tambah {meta.label}</strong>.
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
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {Number(r.lat).toFixed(4)}, {Number(r.lng).toFixed(4)}
                          </span>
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
