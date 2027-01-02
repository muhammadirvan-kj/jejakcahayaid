"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Download,
  Edit3,
  Handshake,
  MapPin,
  Phone,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatNumber } from "@/lib/utils";
import { useRegionScope } from "@/lib/useRegionScope";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import { useConfirm } from "@/components/ui/ConfirmModal";

interface RegionOpt {
  code: string;
  name: string;
}

interface CollaborationItem {
  id: string;
  institution_name: string;
  category: "KO" | "WA" | "MA";
  level: "nasional" | "provinsi" | "kabkota";
  region_code: string | null;
  prov_code: string | null;
  prov_name: string | null;
  kab_name: string | null;
  contact_name: string;
  contact_phone: string | null;
  notes: string | null;
  updated_at: string;
}

const CATEGORY_OPTIONS = [
  { value: "KO", label: "KO" },
  { value: "WA", label: "WA" },
  { value: "MA", label: "MA" },
];

const LEVEL_LABELS: Record<string, string> = {
  nasional: "Nasional",
  provinsi: "Provinsi",
  kabkota: "Kota/Kabupaten",
};

const LEVEL_BADGE: Record<string, string> = {
  nasional: "bg-purple-500/15 text-purple-600 dark:text-purple-300",
  provinsi: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
  kabkota: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300",
};

const CATEGORY_BADGE: Record<string, string> = {
  KO: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  WA: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  MA: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
};

export default function KolaborasiPage() {
  const scope = useRegionScope();
  const confirm = useConfirm();

  // Filters
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [provCode, setProvCode] = useState("");
  const [kabCode, setKabCode] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Region options for filters
  const [provs, setProvs] = useState<RegionOpt[]>([]);
  const [kabs, setKabs] = useState<RegionOpt[]>([]);

  // Data
  const [rows, setRows] = useState<CollaborationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({
    total: 0,
    nasional: 0,
    provinsi: 0,
    kabkota: 0,
    ko: 0,
    wa: 0,
    ma: 0,
  });
  const [loading, setLoading] = useState(true);

  // Modal Form state
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<CollaborationItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formInstitution, setFormInstitution] = useState("");
  const [formCategory, setFormCategory] = useState<"KO" | "WA" | "MA">("KO");
  const [formLevel, setFormLevel] = useState<"nasional" | "provinsi" | "kabkota">("nasional");
  const [formProv, setFormProv] = useState("");
  const [formKab, setFormKab] = useState("");
  const [formKabs, setFormKabs] = useState<RegionOpt[]>([]);
  const [formContactName, setFormContactName] = useState("");
  const [formContactPhone, setFormContactPhone] = useState("");
  const [formNotes, setFormNotes] = useState("");



  // Lock filter regions by role
  useEffect(() => {
    if (scope.loading) return;
    if (scope.isProvAdmin && scope.provCode) {
      setProvCode(scope.provCode);
    } else if (scope.isKabAdmin && scope.provCode && scope.kabCode) {
      setProvCode(scope.provCode);
      setKabCode(scope.kabCode);
    }
  }, [scope.loading, scope.isProvAdmin, scope.isKabAdmin, scope.provCode, scope.kabCode]);

  useEffect(() => {
    fetch("/api/regions?level=1")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});
  }, []);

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
    if (!formProv) {
      setFormKabs([]);
      return;
    }
    fetch(`/api/regions?parent=${encodeURIComponent(formProv)}`)
      .then((r) => r.json())
      .then((j) => setFormKabs(j.data ?? []))
      .catch(() => {});
  }, [formProv]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
      if (q.trim()) sp.set("q", q.trim());
      if (categoryFilter) sp.set("category", categoryFilter);
      if (levelFilter) sp.set("level", levelFilter);
      if (provCode) sp.set("prov_code", provCode);
      if (kabCode) sp.set("kab_code", kabCode);

      const res = await fetch(`/api/collaborations?${sp.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Gagal memuat data kolaborasi.");
        return;
      }
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
      if (json.summary) setSummary(json.summary);
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, [q, categoryFilter, levelFilter, provCode, kabCode, page, pageSize]);

  useEffect(() => {
    if (scope.loading) return;
    const t = setTimeout(() => void fetchData(), 200);
    return () => clearTimeout(t);
  }, [fetchData, scope.loading]);

  const allowedLevels: Array<{ value: "nasional" | "provinsi" | "kabkota"; label: string }> =
    scope.isKabAdmin
      ? [{ value: "kabkota", label: "Kota/Kabupaten" }]
      : scope.isProvAdmin
        ? [
            { value: "provinsi", label: "Provinsi" },
            { value: "kabkota", label: "Kota/Kabupaten" },
          ]
        : [
            { value: "nasional", label: "Nasional" },
            { value: "provinsi", label: "Provinsi" },
            { value: "kabkota", label: "Kota/Kabupaten" },
          ];

  const openCreateModal = () => {
    setEditing(null);
    setFormInstitution("");
    setFormCategory("KO");
    if (scope.isKabAdmin) {
      setFormLevel("kabkota");
      setFormProv(scope.provCode ?? "");
      setFormKab(scope.kabCode ?? "");
    } else if (scope.isProvAdmin) {
      setFormLevel("provinsi");
      setFormProv(scope.provCode ?? "");
      setFormKab("");
    } else {
      setFormLevel("nasional");
      setFormProv("");
      setFormKab("");
    }
    setFormContactName("");
    setFormContactPhone("");
    setFormNotes("");
    setShowModal(true);
  };

  const openEditModal = (item: CollaborationItem) => {
    setEditing(item);
    setFormInstitution(item.institution_name);
    setFormCategory(item.category);
    setFormLevel(item.level);
    setFormProv(item.prov_code ?? (scope.provCode || ""));
    setFormKab(item.level === "kabkota" ? item.region_code ?? "" : "");
    setFormContactName(item.contact_name);
    setFormContactPhone(item.contact_phone ?? "");
    setFormNotes(item.notes ?? "");
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formInstitution.trim()) {
      toast.error("Nama lembaga wajib diisi.");
      return;
    }
    if (!formContactName.trim()) {
      toast.error("Nama kontak wajib diisi.");
      return;
    }
    let regionCode: string | null = null;
    if (formLevel === "provinsi") {
      if (!formProv) {
        toast.error("Provinsi wajib dipilih untuk level Provinsi.");
        return;
      }
      regionCode = formProv;
    } else if (formLevel === "kabkota") {
      if (!formKab) {
        toast.error("Kota/Kabupaten wajib dipilih untuk level Kota/Kabupaten.");
        return;
      }
      regionCode = formKab;
    }

    const ok = await confirm({
      title: editing ? "Konfirmasi Simpan Perubahan" : "Konfirmasi Simpan Data Kolaborasi",
      description: editing
        ? `Simpan perubahan data kolaborasi "${formInstitution.trim()}"?`
        : `Simpan data kolaborasi baru "${formInstitution.trim()}"?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const payload = {
        institution_name: formInstitution.trim(),
        category: formCategory,
        level: formLevel,
        region_code: regionCode,
        contact_name: formContactName.trim(),
        contact_phone: formContactPhone.trim() || null,
        notes: formNotes.trim() || null,
      };
      const url = editing
        ? `/api/collaborations/${editing.id}`
        : "/api/collaborations";
      const method = editing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error?.message || "Gagal menyimpan data kolaborasi.");
        return;
      }
      toast.success(
        editing
          ? "Data kolaborasi berhasil diperbarui."
          : "Data kolaborasi berhasil ditambahkan."
      );
      setShowModal(false);
      void fetchData();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: CollaborationItem) => {
    const ok = await confirm({
      title: "Hapus Data Kolaborasi",
      description: `Yakin ingin menghapus data kolaborasi "${item.institution_name}"? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/collaborations/${item.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error?.message || "Gagal menghapus data kolaborasi.");
        return;
      }
      toast.success("Data kolaborasi berhasil dihapus.");
      void fetchData();
    } catch {
      toast.error("Gagal menghubungi server.");
    }
  };

  const handleExportExcel = () => {
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (categoryFilter) sp.set("category", categoryFilter);
    if (levelFilter) sp.set("level", levelFilter);
    if (provCode) sp.set("prov_code", provCode);
    if (kabCode) sp.set("kab_code", kabCode);
    window.location.href = `/api/collaborations/export?${sp.toString()}`;
  };

  return (
    <div className="space-y-5">
      {/* KPI Scorecards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--text-muted)]">
            <span>Total Kolaborasi</span>
            <Handshake className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1.5 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(summary.total)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            KO: {summary.ko} · WA: {summary.wa} · MA: {summary.ma}
          </div>
        </div>

        {!scope.isProvAdmin && !scope.isKabAdmin && (
          <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-4">
            <div className="text-xs font-semibold uppercase text-purple-600 dark:text-purple-400">
              Level Nasional
            </div>
            <div className="mt-1.5 font-[family-name:var(--font-cabin)] text-2xl font-bold">
              {formatNumber(summary.nasional)}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Mitra tingkat pusat
            </div>
          </div>
        )}

        {!scope.isKabAdmin && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4">
            <div className="text-xs font-semibold uppercase text-sky-600 dark:text-sky-400">
              Level Provinsi
            </div>
            <div className="mt-1.5 font-[family-name:var(--font-cabin)] text-2xl font-bold">
              {formatNumber(summary.provinsi)}
            </div>
            <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Mitra tingkat provinsi
            </div>
          </div>
        )}

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="text-xs font-semibold uppercase text-emerald-600 dark:text-emerald-400">
            Level Kota/Kabupaten
          </div>
          <div className="mt-1.5 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {formatNumber(summary.kabkota)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Mitra tingkat kab/kota
          </div>
        </div>
      </div>

      {/* Filter & Actions */}
      <div className="space-y-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <DataTableSearch
            value={q}
            onChange={(val) => {
              setQ(val);
              setPage(1);
            }}
            placeholder="Cari nama lembaga, kontak, atau keterangan..."
          />
          <SearchableSelect
            value={categoryFilter}
            onChange={(v) => {
              setCategoryFilter(v);
              setPage(1);
            }}
            options={[
              { value: "", label: "Semua Jenis" },
              ...CATEGORY_OPTIONS,
            ]}
            placeholder="Semua Jenis"
            className="w-36"
          />
          {!scope.isKabAdmin && (
            <SearchableSelect
              value={levelFilter}
              onChange={(v) => {
                setLevelFilter(v);
                setPage(1);
              }}
              options={[
                { value: "", label: "Semua Level" },
                ...allowedLevels,
              ]}
              placeholder="Semua Level"
              className="w-44"
            />
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-emerald-500/40 bg-emerald-500/10 px-3.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5" />
              Export Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Kolaborasi
            </button>
          </div>
        </div>

        {scope.scopeBadge && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <MapPin className="h-3.5 w-3.5" />
            Wilayah Terisolasi: {scope.scopeBadge}
          </div>
        )}

        {!scope.isKabAdmin && (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {!scope.isProvAdmin && (
              <SearchableSelect
                value={provCode}
                onChange={(v) => {
                  setProvCode(v);
                  setKabCode("");
                  setPage(1);
                }}
                options={[
                  { value: "", label: "Semua Provinsi" },
                  ...provs.map((p) => ({ value: p.code, label: p.name })),
                ]}
                placeholder="Filter Provinsi"
              />
            )}
            <SearchableSelect
              value={kabCode}
              onChange={(v) => {
                setKabCode(v);
                setPage(1);
              }}
              options={[
                { value: "", label: "Semua Kota/Kabupaten" },
                ...kabs.map((k) => ({ value: k.code, label: k.name })),
              ]}
              placeholder={provCode ? "Filter Kota/Kabupaten" : "Pilih Provinsi dulu"}
              disabled={!provCode}
            />
          </div>
        )}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-color)] bg-[var(--bg-card-subtle)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Nama Lembaga</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Level & Wilayah</th>
                <th className="px-4 py-3">Kontak</th>
                <th className="px-4 py-3">Keterangan</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    Memuat data kolaborasi...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[var(--text-muted)]">
                    Belum ada data kolaborasi pada cakupan ini.
                  </td>
                </tr>
              ) : (
                rows.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--bg-hover)]/60">
                    <td className="px-4 py-3 font-semibold text-[var(--heading-text)]">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        <span>{item.institution_name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          CATEGORY_BADGE[item.category] ?? ""
                        }`}
                      >
                        {item.category}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <span
                          className={`inline-flex w-fit rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            LEVEL_BADGE[item.level] ?? ""
                          }`}
                        >
                          {LEVEL_LABELS[item.level] ?? item.level}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {item.level === "nasional"
                            ? "Indonesia (Nasional)"
                            : [item.kab_name, item.prov_name].filter(Boolean).join(", ") ||
                              item.region_code}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[var(--heading-text)]">
                        {item.contact_name}
                      </div>
                      {item.contact_phone && (
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                          <Phone className="h-3 w-3" />
                          <span>{item.contact_phone}</span>
                        </div>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-[var(--text-muted)]">
                      <span className="line-clamp-2">{item.notes || "—"}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-color)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)]"
                          title="Edit"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                          title="Hapus"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[var(--border-color)] px-4 py-3">
          <DataTablePagination
            total={total}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      </div>

      {/* Modal Tambah / Edit */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] px-5 py-4">
              <h2 className="font-[family-name:var(--font-cabin)] text-base font-bold text-[var(--heading-text)]">
                {editing ? "Edit Data Kolaborasi" : "Tambah Data Kolaborasi"}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Nama Lembaga *
                </label>
                <input
                  type="text"
                  required
                  value={formInstitution}
                  onChange={(e) => setFormInstitution(e.target.value)}
                  placeholder="Contoh: BAZNAS Provinsi Jawa Barat"
                  className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Jenis *
                  </label>
                  <SearchableSelect
                    value={formCategory}
                    onChange={(v) => setFormCategory((v as "KO" | "WA" | "MA") || "KO")}
                    options={CATEGORY_OPTIONS}
                    placeholder="Pilih Jenis"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Level *
                  </label>
                  <SearchableSelect
                    value={formLevel}
                    onChange={(v) => {
                      const next = (v as "nasional" | "provinsi" | "kabkota") || "nasional";
                      setFormLevel(next);
                      if (next === "nasional") {
                        setFormProv("");
                        setFormKab("");
                      } else if (next === "provinsi") {
                        setFormKab("");
                      }
                    }}
                    options={allowedLevels}
                    placeholder="Pilih Level"
                    disabled={scope.isKabAdmin}
                  />
                </div>
              </div>

              {formLevel !== "nasional" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                      Provinsi *
                    </label>
                    <SearchableSelect
                      value={formProv}
                      onChange={(v) => {
                        setFormProv(v);
                        setFormKab("");
                      }}
                      options={provs.map((p) => ({ value: p.code, label: p.name }))}
                      placeholder="Pilih Provinsi"
                      disabled={scope.isProvAdmin || scope.isKabAdmin}
                    />
                  </div>
                  {formLevel === "kabkota" && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                        Kota/Kabupaten *
                      </label>
                      <SearchableSelect
                        value={formKab}
                        onChange={setFormKab}
                        options={formKabs.map((k) => ({ value: k.code, label: k.name }))}
                        placeholder={formProv ? "Pilih Kota/Kabupaten" : "Pilih Provinsi dulu"}
                        disabled={!formProv || scope.isKabAdmin}
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Nama Kontak *
                  </label>
                  <input
                    type="text"
                    required
                    value={formContactName}
                    onChange={(e) => setFormContactName(e.target.value)}
                    placeholder="Nama PIC / Narahubung"
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Nomor Kontak / WA
                  </label>
                  <input
                    type="text"
                    value={formContactPhone}
                    onChange={(e) => setFormContactPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Keterangan
                </label>
                <textarea
                  rows={3}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Catatan bentuk kolaborasi, status MoU, atau tindak lanjut..."
                  className="w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] p-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-10 rounded-[10px] border border-[var(--border-color)] px-4 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-[10px] bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Data"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
