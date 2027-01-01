"use client";

import React, { useMemo } from "react";
import { CheckCircle2, Sparkles } from "lucide-react";
import {
  IPMI_DIMENSIONS,
  calculateIpmiFromChecklist,
} from "@/lib/ipmi";

interface IpmiChecklistFormProps {
  checklist: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
  currentLevel?: string;
  onApplyRecommendedLevel?: (level: string) => void;
  compact?: boolean;
}

export function IpmiChecklistForm({
  checklist,
  onChange,
  currentLevel,
  onApplyRecommendedLevel,
  compact = false,
}: IpmiChecklistFormProps) {
  const calc = useMemo(
    () => calculateIpmiFromChecklist(checklist),
    [checklist]
  );

  const toggle = (id: string) => {
    onChange({
      ...checklist,
      [id]: !checklist[id],
    });
  };

  const toggleAllDimension = (ids: string[], checkAll: boolean) => {
    const next = { ...checklist };
    for (const id of ids) {
      next[id] = checkAll;
    }
    onChange(next);
  };

  return (
    <div className="space-y-4">
      {/* Ringkasan Skor Otomatis & Rekomendasi Level */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Skor IPMI Total (Hitung Otomatis dari Indikator)
          </div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[var(--heading-text)]">
              {calc.totalScore}
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              / 100 · {calc.checkedCount}/{calc.totalIndicators} indikator terpenuhi
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5" />
              Rekomendasi: {calc.recommendedLevel}
            </span>
          </div>
          {onApplyRecommendedLevel &&
            currentLevel !== calc.recommendedLevel && (
              <button
                type="button"
                onClick={() => onApplyRecommendedLevel(calc.recommendedLevel)}
                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Terapkan {calc.recommendedLevel}
              </button>
            )}
        </div>
      </div>

      {/* 8 Dimensi Checklist */}
      <div
        className={`grid gap-3 ${
          compact ? "sm:grid-cols-2" : "sm:grid-cols-2"
        }`}
      >
        {IPMI_DIMENSIONS.map((dim) => {
          const score = calc.dimensionScores[dim.key] ?? 0;
          const allChecked = dim.indicators.every((i) => Boolean(checklist[i.id]));
          const ids = dim.indicators.map((i) => i.id);

          return (
            <div
              key={dim.key}
              className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[var(--heading-text)]">
                    {dim.label}{" "}
                    <span className="font-normal text-[var(--text-muted)]">
                      ({dim.weight}%)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAllDimension(ids, !allChecked)}
                    className="text-[10px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                  >
                    {allChecked ? "Reset" : "Pilih Semua"}
                  </button>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                      score >= 75
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : score >= 50
                          ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                          : "bg-slate-500/15 text-[var(--text-muted)]"
                    }`}
                  >
                    {score}
                  </span>
                </div>
              </div>

              <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${score}%` }}
                />
              </div>

              <div className="space-y-1.5">
                {dim.indicators.map((ind) => {
                  const checked = Boolean(checklist[ind.id]);
                  return (
                    <label
                      key={ind.id}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                        checked
                          ? "border-emerald-500/40 bg-emerald-500/10 text-[var(--heading-text)]"
                          : "border-transparent bg-[var(--bg-card)] text-[var(--text-muted)] hover:border-[var(--border-color)]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(ind.id)}
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-emerald-600"
                      />
                      <span className="leading-snug">{ind.label}</span>
                      {checked && (
                        <CheckCircle2 className="ml-auto mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
