"use client";

import React from "react";
import { RotateCcw } from "lucide-react";

interface RangeSliderProps {
  minBound: number;
  maxBound: number;
  step?: number;
  valueMin?: number;
  valueMax?: number;
  onChange: (min?: number, max?: number) => void;
}

export function RangeSlider({
  minBound,
  maxBound,
  step = 1,
  valueMin,
  valueMax,
  onChange,
}: RangeSliderProps) {
  const safeMaxBound = maxBound > minBound ? maxBound : minBound + 100;
  const currentMin =
    valueMin !== undefined && Number.isFinite(valueMin)
      ? Math.min(Math.max(valueMin, minBound), safeMaxBound)
      : minBound;
  const currentMax =
    valueMax !== undefined && Number.isFinite(valueMax)
      ? Math.min(Math.max(valueMax, minBound), safeMaxBound)
      : safeMaxBound;

  const isActive = valueMin !== undefined || valueMax !== undefined;
  const range = safeMaxBound - minBound;
  const leftPct = ((currentMin - minBound) / range) * 100;
  const rightPct = ((currentMax - minBound) / range) * 100;

  const handleMinChange = (raw: number) => {
    const nextMin = Math.min(raw, currentMax);
    onChange(
      nextMin === minBound && currentMax === safeMaxBound ? undefined : nextMin,
      currentMax === safeMaxBound ? valueMax : currentMax
    );
  };

  const handleMaxChange = (raw: number) => {
    const nextMax = Math.max(raw, currentMin);
    onChange(
      currentMin === minBound ? valueMin : currentMin,
      nextMax === safeMaxBound && currentMin === minBound ? undefined : nextMax
    );
  };

  return (
    <div className="rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 py-2">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-mono font-semibold">
          <span
            className={
              isActive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-[var(--text-muted)]"
            }
          >
            {currentMin.toLocaleString("id-ID")}
          </span>
          <span className="text-[var(--text-dim)]">–</span>
          <span
            className={
              isActive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-[var(--text-muted)]"
            }
          >
            {currentMax.toLocaleString("id-ID")}
          </span>
        </div>
        {isActive ? (
          <button
            type="button"
            onClick={() => onChange(undefined, undefined)}
            title="Reset rentang"
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-red-500"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Reset
          </button>
        ) : (
          <span className="text-[10px] text-[var(--text-dim)]">Semua</span>
        )}
      </div>

      <div className="relative flex h-5 items-center">
        {/* Track background */}
        <div className="h-1.5 w-full rounded-full bg-[var(--border-color)]" />
        {/* Active range highlight */}
        <div
          className="pointer-events-none absolute h-1.5 rounded-full bg-emerald-500"
          style={{
            left: `${leftPct}%`,
            width: `${Math.max(rightPct - leftPct, 0)}%`,
          }}
        />
        {/* Min thumb */}
        <input
          type="range"
          min={minBound}
          max={safeMaxBound}
          step={step}
          value={currentMin}
          onChange={(e) => handleMinChange(Number(e.target.value))}
          aria-label="Nilai minimum"
          className="pointer-events-none absolute inset-0 h-5 w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-emerald-500 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-emerald-500 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
        />
        {/* Max thumb */}
        <input
          type="range"
          min={minBound}
          max={safeMaxBound}
          step={step}
          value={currentMax}
          onChange={(e) => handleMaxChange(Number(e.target.value))}
          aria-label="Nilai maksimum"
          className="pointer-events-none absolute inset-0 h-5 w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-emerald-500 [&::-moz-range-thumb]:bg-white [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-emerald-500 [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow"
        />
      </div>
    </div>
  );
}
