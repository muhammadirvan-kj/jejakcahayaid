"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

interface FieldRow {
  id: string;
  key: string;
  label: string;
  description: string | null;
  field_type: string;
  is_required: boolean;
  is_active: boolean;
  applies_to: string[];
  options?: Array<string | { value: string; label?: string }> | null;
  validation?: { min?: number; max?: number } | null;
  group_label: string | null;
}

const SEGMENTS = ["mosque", "school", "pesantren", "university", "business", "ngo"];
const TYPES = [
  "text",
  "textarea",
  "number",
  "integer",
  "date",
  "boolean",
  "select",
  "multiselect",
  "url",
  "email",
  "phone",
];

export default function FieldDinamisPage() {
  const confirm = useConfirm();
  const [rows, setRows] = useState<FieldRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [fieldType, setFieldType] = useState("text");
  const [groupLabel, setGroupLabel] = useState("Umum");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState("");
  const [minVal, setMinVal] = useState("");
  const [maxVal, setMaxVal] = useState("");
  const [appliesTo, setAppliesTo] = useState<string[]>(["mosque"]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/fields");
      const j = await res.json();
      setRows(j.data ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(
    () => Array.from(new Set(rows.map((r) => r.group_label || "Umum"))).sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (
        term &&
        !r.label.toLowerCase().includes(term) &&
        !r.key.toLowerCase().includes(term) &&
        !(r.group_label || "").toLowerCase().includes(term)
      ) {
        return false;
      }
      if (groupFilter && (r.group_label || "Umum") !== groupFilter) return false;
      if (typeFilter && r.field_type !== typeFilter) return false;
      if (statusFilter === "active" && !r.is_active) return false;
      if (statusFilter === "inactive" && r.is_active) return false;
      return true;
    });
  }, [rows, q, groupFilter, typeFilter, statusFilter]);

  const paginated = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const resetForm = () => {
    setEditId(null);
    setLabel("");
    setKey("");
    setFieldType("text");
    setGroupLabel("Umum");
    setDescription("");
    setOptions("");
    setMinVal("");
    setMaxVal("");
    setAppliesTo(["mosque"]);
    setErr("");
    setShowForm(false);
  };

  const openEdit = (f: FieldRow) => {
    setEditId(f.id);
    setLabel(f.label);
    setKey(f.key);
    setFieldType(f.field_type);
    setGroupLabel(f.group_label || "Umum");
    setDescription(f.description || "");
    const optText = Array.isArray(f.options)
      ? f.options
          .map((o) => (typeof o === "string" ? o : o.label || o.value))
          .filter(Boolean)
          .join(", ")
      : "";
    setOptions(optText);
    setMinVal(
      typeof f.validation?.min === "number" ? String(f.validation.min) : ""
    );
    setMaxVal(
      typeof f.validation?.max === "number" ? String(f.validation.max) : ""
    );
    setAppliesTo(f.applies_to.length > 0 ? f.applies_to : ["mosque"]);
    setErr("");
    setShowForm(true);
  };

  const toggleActive = async (f: FieldRow) => {
    const ok = await confirm({
      title: f.is_active ? "Nonaktifkan Field Dinamis" : "Aktifkan Field Dinamis",
      description: `Apakah Anda yakin ingin ${f.is_active ? "menonaktifkan" : "mengaktifkan"} field "${f.label}"?`,
      confirmLabel: "Ya, Lanjutkan",
      cancelLabel: "Tidak",
      variant: f.is_active ? "danger" : "default",
    });
    if (!ok) return;
    const res = await fetch(`/api/fields/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !f.is_active }),
    });
    if (res.ok) await load();
  };

  const handleDelete = async (f: FieldRow) => {
    const ok = await confirm({
      title: "Hapus Field Dinamis",
      description: `Hapus field "${f.label}" (${f.key})?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/fields/${f.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success(`Field "${f.label}" berhasil dihapus.`);
      await load();
    } else {
      const j = await res.json();
      const msg = typeof j.error === "string" ? j.error : j.error?.message || "Gagal menghapus field.";
      toast.error(msg);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setSaving(true);
    try {
      const ok = await confirm({
        title: editId ? "Konfirmasi Simpan Perubahan Field" : "Konfirmasi Tambah Field Dinamis",
        description: editId
          ? `Simpan perubahan field "${label}"?`
          : `Tambahkan field dinamis baru "${label}"?`,
        confirmLabel: "Ya, Simpan",
        cancelLabel: "Tidak",
        variant: "default",
      });
      if (!ok) return;

      const url = editId ? `/api/fields/${editId}` : "/api/fields";
      const method = editId ? "PATCH" : "POST";
      const needsOptions =
        fieldType === "select" || fieldType === "multiselect";
      const needsRange = fieldType === "number" || fieldType === "integer";
      const validation =
        needsRange && (minVal.trim() !== "" || maxVal.trim() !== "")
          ? {
              ...(minVal.trim() !== "" ? { min: Number(minVal) } : {}),
              ...(maxVal.trim() !== "" ? { max: Number(maxVal) } : {}),
            }
          : null;

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          key: key || label.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
          field_type: fieldType,
          group_label: groupLabel,
          description,
          applies_to: appliesTo,
          ...(needsOptions ? { options } : {}),
          ...(needsRange ? { validation } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Gagal menyimpan field.");
        return;
      }
      resetForm();
      await load();
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-purple-500/15 p-2.5 text-purple-500">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">
              {rows.length} Field Dinamis Terdaftar
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Kelola field dinamis tanpa ALTER TABLE — langsung tersedia di form Kontribusi.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => (showForm ? resetForm() : setShowForm(true))}
          className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Tutup Form" : "Tambah Field"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-[14px] border border-emerald-500/40 bg-[var(--bg-card)] p-5"
        >
          <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">
            {editId ? "Edit Field Dinamis" : "Definisi Field Baru"}
          </h3>
          {err && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
              {err}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Label *
              </label>
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
                placeholder="Luas Tanah (m2)"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Key (slug) *
              </label>
              <input
                value={key}
                onChange={(e) => setKey(e.target.value)}
                disabled={Boolean(editId)}
                placeholder="luas_tanah_m2"
                className={`${inputClass} disabled:opacity-60`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Tipe Data
              </label>
              <SearchableSelect
                value={fieldType}
                onChange={setFieldType}
                options={TYPES.map((t) => ({ value: t, label: t }))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Grup
              </label>
              <input
                value={groupLabel}
                onChange={(e) => setGroupLabel(e.target.value)}
                className={inputClass}
              />
            </div>
            {(fieldType === "select" || fieldType === "multiselect") && (
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Opsi Dinamis (pisahkan dengan koma — otomatis jadi{" "}
                  {fieldType === "multiselect"
                    ? "Multi-Ceklis"
                    : "Dynamic Dropdown"}
                  )
                </label>
                <input
                  value={options}
                  onChange={(e) => setOptions(e.target.value)}
                  placeholder="Opsi A, Opsi B, Opsi C"
                  className={inputClass}
                />
              </div>
            )}
            {(fieldType === "number" || fieldType === "integer") && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Batas Min Slider (Opsional)
                  </label>
                  <input
                    type="number"
                    value={minVal}
                    onChange={(e) => setMinVal(e.target.value)}
                    placeholder="0"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    Batas Maks Slider (Opsional)
                  </label>
                  <input
                    type="number"
                    value={maxVal}
                    onChange={(e) => setMaxVal(e.target.value)}
                    placeholder="100"
                    className={inputClass}
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Berlaku untuk:
            </span>
            {SEGMENTS.map((seg) => {
              const checked = appliesTo.includes(seg);
              return (
                <button
                  key={seg}
                  type="button"
                  onClick={() =>
                    setAppliesTo((prev) =>
                      checked
                        ? prev.length > 1
                          ? prev.filter((s) => s !== seg)
                          : prev
                        : [...prev, seg]
                    )
                  }
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    checked
                      ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40"
                      : "bg-[var(--bg-card-subtle)] text-[var(--text-muted)] border border-[var(--border-color)]"
                  }`}
                >
                  {seg}
                </button>
              );
            })}
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : editId ? "Simpan Perubahan" : "Simpan Field"}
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

      {/* Search & Multi-filter */}
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <DataTableSearch
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari label, key, atau grup field..."
        />
        <SearchableSelect
          value={groupFilter}
          onChange={(v) => {
            setGroupFilter(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Semua Grup" },
            ...groups.map((g) => ({ value: g, label: g })),
          ]}
          placeholder="Semua Grup"
          className="w-44"
        />
        <SearchableSelect
          value={typeFilter}
          onChange={(v) => {
            setTypeFilter(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Semua Tipe" },
            ...TYPES.map((t) => ({ value: t, label: t })),
          ]}
          placeholder="Semua Tipe"
          className="w-40"
        />
        <SearchableSelect
          value={statusFilter}
          onChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Semua Status" },
            { value: "active", label: "Aktif" },
            { value: "inactive", label: "Nonaktif" },
          ]}
          placeholder="Semua Status"
          className="w-40"
        />
      </div>

      <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-12 px-4 py-3 text-center">No</th>
                <th className="px-4 py-3">Label</th>
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Grup</th>
                <th className="px-4 py-3">Tipe</th>
                <th className="px-4 py-3">Segmen</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Memuat field dinamis...
                  </td>
                </tr>
              )}
              {!loading && paginated.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Tidak ada field yang cocok dengan filter.
                  </td>
                </tr>
              )}
              {!loading &&
                paginated.map((f, idx) => (
                  <tr key={f.id} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-4 py-3 text-center text-xs text-[var(--text-dim)]">
                      {(page - 1) * pageSize + idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--heading-text)]">
                        {f.label}
                      </div>
                      {f.description && (
                        <div className="text-xs text-[var(--text-muted)]">
                          {f.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-sky-600 dark:text-sky-400">
                      {f.key}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {f.group_label || "Umum"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-300">
                        {f.field_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {f.applies_to.join(", ")}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleActive(f)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                          f.is_active
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                            : "bg-slate-500/15 text-slate-500 border border-slate-500/30"
                        }`}
                      >
                        {f.is_active ? "Aktif" : "Nonaktif"}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(f)}
                          title="Edit"
                          className="rounded-lg border border-[var(--border-color)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(f)}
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
