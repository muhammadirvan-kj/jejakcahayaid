"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Map, Pencil, PlusCircle, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

interface RegionRow {
  code: string;
  parent_code: string | null;
  name: string;
  level: number;
  type: string;
  lat: number | null;
  lng: number | null;
  population: number | null;
  is_active: boolean;
}

const LEVEL_OPTIONS = [
  { value: "", label: "Semua Level (1–4)" },
  { value: "1", label: "Level 1 — Provinsi" },
  { value: "2", label: "Level 2 — Kab/Kota" },
  { value: "3", label: "Level 3 — Kecamatan" },
  { value: "4", label: "Level 4 — Desa/Kelurahan" },
];

const FORM_LEVEL_OPTIONS = [
  { value: "1", label: "Level 1 — Provinsi" },
  { value: "2", label: "Level 2 — Kab/Kota" },
  { value: "3", label: "Level 3 — Kecamatan" },
  { value: "4", label: "Level 4 — Desa/Kelurahan" },
];

const TYPE_OPTIONS = [
  { value: "provinsi", label: "Provinsi" },
  { value: "kabupaten", label: "Kabupaten" },
  { value: "kota", label: "Kota" },
  { value: "kecamatan", label: "Kecamatan" },
  { value: "kelurahan", label: "Kelurahan" },
  { value: "desa", label: "Desa" },
];

function levelBadge(level: number): string {
  switch (level) {
    case 1:
      return "Provinsi";
    case 2:
      return "Kab/Kota";
    case 3:
      return "Kecamatan";
    case 4:
      return "Desa/Kel";
    default:
      return `Level ${level}`;
  }
}

export default function MasterWilayahPage() {
  const confirm = useConfirm();
  const [rows, setRows] = useState<RegionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [includeInactive, setIncludeInactive] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [formCode, setFormCode] = useState("");
  const [formParentCode, setFormParentCode] = useState("");
  const [formName, setFormName] = useState("");
  const [formLevel, setFormLevel] = useState("1");
  const [formType, setFormType] = useState("provinsi");
  const [formLat, setFormLat] = useState("");
  const [formLng, setFormLng] = useState("");
  const [formPopulation, setFormPopulation] = useState("");
  const [formActive, setFormActive] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const sp = new URLSearchParams({
        manage: "1",
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
      if (q.trim()) sp.set("q", q.trim());
      if (levelFilter) sp.set("level", levelFilter);
      if (includeInactive) sp.set("includeInactive", "1");

      const res = await fetch(`/api/regions?${sp.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json?.error?.message ?? "Gagal memuat data wilayah.");
        return;
      }
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
    } catch {
      setErrorMsg("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, [q, levelFilter, includeInactive, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditingCode(null);
    setFormCode("");
    setFormParentCode("");
    setFormName("");
    setFormLevel("1");
    setFormType("provinsi");
    setFormLat("");
    setFormLng("");
    setFormPopulation("");
    setFormActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (r: RegionRow) => {
    setEditingCode(r.code);
    setFormCode(r.code);
    setFormParentCode(r.parent_code ?? "");
    setFormName(r.name);
    setFormLevel(String(r.level));
    setFormType(r.type || "provinsi");
    setFormLat(r.lat !== null && r.lat !== undefined ? String(r.lat) : "");
    setFormLng(r.lng !== null && r.lng !== undefined ? String(r.lng) : "");
    setFormPopulation(
      r.population !== null && r.population !== undefined
        ? String(r.population)
        : ""
    );
    setFormActive(r.is_active);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirm({
      title: editingCode ? "Konfirmasi Simpan Perubahan Wilayah" : "Konfirmasi Tambah Wilayah",
      description: editingCode
        ? `Simpan perubahan master wilayah "${formName.trim()}" (${formCode.trim()})?`
        : `Tambahkan master wilayah baru "${formName.trim()}" (${formCode.trim()})?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        code: formCode.trim(),
        parent_code: formLevel === "1" ? null : formParentCode.trim() || null,
        name: formName.trim(),
        level: Number(formLevel),
        type: formType,
        lat: formLat.trim() !== "" ? Number(formLat) : null,
        lng: formLng.trim() !== "" ? Number(formLng) : null,
        population:
          formPopulation.trim() !== "" ? Number(formPopulation) : null,
        is_active: formActive,
      };

      const url = editingCode
        ? `/api/regions/${encodeURIComponent(editingCode)}`
        : "/api/regions";
      const method = editingCode ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json?.error?.message ?? "Gagal menyimpan wilayah.");
        return;
      }

      setModalOpen(false);
      await load();
    } catch {
      setFormError("Terjadi kesalahan saat menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: RegionRow) => {
    const ok = await confirm({
      title: "Hapus Wilayah",
      description: `Hapus wilayah "${r.name}" (${r.code})?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/regions/${encodeURIComponent(r.code)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json?.error?.message ?? "Gagal menghapus wilayah.");
      return;
    }
    toast.success(`Wilayah "${r.name}" berhasil dihapus.`);
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-emerald-500/15 text-emerald-500">
            <Map className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold">Master Wilayah (Kemendagri)</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Kelola referensi wilayah Provinsi, Kabupaten/Kota, Kecamatan, dan Desa/Kelurahan ({total.toLocaleString("id-ID")} wilayah)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <PlusCircle className="h-4 w-4" />
          Tambah Wilayah
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <DataTableSearch
          value={q}
          onChange={(val) => {
            setQ(val);
            setPage(1);
          }}
          placeholder="Cari nama atau kode wilayah (mis. 32.73 atau Bandung)..."
        />
        <div className="w-full sm:w-56">
          <SearchableSelect
            value={levelFilter}
            onChange={(val) => {
              setLevelFilter(val);
              setPage(1);
            }}
            options={LEVEL_OPTIONS}
            placeholder="Filter Level"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => {
              setIncludeInactive(e.target.checked);
              setPage(1);
            }}
            className="h-4 w-4 rounded border-[var(--border-color)] accent-emerald-500"
          />
          Tampilkan nonaktif
        </label>
      </div>

      {errorMsg && (
        <div className="rounded-[12px] border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
          {errorMsg}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border-color)] bg-[var(--bg-hover)] text-xs uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Wilayah</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Induk</th>
                <th className="px-4 py-3">Koordinat</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs text-[var(--text-muted)]"
                  >
                    Memuat data wilayah...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs text-[var(--text-muted)]"
                  >
                    Tidak ada wilayah yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.code} className="hover:bg-[var(--bg-hover)]/50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      {r.code}
                    </td>
                    <td className="px-4 py-3 font-medium">{r.name}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 font-semibold text-blue-400">
                        {levelBadge(r.level)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-[var(--text-muted)]">
                      {r.type}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">
                      {r.parent_code ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">
                      {r.lat !== null && r.lng !== null
                        ? `${r.lat.toFixed(4)}, ${r.lng.toFixed(4)}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          r.is_active
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-slate-500/15 text-slate-400"
                        }`}
                      >
                        {r.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-emerald-500"
                          title="Edit wilayah"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(r)}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-400"
                          title="Hapus wilayah"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <DataTablePagination
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
          onPageSizeChange={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>

      {/* Modal Create / Edit */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-[16px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold">
                {editingCode ? `Edit Wilayah (${editingCode})` : "Tambah Wilayah Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-3 rounded-[10px] border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-400">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Kode Wilayah (Kemendagri) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingCode)}
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="mis. 32.73"
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm outline-none focus:border-emerald-500 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Level Wilayah *
                  </label>
                  <SearchableSelect
                    value={formLevel}
                    onChange={setFormLevel}
                    options={FORM_LEVEL_OPTIONS}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Nama Wilayah *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="mis. Kota Bandung"
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Tipe Wilayah *
                  </label>
                  <SearchableSelect
                    value={formType}
                    onChange={setFormType}
                    options={TYPE_OPTIONS}
                  />
                </div>
              </div>

              {formLevel !== "1" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Kode Wilayah Induk (Parent Code)
                  </label>
                  <input
                    type="text"
                    value={formParentCode}
                    onChange={(e) => setFormParentCode(e.target.value)}
                    placeholder="mis. 32 untuk Jawa Barat"
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formLat}
                    onChange={(e) => setFormLat(e.target.value)}
                    placeholder="-6.9175"
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formLng}
                    onChange={(e) => setFormLng(e.target.value)}
                    placeholder="107.6191"
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Populasi
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formPopulation}
                    onChange={(e) => setFormPopulation(e.target.value)}
                    placeholder="0"
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 pt-1 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={formActive}
                  onChange={(e) => setFormActive(e.target.checked)}
                  className="h-4 w-4 rounded border-[var(--border-color)] accent-emerald-500"
                />
                Wilayah Aktif
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-[10px] border border-[var(--border-color)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Wilayah"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
