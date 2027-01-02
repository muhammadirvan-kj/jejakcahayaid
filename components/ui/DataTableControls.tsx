"use client";

import React from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { formatNumber } from "@/lib/utils";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

export function DataTableSearch({
  value,
  onChange,
  onSubmit,
  placeholder = "Cari data...",
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
}) {
  return (
    <div className="relative min-w-[220px] flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-dim)]" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onSubmit) {
            e.preventDefault();
            onSubmit();
          }
        }}
        placeholder={placeholder}
        className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] pl-9 pr-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
      />
    </div>
  );
}

export function DataTablePagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(total, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3 text-xs text-[var(--text-muted)]">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Menampilkan{" "}
          <strong className="text-[var(--heading-text)]">
            {formatNumber(start)}–{formatNumber(end)}
          </strong>{" "}
          dari{" "}
          <strong className="text-[var(--heading-text)]">
            {formatNumber(total)}
          </strong>{" "}
          data
        </span>
        <div className="inline-flex items-center gap-1.5">
          <span>Baris:</span>
          <SearchableSelect
            value={String(pageSize)}
            onChange={(v) => {
              onPageSizeChange(Number(v));
              onPageChange(1);
            }}
            options={PAGE_SIZE_OPTIONS.map((n) => ({
              value: String(n),
              label: String(n),
            }))}
            className="w-24"
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-2.5 font-medium text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Sebelumnya
        </button>
        <span className="px-1 font-medium text-[var(--heading-text)]">
          Hal {formatNumber(safePage)} / {formatNumber(totalPages)}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-2.5 font-medium text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
        >
          Berikutnya
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
