"use client";

import React from "react";
import { RotateCcw } from "lucide-react";

export function getFieldSliderBounds(f: {
  key: string;
  label: string;
  validation?: { min?: number; max?: number } | null;
}): { min: number; max: number } {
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

interface RangeSliderProps {
  minBound: number;
  maxBound: number;
  step?: number;
  valueMin?: number;
  valueMax?: number;
  onChange: (min?: number, max?: number) => void;
}

/**
 * Single-thumb slider ala kontrol volume untuk filter (>= nilai).
 * Angka yang digeser selalu tampil jelas di atas slider.
 */
export function RangeSlider({
  minBound,
  maxBound,
  step = 1,
  valueMin,
  onChange,
}: RangeSliderProps) {
  const safeMaxBound = maxBound > minBound ? maxBound : minBound + 100;
  const isActive = valueMin !== undefined && Number.isFinite(valueMin);
  const current = isActive
    ? Math.min(Math.max(valueMin, minBound), safeMaxBound)
    : minBound;
  const pct = ((current - minBound) / (safeMaxBound - minBound)) * 100;

  return (
    <div className="rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 py-2">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <span
          className={`font-mono font-bold ${
            isActive
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-[var(--text-muted)]"
          }`}
        >
          {isActive ? `≥ ${current.toLocaleString("id-ID")}` : "Semua"}
        </span>
        {isActive ? (
          <button
            type="button"
            onClick={() => onChange(undefined, undefined)}
            title="Reset filter"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-red-500"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Reset
          </button>
        ) : (
          <span className="text-[10px] text-[var(--text-dim)]">
            maks {safeMaxBound.toLocaleString("id-ID")}
          </span>
        )}
      </div>

      <div className="relative flex h-5 items-center">
        <div className="h-1.5 w-full rounded-full bg-[var(--border-color)]" />
        <div
          className="pointer-events-none absolute left-0 h-1.5 rounded-full bg-emerald-500"
          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        />
        <input
          type="range"
          min={minBound}
          max={safeMaxBound}
          step={step}
          value={current}
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange(v <= minBound ? undefined : v, undefined);
          }}
          aria-label="Nilai filter minimum"
          className="absolute inset-0 h-5 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-emerald-500 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-emerald-500 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
        />
      </div>
    </div>
  );
}

/**
 * Single-thumb slider ala kontrol volume untuk form input angka.
 * Konsisten dengan slider filter; angka live selalu terlihat & bisa diketik langsung.
 */
export function VolumeSliderInput({
  minBound = 0,
  maxBound = 200,
  step = 1,
  value,
  onChange,
}: {
  minBound?: number;
  maxBound?: number;
  step?: number;
  value: string | number | undefined | null;
  onChange: (nextVal: string) => void;
}) {
  const safeMaxBound = maxBound > minBound ? maxBound : minBound + 100;
  const parsed =
    value !== "" && value !== undefined && value !== null
      ? Number(value)
      : NaN;
  const hasVal = Number.isFinite(parsed);
  const clamped = hasVal
    ? Math.min(Math.max(parsed, minBound), safeMaxBound)
    : minBound;
  const pct = ((clamped - minBound) / (safeMaxBound - minBound)) * 100;

  return (
    <div className="rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 py-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
          {hasVal ? parsed.toLocaleString("id-ID") : "0"}
        </span>
        <input
          type="number"
          min={minBound}
          step={step}
          value={value !== undefined && value !== null ? String(value) : ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          className="h-6 w-20 rounded-md border border-[var(--border-color)] bg-[var(--bg-card)] px-2 text-right font-mono text-xs font-semibold text-[var(--text-main)] outline-none focus:border-emerald-500"
        />
      </div>

      <div className="relative flex h-5 items-center">
        <div className="h-1.5 w-full rounded-full bg-[var(--border-color)]" />
        <div
          className="pointer-events-none absolute left-0 h-1.5 rounded-full bg-emerald-500"
          style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        />
        <input
          type="range"
          min={minBound}
          max={safeMaxBound}
          step={step}
          value={clamped}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Geser nilai angka"
          className="absolute inset-0 h-5 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-emerald-500 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-emerald-500 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
        />
      </div>
    </div>
  );
}
