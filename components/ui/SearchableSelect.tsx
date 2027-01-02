"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  maxVisible?: number;
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = "Pilih...",
  searchPlaceholder = "Ketik untuk mencari...",
  disabled = false,
  className = "",
  maxVisible = 50,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)
    );
  }, [options, query]);

  const visible = useMemo(
    () => filtered.slice(0, maxVisible),
    [filtered, maxVisible]
  );

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const hasEmptyOption = useMemo(
    () => options.some((o) => o.value === ""),
    [options]
  );

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className={`relative ${open ? "z-[1100]" : ""} ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
          setQuery("");
        }}
        className="flex h-10 w-full min-w-[140px] items-center justify-between gap-2 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-left text-sm text-[var(--text-main)] outline-none transition-colors hover:border-emerald-500/50 focus:border-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span
          className={`truncate ${
            selectedOption && selectedOption.value !== ""
              ? "text-[var(--text-main)]"
              : "text-[var(--text-muted)]"
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {hasEmptyOption && value !== "" && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Hapus pilihan"
              onClick={(e) => {
                e.stopPropagation();
                handleSelect("");
              }}
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-main)]"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[var(--text-muted)] transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-[1100] mt-1 min-w-[220px] overflow-hidden rounded-[12px] border border-[var(--border-color)] bg-[var(--bg-card)] shadow-xl">
          <div className="flex items-center gap-2 border-b border-[var(--border-color)] px-2.5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setOpen(false);
                  setQuery("");
                } else if (e.key === "Enter" && visible.length > 0) {
                  e.preventDefault();
                  handleSelect(visible[0].value);
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)] outline-none"
            />
          </div>

          <ul className="max-h-56 overflow-y-auto py-1 text-sm">
            {visible.length === 0 ? (
              <li className="px-3 py-2 text-center text-xs text-[var(--text-muted)]">
                Tidak ada hasil cocok
              </li>
            ) : (
              visible.map((opt) => {
                const active = opt.value === value;
                return (
                  <li key={`${opt.value}-${opt.label}`}>
                    <button
                      type="button"
                      onClick={() => handleSelect(opt.value)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors ${
                        active
                          ? "bg-emerald-500/15 font-semibold text-emerald-500"
                          : "text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {filtered.length > maxVisible && (
            <div className="border-t border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
              Menampilkan {maxVisible} dari {filtered.length} opsi — ketik untuk
              mempersempit
            </div>
          )}
        </div>
      )}
    </div>
  );
}
