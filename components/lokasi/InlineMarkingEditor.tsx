"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Pencil, Save, SlidersHorizontal, X } from "lucide-react";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { MultiCheckSelect } from "@/components/ui/MultiCheckSelect";
import {
  VolumeSliderInput,
  getFieldSliderBounds,
} from "@/components/ui/RangeSlider";
import { IpmiChecklistForm } from "@/components/marking/IpmiChecklistForm";
import { useConfirm } from "@/components/ui/ConfirmModal";
import {
  IPMI_DIMENSION_KEYS,
  IPMI_SYNC_FIELD_KEYS,
  hydrateChecklistFromValues,
} from "@/lib/ipmi";

interface FieldDef {
  id: string;
  key: string;
  label: string;
  field_type: string;
  is_active: boolean;
  applies_to: string[] | null;
  options: Array<string | { value: string; label?: string }> | null;
  group_label: string | null;
}

function normalizeOptions(
  opts: FieldDef["options"]
): { value: string; label: string }[] {
  if (!Array.isArray(opts)) return [];
  return opts
    .map((o) =>
      typeof o === "string"
        ? { value: o, label: o }
        : { value: String(o.value ?? ""), label: String(o.label ?? o.value ?? "") }
    )
    .filter((o) => o.value !== "");
}

interface InlineMarkingEditorProps {
  locationId: string;
  locationType?: string;
  initialLevel?: string | null;
}

export function InlineMarkingEditor({
  locationId,
  locationType = "mosque",
}: InlineMarkingEditorProps) {
  const router = useRouter();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fieldDefs, setFieldDefs] = useState<FieldDef[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [ipmiChecklist, setIpmiChecklist] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setNotice(null);

    Promise.all([
      fetch("/api/fields").then((r) => r.json()),
      fetch(`/api/marking/${locationId}`).then((r) => r.json()),
    ])
      .then(([fieldsJson, valsJson]) => {
        if (!active) return;
        const allDefs: FieldDef[] = fieldsJson.data ?? [];
        const segDefs = allDefs.filter(
          (f) =>
            f.is_active &&
            f.key !== "skor_ipmi_total" &&
            f.key !== "ipmi_checklist" &&
            (locationType !== "mosque" ||
              (!IPMI_DIMENSION_KEYS.has(f.key) &&
                !IPMI_SYNC_FIELD_KEYS.has(f.key))) &&
            (!f.applies_to ||
              f.applies_to.length === 0 ||
              f.applies_to.includes(locationType))
        );
        const loadedVals = (valsJson.values ?? {}) as Record<string, unknown>;
        setFieldDefs(segDefs);
        setValues(loadedVals);
        if (locationType === "mosque") {
          setIpmiChecklist(hydrateChecklistFromValues(loadedVals));
        }
      })
      .catch(() => {
        if (active) {
          setNotice({
            type: "error",
            text: "Gagal memuat daftar field dinamis lokasi ini.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, locationId, locationType]);

  const grouped = useMemo(() => {
    const map = new Map<string, FieldDef[]>();
    for (const f of fieldDefs) {
      const g = f.group_label || "Umum";
      if (!map.has(g)) map.set(g, []);
      map.get(g)!.push(f);
    }
    return Array.from(map.entries());
  }, [fieldDefs]);

  const setVal = (key: string, val: unknown) => {
    setValues((prev) => ({ ...prev, [key]: val }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await confirm({
      title: "Konfirmasi Simpan Perubahan",
      description: "Simpan seluruh perubahan atribut & penilaian IPMI lokasi ini?",
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;
    setSaving(true);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {};
      for (const f of fieldDefs) {
        const v = values[f.key];
        if (v === undefined || v === null || v === "") continue;
        if (Array.isArray(v) && v.length === 0) continue;
        payload[f.key] = v;
      }

      if (Object.keys(payload).length === 0 && locationType !== "mosque") {
        setNotice({
          type: "error",
          text: "Isi minimal 1 atribut/field terlebih dahulu.",
        });
        return;
      }

      const res = await fetch(`/api/marking/${locationId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          values: payload,
          ...(locationType === "mosque" ? { ipmiChecklist } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const errMsg =
          typeof json.error === "string"
            ? json.error
            : json.error?.message || "Gagal menyimpan perubahan atribut.";
        setNotice({
          type: "error",
          text: errMsg,
        });
        toast.error(errMsg);
        return;
      }

      const okMsg =
        "Seluruh perubahan atribut & field dinamis berhasil disimpan.";
      setNotice({
        type: "success",
        text: okMsg,
      });
      toast.success(okMsg);
      router.refresh();
      setTimeout(() => {
        setOpen(false);
        setNotice(null);
      }, 900);
    } catch {
      const netErr = "Terjadi kesalahan jaringan saat menyimpan.";
      setNotice({
        type: "error",
        text: netErr,
      });
      toast.error(netErr);
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-[10px] border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-400"
      >
        <Pencil className="h-3.5 w-3.5" />
        Ubah Atribut &amp; Field Dinamis
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSave}
      className="mt-4 w-full space-y-5 rounded-[12px] border border-emerald-500/40 bg-[var(--bg-card-subtle)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
          <SlidersHorizontal className="h-4 w-4" />
          Edit Semua Atribut &amp; Field Dinamis ({fieldDefs.length} field)
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            title="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-6 text-center text-xs text-[var(--text-muted)]">
          Memuat seluruh field dinamis...
        </div>
      ) : (
        <div className="space-y-5">
          {locationType === "mosque" && (
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                Penilaian IPMI Objektif (Checklist Indikator Faktual)
              </div>
              <IpmiChecklistForm
                checklist={ipmiChecklist}
                onChange={setIpmiChecklist}
                currentLevel={String(values.level_masjid ?? "")}
                onApplyRecommendedLevel={(lvl) => setVal("level_masjid", lvl)}
                compact
              />
            </div>
          )}

          {grouped.map(([groupName, items]) => (
            <div key={groupName} className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                {groupName}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((f) => {
                  const rawVal = values[f.key];
                  if (f.field_type === "select") {
                    const opts = normalizeOptions(f.options);
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label}
                        </label>
                        <SearchableSelect
                          value={
                            rawVal !== undefined && rawVal !== null
                              ? String(rawVal)
                              : ""
                          }
                          onChange={(v) => setVal(f.key, v)}
                          options={[
                            { value: "", label: `Pilih ${f.label}` },
                            ...opts,
                          ]}
                          placeholder={`Pilih ${f.label}`}
                        />
                      </div>
                    );
                  }

                  if (f.field_type === "multiselect") {
                    const opts = normalizeOptions(f.options);
                    const arr = Array.isArray(rawVal)
                      ? rawVal.map(String)
                      : typeof rawVal === "string" && rawVal
                        ? rawVal.split(",").map((s) => s.trim()).filter(Boolean)
                        : [];
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label} (Multi-Ceklis)
                        </label>
                        <MultiCheckSelect
                          values={arr}
                          onChange={(vals) => setVal(f.key, vals)}
                          options={opts}
                          placeholder={`Pilih ${f.label}...`}
                        />
                      </div>
                    );
                  }

                  if (f.field_type === "boolean") {
                    const strBool =
                      rawVal === true || rawVal === "true"
                        ? "true"
                        : rawVal === false || rawVal === "false"
                          ? "false"
                          : "";
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label}
                        </label>
                        <SearchableSelect
                          value={strBool}
                          onChange={(v) =>
                            setVal(f.key, v === "" ? "" : v === "true")
                          }
                          options={[
                            { value: "", label: "Belum diisi" },
                            { value: "true", label: "Ya" },
                            { value: "false", label: "Tidak" },
                          ]}
                          placeholder="Belum diisi"
                        />
                      </div>
                    );
                  }

                  if (f.field_type === "number" || f.field_type === "integer") {
                    const bounds = getFieldSliderBounds(f);
                    return (
                      <div key={f.key}>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                          {f.label}
                        </label>
                        <VolumeSliderInput
                          minBound={bounds.min}
                          maxBound={bounds.max}
                          value={
                            rawVal !== undefined && rawVal !== null
                              ? String(rawVal)
                              : ""
                          }
                          onChange={(v) => setVal(f.key, v)}
                        />
                      </div>
                    );
                  }

                  return (
                    <div key={f.key}>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        {f.label}
                      </label>
                      <input
                        type={f.field_type === "date" ? "date" : "text"}
                        value={
                          rawVal !== undefined && rawVal !== null
                            ? String(rawVal)
                            : ""
                        }
                        onChange={(e) => setVal(f.key, e.target.value)}
                        placeholder={`Isi ${f.label.toLowerCase()}...`}
                        className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {notice && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                notice.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
              }`}
            >
              {notice.type === "success" && (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              )}
              {notice.text}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-color)] pt-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Menyimpan..." : "Simpan Semua Perubahan"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-9 rounded-[10px] border border-[var(--border-color)] px-3.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            >
              Batal
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
