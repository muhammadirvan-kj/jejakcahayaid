"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Pencil, Phone, Plus, Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { useRegionScope } from "@/lib/useRegionScope";

interface SdmRow {
  id: string;
  region_code: string;
  region_name: string | null;
  prov_name: string | null;
  full_name: string;
  gender: "L" | "P";
  phone: string | null;
  position_id: string;
  position_name: string;
  notes: string | null;
  is_active: boolean;
}

interface RegionOption {
  code: string;
  name: string;
}

interface PositionOption {
  id: string;
  name: string;
}

export default function SdmWilayahPage() {
  const confirm = useConfirm();
  const scope = useRegionScope();
  const [rows, setRows] = useState<SdmRow[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({ total: 0, male: 0, female: 0 });
  const [loading, setLoading] = useState(true);

  // Filters
  const [q, setQ] = useState("");
  const [filterProv, setFilterProv] = useState("");
  const [filterKab, setFilterKab] = useState("");
  const [filterPos, setFilterPos] = useState("");
  const [filterGender, setFilterGender] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Master data
  const [provs, setProvs] = useState<RegionOption[]>([]);
  const [filterKabs, setFilterKabs] = useState<RegionOption[]>([]);
  const [formKabs, setFormKabs] = useState<RegionOption[]>([]);
  const [positions, setPositions] = useState<PositionOption[]>([]);

  // Form
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (scope.loading) return;
    if (scope.isProvAdmin && scope.provCode) {
      setFilterProv(scope.provCode);
      setFormProv(scope.provCode);
      fetch(`/api/regions?parent=${encodeURIComponent(scope.provCode)}`)
        .then((r) => r.json())
        .then((j) => {
          setFilterKabs(j.data ?? []);
          setFormKabs(j.data ?? []);
        })
        .catch(() => {});
    } else if (scope.isKabAdmin && scope.provCode && scope.kabCode) {
      setFilterProv(scope.provCode);
      setFilterKab(scope.kabCode);
      setFormProv(scope.provCode);
      setFormKab(scope.kabCode);
    }
  }, [scope.loading, scope.isProvAdmin, scope.isKabAdmin, scope.provCode, scope.kabCode]);
  const [editId, setEditId] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState<"L" | "P">("L");
  const [phone, setPhone] = useState("");
  const [positionId, setPositionId] = useState("");
  const [formProv, setFormProv] = useState("");
  const [formKab, setFormKab] = useState("");
  const [notes, setNotes] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/regions")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});
    fetch("/api/sdm/positions?active=true")
      .then((r) => r.json())
      .then((j) => setPositions(j.data ?? []))
      .catch(() => {});
  }, []);

  const loadKabsFor = useCallback(
    (parentProv: string, setter: (list: RegionOption[]) => void) => {
      if (!parentProv) {
        setter([]);
        return;
      }
      fetch(`/api/regions?parent=${encodeURIComponent(parentProv)}`)
        .then((r) => r.json())
        .then((j) => setter(j.data ?? []))
        .catch(() => {});
    },
    []
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
      if (q.trim()) sp.set("q", q.trim());
      if (filterProv) sp.set("prov_code", filterProv);
      if (filterKab) sp.set("kab_code", filterKab);
      if (filterPos) sp.set("position_id", filterPos);
      if (filterGender) sp.set("gender", filterGender);

      const res = await fetch(`/api/sdm?${sp.toString()}`);
      const json = await res.json();
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
      if (json.summary) setSummary(json.summary);
    } finally {
      setLoading(false);
    }
  }, [q, filterProv, filterKab, filterPos, filterGender, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  const resetForm = () => {
    setEditId(null);
    setFullName("");
    setGender("L");
    setPhone("");
    setPositionId("");
    setFormProv("");
    setFormKab("");
    setFormKabs([]);
    setNotes("");
    setErr("");
    setShowForm(false);
  };

  const openEdit = (r: SdmRow) => {
    setEditId(r.id);
    setFullName(r.full_name);
    setGender(r.gender);
    setPhone(r.phone ?? "");
    setPositionId(r.position_id);
    setNotes(r.notes ?? "");
    if (r.region_code.includes(".")) {
      const p = r.region_code.split(".")[0];
      setFormProv(p);
      setFormKab(r.region_code);
      loadKabsFor(p, setFormKabs);
    } else {
      setFormProv(r.region_code);
      setFormKab("");
      loadKabsFor(r.region_code, setFormKabs);
    }
    setErr("");
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");

    const regionCode = formKab || formProv;
    if (!regionCode) {
      setErr("Pilih minimal Provinsi (dan Kab/Kota bila tingkat kota/kabupaten).");
      return;
    }
    if (!positionId) {
      setErr("Pilih jabatan SDM.");
      return;
    }

    const ok = await confirm({
      title: editId ? "Konfirmasi Simpan Perubahan SDM" : "Konfirmasi Simpan Data SDM",
      description: editId
        ? `Simpan perubahan data SDM "${fullName}"?`
        : `Simpan data SDM baru "${fullName}"?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const url = editId ? `/api/sdm/${editId}` : "/api/sdm";
      const method = editId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          region_code: regionCode,
          full_name: fullName,
          gender,
          phone: phone || null,
          position_id: positionId,
          notes: notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error?.message || "Gagal menyimpan data SDM.");
        return;
      }
      resetForm();
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r: SdmRow) => {
    const ok = await confirm({
      title: "Hapus Data SDM",
      description: `Hapus data SDM "${r.full_name}"?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/sdm/${r.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success(`Data SDM "${r.full_name}" berhasil dihapus.`);
      await load();
    } else {
      toast.error("Gagal menghapus data SDM.");
    }
  };

  const inputClass =
    "h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  return (
    <div className="space-y-5">
      {/* KPI */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">Total SDM Terdata</div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {summary.total}
          </div>
        </div>
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">Laki-laki (L)</div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold text-sky-500">
            {summary.male}
          </div>
        </div>
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">Perempuan (P)</div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold text-emerald-500">
            {summary.female}
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        {scope.scopeBadge && (
          <div className="w-full">
            <span className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-500">
              Wilayah Terkunci: {scope.scopeBadge}
            </span>
          </div>
        )}
        <DataTableSearch
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari nama, kontak, wilayah, atau keterangan..."
        />
        {!scope.isProvAdmin && !scope.isKabAdmin && (
          <SearchableSelect
            value={filterProv}
            onChange={(p) => {
              setFilterProv(p);
              setFilterKab("");
              loadKabsFor(p, setFilterKabs);
              setPage(1);
            }}
            options={[
              { value: "", label: "Semua Provinsi" },
              ...provs.map((p) => ({ value: p.code, label: p.name })),
            ]}
            placeholder="Semua Provinsi"
            className="w-44"
          />
        )}
        {!scope.isKabAdmin && (
          <SearchableSelect
            value={filterKab}
            onChange={(k) => {
              setFilterKab(k);
              setPage(1);
            }}
            disabled={!filterProv}
            options={[
              { value: "", label: "Semua Kab/Kota" },
              ...filterKabs.map((k) => ({ value: k.code, label: k.name })),
            ]}
            placeholder="Semua Kab/Kota"
            className="w-44"
          />
        )}
        <SearchableSelect
          value={filterPos}
          onChange={(v) => {
            setFilterPos(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Semua Jabatan" },
            ...positions.map((p) => ({ value: p.id, label: p.name })),
          ]}
          placeholder="Semua Jabatan"
          className="w-44"
        />
        <SearchableSelect
          value={filterGender}
          onChange={(v) => {
            setFilterGender(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Semua Gender" },
            { value: "L", label: "Laki-laki" },
            { value: "P", label: "Perempuan" },
          ]}
          placeholder="Semua Gender"
          className="w-36"
        />
        <button
          type="button"
          onClick={() => (showForm ? resetForm() : setShowForm(true))}
          className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Tutup Form" : "Tambah SDM"}
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-[14px] border border-emerald-500/40 bg-[var(--bg-card)] p-5"
        >
          <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">
            {editId ? "Edit Data SDM" : "Tambah Data SDM Baru"}
          </h3>
          {err && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
              {err}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Nama Lengkap *
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                placeholder="Nama lengkap SDM"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Jenis Kelamin *
              </label>
              <SearchableSelect
                value={gender}
                onChange={(v) => setGender(v as "L" | "P")}
                options={[
                  { value: "L", label: "Laki-laki" },
                  { value: "P", label: "Perempuan" },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Nomor Kontak / WA
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Jabatan *
              </label>
              <SearchableSelect
                value={positionId}
                onChange={setPositionId}
                options={[
                  { value: "", label: "-- Pilih Jabatan --" },
                  ...positions.map((p) => ({ value: p.id, label: p.name })),
                ]}
                placeholder="-- Pilih Jabatan --"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Provinsi *
              </label>
              <SearchableSelect
                value={formProv}
                onChange={(p) => {
                  setFormProv(p);
                  setFormKab("");
                  loadKabsFor(p, setFormKabs);
                }}
                options={[
                  { value: "", label: "-- Pilih Provinsi --" },
                  ...provs.map((p) => ({ value: p.code, label: p.name })),
                ]}
                placeholder="-- Pilih Provinsi --"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Kabupaten / Kota (opsional jika tingkat Provinsi)
              </label>
              <SearchableSelect
                value={formKab}
                onChange={setFormKab}
                disabled={!formProv}
                options={[
                  { value: "", label: "-- Tingkat Provinsi --" },
                  ...formKabs.map((k) => ({ value: k.code, label: k.name })),
                ]}
                placeholder="-- Tingkat Provinsi --"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Keterangan
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan tambahan (bidang tugas, domisili, dll)"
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
              {saving ? "Menyimpan..." : editId ? "Simpan Perubahan" : "Simpan SDM"}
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

      {/* Table */}
      <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
          <UsersRound className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-bold">Daftar SDM Wilayah ({total})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-12 px-4 py-3 text-center">No</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Gender</th>
                <th className="px-4 py-3">Jabatan</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">Kontak</th>
                <th className="px-4 py-3">Keterangan</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Memuat data SDM...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Belum ada data SDM. Klik <strong>Tambah SDM</strong> untuk menambahkan.
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-4 py-3 text-center text-xs text-[var(--text-dim)]">
                      {(page - 1) * pageSize + idx + 1}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[var(--heading-text)]">
                      {r.full_name}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          r.gender === "L"
                            ? "bg-sky-500/15 text-sky-500"
                            : "bg-emerald-500/15 text-emerald-500"
                        }`}
                      >
                        {r.gender === "L" ? "Laki-laki" : "Perempuan"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[var(--heading-text)]">
                      {r.position_name}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      <div>{r.region_name ?? r.region_code}</div>
                      {r.prov_name && r.region_name !== r.prov_name && (
                        <div className="text-[11px] text-[var(--text-dim)]">
                          {r.prov_name}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {r.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" />
                          {r.phone}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {r.notes || "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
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
                          onClick={() => void handleDelete(r)}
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
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
