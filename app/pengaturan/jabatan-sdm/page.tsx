"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Briefcase, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";

interface PositionRow {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

export default function JabatanSdmPage() {
  const confirm = useConfirm();
  const [rows, setRows] = useState<PositionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("100");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sdm/positions");
      const json = await res.json();
      setRows(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  const resetForm = () => {
    setEditId(null);
    setName("");
    setDescription("");
    setSortOrder("100");
    setErr("");
    setShowForm(false);
  };

  const openEdit = (p: PositionRow) => {
    setEditId(p.id);
    setName(p.name);
    setDescription(p.description ?? "");
    setSortOrder(String(p.sort_order));
    setErr("");
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    const ok = await confirm({
      title: editId ? "Konfirmasi Simpan Perubahan Jabatan" : "Konfirmasi Tambah Jabatan SDM",
      description: editId
        ? `Simpan perubahan jabatan "${name}"?`
        : `Tambahkan jabatan SDM baru "${name}"?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const url = editId ? `/api/sdm/positions/${editId}` : "/api/sdm/positions";
      const method = editId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || null,
          sort_order: Number(sortOrder) || 100,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error?.message || "Gagal menyimpan jabatan.");
        return;
      }
      resetForm();
      await load();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: PositionRow) => {
    const ok = await confirm({
      title: p.is_active ? "Nonaktifkan Jabatan" : "Aktifkan Jabatan",
      description: `Apakah Anda yakin ingin ${p.is_active ? "menonaktifkan" : "mengaktifkan"} jabatan "${p.name}"?`,
      confirmLabel: "Ya, Lanjutkan",
      cancelLabel: "Tidak",
      variant: p.is_active ? "danger" : "default",
    });
    if (!ok) return;
    const res = await fetch(`/api/sdm/positions/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !p.is_active }),
    });
    if (res.ok) await load();
  };

  const handleDelete = async (p: PositionRow) => {
    const ok = await confirm({
      title: "Hapus Jabatan SDM",
      description: `Hapus jabatan "${p.name}"? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/sdm/positions/${p.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error?.message || "Gagal menghapus jabatan.");
      return;
    }
    toast.success(`Jabatan "${p.name}" berhasil dihapus.`);
    await load();
  };

  const inputClass =
    "h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div>
          <h2 className="text-base font-bold">Master Jabatan SDM</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Diatur oleh Superadmin agar daftar jabatan SDM seragam di seluruh provinsi dan kabupaten/kota.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (showForm ? resetForm() : setShowForm(true))}
          className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Tutup Form" : "Tambah Jabatan"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-[14px] border border-emerald-500/40 bg-[var(--bg-card)] p-5"
        >
          <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">
            {editId ? "Edit Jabatan" : "Tambah Jabatan Baru"}
          </h3>
          {err && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
              {err}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Nama Jabatan *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Contoh: Koordinator Dakwah"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Keterangan
              </label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Deskripsi singkat tugas jabatan"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Urutan Tampil
              </label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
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
              {saving ? "Menyimpan..." : editId ? "Simpan Perubahan" : "Simpan Jabatan"}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-[10px] border border-[var(--border-color)] px-4 py-2 text-sm font-medium text-[var(--text-muted)]"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
          <Briefcase className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-bold">Daftar Jabatan ({rows.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-12 px-4 py-3 text-center">No</th>
                <th className="px-4 py-3">Nama Jabatan</th>
                <th className="px-4 py-3">Keterangan</th>
                <th className="px-4 py-3 text-center">Urutan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-sm text-[var(--text-muted)]">
                    Memuat master jabatan...
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-4 py-3 text-center text-xs text-[var(--text-dim)]">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--heading-text)]">
                      {p.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {p.description || "—"}
                    </td>
                    <td className="px-4 py-3 text-center text-xs text-[var(--text-muted)]">
                      {p.sort_order}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void toggleActive(p)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          p.is_active
                            ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
                            : "bg-slate-500/15 text-slate-400 border border-slate-500/30"
                        }`}
                      >
                        {p.is_active ? "Aktif" : "Nonaktif"}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          title="Edit"
                          className="rounded-lg border border-[var(--border-color)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(p)}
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
      </section>
    </div>
  );
}
