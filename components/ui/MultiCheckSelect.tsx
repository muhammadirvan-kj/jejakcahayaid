"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface MultiOption {
  value: string;
  label: string;
}

interface MultiCheckSelectProps {
  values: string[];
  onChange: (values: string[]) => void;
  options: MultiOption[];
  placeholder?: string;
  className?: string;
}

export function MultiCheckSelect({
  values,
  onChange,
  options,
  placeholder = "Pilih satu atau lebih...",
  className = "",
}: MultiCheckSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(term) ||
        o.value.toLowerCase().includes(term)
    );
  }, [options, search]);

  const selectedSet = useMemo(() => new Set(values), [values]);

  const toggleValue = (val: string) => {
    if (selectedSet.has(val)) {
      onChange(values.filter((v) => v !== val));
    } else {
      onChange([...values, val]);
    }
  };

  const displayLabel = useMemo(() => {
    if (values.length === 0) return placeholder;
    if (values.length <= 2) {
      return values
        .map((v) => options.find((o) => o.value === v)?.label ?? v)
        .join(", ");
    }
    return `${values.length} opsi dipilih`;
  }, [values, options, placeholder]);

  return (
    <div ref={containerRef} className={`relative ${open ? "z-[1100]" : ""} ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-left text-sm text-[var(--text-main)] outline-none hover:border-emerald-500/60 focus:border-emerald-500"
      >
        <span
          className={`truncate ${
            values.length === 0
              ? "text-[var(--text-muted)]"
              : "font-medium text-emerald-600 dark:text-emerald-400"
          }`}
        >
          {displayLabel}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {values.length > 0 && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              title="Bersihkan pilihan"
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-red-500"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
        </div>
      </button>

      {open && (
        <div className="absolute z-[1100] mt-1 w-full rounded-[12px] border border-[var(--border-color)] bg-[var(--bg-card)] p-2 shadow-xl">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari opsi..."
              className="h-8 w-full rounded-lg border border-[var(--border-color)] bg-[var(--input-bg)] pl-8 pr-2 text-xs text-[var(--text-main)] outline-none focus:border-emerald-500"
            />
          </div>
          <div className="max-h-48 space-y-0.5 overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="py-3 text-center text-xs text-[var(--text-muted)]">
                Opsi tidak ditemukan.
              </div>
            ) : (
              filtered.map((opt) => {
                const checked = selectedSet.has(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleValue(opt.value)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                      checked
                        ? "bg-emerald-500/10 font-semibold text-emerald-600 dark:text-emerald-400"
                        : "text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : "border-[var(--border-color)] bg-[var(--input-bg)]"
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
