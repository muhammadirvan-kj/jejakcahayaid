"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";

interface FieldRow {
  id: string;
  key: string;
  label: string;
  description: string | null;
  field_type: string;
  is_required: boolean;
  is_active: boolean;
  applies_to: string[];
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
  const [rows, setRows] = useState<FieldRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [fieldType, setFieldType] = useState("text");
  const [groupLabel, setGroupLabel] = useState("Umum");
  const [options, setOptions] = useState("");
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

  const toggleActive = async (f: FieldRow) => {
    const res = await fetch(`/api/fields/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !f.is_active }),
    });
    if (res.ok) {
      setRows((prev) =>
        prev.map((x) => (x.id === f.id ? { ...x, is_active: !x.is_active } : x))
      );
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setSaving(true);
    try {
      const res = await fetch("/api/fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label,
          key: key || label.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
          field_type: fieldType,
          group_label: groupLabel,
          applies_to: appliesTo,
          options,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error || "Gagal menambah field.");
        return;
      }
      setLabel("");
      setKey("");
      setOptions("");
      setShowForm(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const grouped = new Map<string, FieldRow[]>();
  for (const r of rows) {
    const g = r.group_label || "Umum";
    const list = grouped.get(g) ?? [];
    list.push(r);
    grouped.set(g, list);
  }

  const inputClass =
    "h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-purple-500/15 p-2.5 text-purple-400">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">
              {rows.length} Field Dinamis Terdaftar
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Tambah field baru kapan saja tanpa ALTER TABLE — langsung tersedia di form Kontribusi.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Tutup Form" : "Tambah Field"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-[14px] border border-emerald-500/40 bg-[var(--bg-card)] p-5 space-y-4"
        >
          <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-400">
            Definisi Field Baru
          </h3>
          {err && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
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
                placeholder="luas_tanah_m2"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Tipe Data
              </label>
              <select
                value={fieldType}
                onChange={(e) => setFieldType(e.target.value)}
                className={inputClass}
              >
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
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
                  Opsi (pisahkan dengan koma)
                </label>
                <input
                  value={options}
                  onChange={(e) => setOptions(e.target.value)}
                  placeholder="Opsi A, Opsi B, Opsi C"
                  className={inputClass}
                />
              </div>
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
                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                      : "bg-[var(--bg-card-subtle)] text-[var(--text-muted)] border border-[var(--border-color)]"
                  }`}
                >
                  {seg}
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Menyimpan..." : "Simpan Field"}
          </button>
        </form>
      )}

      {loading && (
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center text-sm text-[var(--text-muted)]">
          Memuat field dinamis...
        </div>
      )}

      {!loading &&
        Array.from(grouped.entries()).map(([groupName, items]) => (
          <section
            key={groupName}
            className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]"
          >
            <div className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-400">
                {groupName} ({items.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-5 py-3">Label</th>
                    <th className="px-5 py-3">Key</th>
                    <th className="px-5 py-3">Tipe</th>
                    <th className="px-5 py-3">Segmen</th>
                    <th className="px-5 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--table-border)]">
                  {items.map((f) => (
                    <tr key={f.id} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-[var(--heading-text)]">
                          {f.label}
                        </div>
                        {f.description && (
                          <div className="text-xs text-[var(--text-muted)]">
                            {f.description}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-sky-400">
                        {f.key}
                      </td>
                      <td className="px-5 py-3">
                        <span className="inline-flex rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-indigo-300">
                          {f.field_type}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs text-[var(--text-muted)]">
                        {f.applies_to.join(", ")}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleActive(f)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase ${
                            f.is_active
                              ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                              : "bg-slate-500/15 text-slate-400 border border-slate-500/30"
                          }`}
                        >
                          {f.is_active ? "Aktif" : "Nonaktif"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
    </div>
  );
}
