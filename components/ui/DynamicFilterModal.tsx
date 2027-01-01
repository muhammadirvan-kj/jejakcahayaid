"use client";

import React, { useMemo, useState } from "react";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { MultiCheckSelect } from "@/components/ui/MultiCheckSelect";
import { RangeSlider } from "@/components/ui/RangeSlider";
import { IPMI_DIMENSIONS } from "@/lib/ipmi";

export interface DynamicFieldDef {
  id: string;
  key: string;
  label: string;
  field_type: string;
  is_active: boolean;
  applies_to: string[] | null;
  options: Array<string | { value: string; label?: string }> | null;
  validation?: { min?: number; max?: number } | null;
  group_label?: string | null;
}

export type DynamicFilterState = Record<
  string,
  string | string[] | { min?: string; max?: string }
>;

function normalizeOptions(
  opts: DynamicFieldDef["options"]
): { value: string; label: string }[] {
  if (!Array.isArray(opts)) return [];
  return opts
    .map((o) =>
      typeof o === "string"
        ? { value: o, label: o }
        : {
            value: String(o.value ?? ""),
            label: String(o.label ?? o.value ?? ""),
          }
    )
    .filter((o) => o.value !== "");
}

function getRangeBounds(f: DynamicFieldDef): { min: number; max: number } {
  const vMin =
    typeof f.validation?.min === "number" ? f.validation.min : undefined;
  const vMax =
    typeof f.validation?.max === "number" ? f.validation.max : undefined;
  if (vMin !== undefined && vMax !== undefined && vMax > vMin) {
    return { min: vMin, max: vMax };
  }
  const keyLower = `${f.key} ${f.label}`.toLowerCase();
  if (
    keyLower.includes("ipmi") ||
    keyLower.includes("skor") ||
    keyLower.includes("persen")
  ) {
    return { min: vMin ?? 0, max: vMax ?? 100 };
  }
  if (
    keyLower.includes("jamaah") ||
    keyLower.includes("kapasitas") ||
    keyLower.includes("santri") ||
    keyLower.includes("siswa")
  ) {
    return { min: vMin ?? 0, max: vMax ?? 5000 };
  }
  return { min: vMin ?? 0, max: vMax ?? 200 };
}

export function ActiveDynamicFilterChips({
  fieldDefs,
  dynamicFilters,
  onRemove,
  onClearAll,
}: {
  fieldDefs: DynamicFieldDef[];
  dynamicFilters: DynamicFilterState;
  onRemove: (key: string) => void;
  onClearAll: () => void;
}) {
  const entries = Object.entries(dynamicFilters).filter(([, v]) => {
    if (typeof v === "string") return v.trim().length > 0;
    if (Array.isArray(v)) return v.length > 0;
    if (v && typeof v === "object") {
      return Boolean(v.min?.trim() || v.max?.trim());
    }
    return false;
  });

  if (entries.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
        Filter aktif:
      </span>
      {entries.map(([key, val]) => {
        const fd = fieldDefs.find((f) => f.key === key);
        const label = fd?.label ?? key;
        let display = "";
        if (typeof val === "string") {
          display = val === "true" ? "Ya" : val === "false" ? "Tidak" : val;
        } else if (Array.isArray(val)) {
          display = `${val.length} dipilih`;
        } else if (val && typeof val === "object") {
          display = `${val.min || "0"}–${val.max || "∞"}`;
        }
        return (
          <span
            key={key}
            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
          >
            <span>
              {label}: <strong>{display}</strong>
            </span>
            <button
              type="button"
              onClick={() => onRemove(key)}
              className="rounded-full p-0.5 hover:bg-emerald-500/20"
              aria-label={`Hapus filter ${label}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}
      <button
        type="button"
        onClick={onClearAll}
        className="text-[11px] font-semibold text-[var(--text-muted)] underline hover:text-[var(--heading-text)]"
      >
        Hapus semua
      </button>
    </div>
  );
}

export function DynamicFilterModal({
  open,
  onClose,
  label,
  type,
  fieldDefs,
  dynamicFilters,
  onChange,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  type: string;
  fieldDefs: DynamicFieldDef[];
  dynamicFilters: DynamicFilterState;
  onChange: React.Dispatch<React.SetStateAction<DynamicFilterState>>;
  onReset: () => void;
}) {
  const [activeGroup, setActiveGroup] = useState<string>("all");

  const ipmiKeys = useMemo(
    () => new Set(["skor_ipmi_total", ...IPMI_DIMENSIONS.map((d) => d.key)]),
    []
  );

  const hasIpmi = useMemo(
    () => type === "mosque" && fieldDefs.some((f) => ipmiKeys.has(f.key)),
    [type, fieldDefs, ipmiKeys]
  );

  const visibleFields = useMemo(() => {
    if (!hasIpmi || activeGroup === "all") return fieldDefs;
    if (activeGroup === "ipmi") {
      return fieldDefs.filter((f) => ipmiKeys.has(f.key));
    }
    return fieldDefs.filter((f) => !ipmiKeys.has(f.key));
  }, [fieldDefs, hasIpmi, activeGroup, ipmiKeys]);

  const activeCount = useMemo(
    () =>
      Object.values(dynamicFilters).filter((v) => {
        if (typeof v === "string") return v.trim().length > 0;
        if (Array.isArray(v)) return v.length > 0;
        if (v && typeof v === "object") return Boolean(v.min || v.max);
        return false;
      }).length,
    [dynamicFilters]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-color)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-emerald-500" />
            <div>
              <h3 className="font-[family-name:var(--font-cabin)] text-sm font-bold text-[var(--heading-text)]">
                Filter Lanjutan — {label}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {fieldDefs.length} atribut dinamis tersedia
                {activeCount > 0 ? ` · ${activeCount} filter aktif` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)]"
            aria-label="Tutup modal filter"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Group Tabs (compact for mosque) */}
        {hasIpmi && (
          <div className="flex items-center gap-1.5 border-b border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-5 py-2">
            {[
              { id: "all", label: `Semua (${fieldDefs.length})` },
              {
                id: "general",
                label: `Umum & Fasilitas (${fieldDefs.filter((f) => !ipmiKeys.has(f.key)).length})`,
              },
              {
                id: "ipmi",
                label: `Indikator IPMI (${fieldDefs.filter((f) => ipmiKeys.has(f.key)).length})`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveGroup(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeGroup === tab.id
                    ? "bg-emerald-600 text-white"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Scrollable Compact Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {visibleFields.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Belum ada field dinamis aktif untuk kategori ini.
            </p>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {visibleFields.map((f) => {
                const val = dynamicFilters[f.key];
                if (f.field_type === "select") {
                  const opts = normalizeOptions(f.options);
                  return (
                    <div key={f.key}>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        {f.label}
                      </label>
                      <SearchableSelect
                        value={typeof val === "string" ? val : ""}
                        onChange={(v) =>
                          onChange((prev) => {
                            const next = { ...prev };
                            if (!v) delete next[f.key];
                            else next[f.key] = v;
                            return next;
                          })
                        }
                        options={[
                          { value: "", label: `Semua ${f.label}` },
                          ...opts,
                        ]}
                        placeholder={`Semua ${f.label}`}
                      />
                    </div>
                  );
                }
                if (f.field_type === "multiselect") {
                  const opts = normalizeOptions(f.options);
                  const selected = Array.isArray(val) ? val : [];
                  return (
                    <div key={f.key}>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        {f.label} (Multi-Ceklis)
                      </label>
                      <MultiCheckSelect
                        values={selected}
                        onChange={(vals) =>
                          onChange((prev) => {
                            const next = { ...prev };
                            if (vals.length === 0) delete next[f.key];
                            else next[f.key] = vals;
                            return next;
                          })
                        }
                        options={opts}
                        placeholder={`Pilih ${f.label}...`}
                      />
                    </div>
                  );
                }
                if (f.field_type === "boolean") {
                  return (
                    <div key={f.key}>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        {f.label}
                      </label>
                      <SearchableSelect
                        value={typeof val === "string" ? val : ""}
                        onChange={(v) =>
                          onChange((prev) => {
                            const next = { ...prev };
                            if (!v) delete next[f.key];
                            else next[f.key] = v;
                            return next;
                          })
                        }
                        options={[
                          { value: "", label: "Semua" },
                          { value: "true", label: "Ya" },
                          { value: "false", label: "Tidak" },
                        ]}
                        placeholder="Semua"
                      />
                    </div>
                  );
                }
                const ipmiDim = IPMI_DIMENSIONS.find((d) => d.key === f.key);
                if (ipmiDim) {
                  const selected = Array.isArray(val) ? val : [];
                  return (
                    <div key={f.key}>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        {f.label} (Ceklis Indikator)
                      </label>
                      <MultiCheckSelect
                        values={selected}
                        onChange={(vals) =>
                          onChange((prev) => {
                            const next = { ...prev };
                            if (vals.length === 0) delete next[f.key];
                            else next[f.key] = vals;
                            return next;
                          })
                        }
                        options={ipmiDim.indicators.map((ind) => ({
                          value: ind.id,
                          label: ind.label,
                        }))}
                        placeholder={`Pilih indikator ${ipmiDim.label}...`}
                      />
                    </div>
                  );
                }
                if (f.field_type === "number" || f.field_type === "integer") {
                  const range =
                    val && typeof val === "object" && !Array.isArray(val)
                      ? val
                      : {};
                  const bounds = getRangeBounds(f);
                  return (
                    <div key={f.key}>
                      <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                        {f.label}
                      </label>
                      <RangeSlider
                        minBound={bounds.min}
                        maxBound={bounds.max}
                        valueMin={
                          range.min !== undefined && range.min !== ""
                            ? Number(range.min)
                            : undefined
                        }
                        valueMax={
                          range.max !== undefined && range.max !== ""
                            ? Number(range.max)
                            : undefined
                        }
                        onChange={(mn, mx) =>
                          onChange((prev) => {
                            const next = { ...prev };
                            if (mn === undefined && mx === undefined) {
                              delete next[f.key];
                            } else {
                              next[f.key] = {
                                ...(mn !== undefined
                                  ? { min: String(mn) }
                                  : {}),
                                ...(mx !== undefined
                                  ? { max: String(mx) }
                                  : {}),
                              };
                            }
                            return next;
                          })
                        }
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
                      placeholder={`Filter ${f.label.toLowerCase()}...`}
                      value={typeof val === "string" ? val : ""}
                      onChange={(e) => {
                        const v = e.target.value;
                        onChange((prev) => {
                          const next = { ...prev };
                          if (!v) delete next[f.key];
                          else next[f.key] = v;
                          return next;
                        });
                      }}
                      className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-xs"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onReset}
            disabled={activeCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Filter Dinamis
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Terapkan Filter{activeCount > 0 ? ` (${activeCount})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
