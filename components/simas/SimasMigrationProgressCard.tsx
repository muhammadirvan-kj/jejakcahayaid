"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Layers,
  RefreshCw,
} from "lucide-react";
import { formatNumber } from "@/lib/utils";

interface SimasProgressData {
  total_simas: number;
  promoted: number;
  remaining: number;
  progress_pct: number;
  detail_fetched: number;
  coord_ok: number;
  total_locations_mosque: number;
  masjid_target?: number;
  masjid_synced?: number;
  masjid_remaining?: number;
  mushalla_target?: number;
  mushalla_synced?: number;
  mushalla_remaining?: number;
  pages_done?: number;
  pages_total?: number;
  retry_pending?: number;
  breakdown_level: "provinsi" | "kabkota" | "kecamatan";
  breakdown: Array<{
    code: string;
    name: string;
    total_simas: number;
    promoted: number;
    remaining: number;
    pct: number;
  }>;
}

export function SimasMigrationProgressCard({
  region,
  compact = false,
}: {
  region?: string;
  compact?: boolean;
}) {
  const [data, setData] = useState<SimasProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showBreakdown, setShowBreakdown] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const qs = region ? `?region=${encodeURIComponent(region)}` : "";
      const res = await fetch(`/api/simas/progress${qs}`);
      const json = await res.json();
      if (json.data) setData(json.data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region]);

  const pct = data?.progress_pct ?? 0;
  const levelLabel =
    data?.breakdown_level === "kabkota"
      ? "Kab/Kota"
      : data?.breakdown_level === "kecamatan"
        ? "Kecamatan"
        : "Provinsi";

  return (
    <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
            <ArrowRightLeft className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-[family-name:var(--font-cabin)] text-sm font-bold text-[var(--heading-text)]">
              Progress Migrasi SIMAS → Locations
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Monitoring real-time data masjid &amp; mushalla SIMAS yang sudah terinput ke tabel produksi
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {data && data.breakdown.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBreakdown((s) => !s)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)]"
            >
              <span>Rincian per {levelLabel}</span>
              {showBreakdown ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            aria-label="Muat ulang progress SIMAS"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3.5">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-semibold text-[var(--heading-text)]">
            {data ? formatNumber(data.promoted) : "—"} /{" "}
            {data ? formatNumber(data.total_simas) : "—"} masjid &amp; mushalla SIMAS terinput
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            {pct}%
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-card-subtle)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-500"
            style={{ width: `${Math.min(100, Math.max(pct > 0 ? 1.5 : 0, pct))}%` }}
          />
        </div>
        {data && typeof data.masjid_target === "number" && (
          <div className="mt-2.5 grid gap-2 text-[11px] sm:grid-cols-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-2.5 py-1.5">
              <span className="font-semibold text-[var(--heading-text)]">Masjid</span>
              <span className="text-[var(--text-muted)]">
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {formatNumber(data.masjid_synced ?? 0)}
                </strong>{" "}
                / {formatNumber(data.masjid_target)} terinput
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-2.5 py-1.5">
              <span className="font-semibold text-[var(--heading-text)]">Mushalla</span>
              <span className="text-[var(--text-muted)]">
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {formatNumber(data.mushalla_synced ?? 0)}
                </strong>{" "}
                / {formatNumber(data.mushalla_target ?? 0)} terinput
                {data.pages_total ? (
                  <span className="ml-1.5">
                    · hal. {formatNumber(data.pages_done ?? 0)}/{formatNumber(data.pages_total)}
                  </span>
                ) : null}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* 4 Mini Metrics */}
      <div
        className={`mt-3.5 grid gap-2.5 ${compact ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2 sm:grid-cols-4"}`}
      >
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
            <Database className="h-3 w-3" />
            Total Target SIMAS
          </div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-lg font-bold">
            {data ? formatNumber(data.total_simas) : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3 w-3" />
            Terinput ke Locations
          </div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-lg font-bold">
            {data ? formatNumber(data.promoted) : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-2.5">
          <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
            Sisa Belum Migrasi
          </div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-lg font-bold">
            {data ? formatNumber(data.remaining) : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-2.5">
          <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-purple-600 dark:text-purple-400">
            <Layers className="h-3 w-3" />
            Total Masjid &amp; Mushalla
          </div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-lg font-bold">
            {data ? formatNumber(data.total_locations_mosque) : "—"}
          </div>
        </div>
      </div>

      {/* Collapsible Breakdown */}
      {showBreakdown && data && data.breakdown.length > 0 && (
        <div className="mt-3.5 overflow-x-auto rounded-xl border border-[var(--border-color)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-card-subtle)] text-[10px] uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2">{levelLabel}</th>
                <th className="px-3 py-2 text-right">SIMAS</th>
                <th className="px-3 py-2 text-right">Terinput</th>
                <th className="px-3 py-2 text-right">Sisa</th>
                <th className="px-3 py-2 text-right">Progres</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {data.breakdown.map((b) => (
                <tr key={b.code} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-3 py-2 font-medium">{b.name}</td>
                  <td className="px-3 py-2 text-right">
                    {formatNumber(b.total_simas)}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatNumber(b.promoted)}
                  </td>
                  <td className="px-3 py-2 text-right text-[var(--text-muted)]">
                    {formatNumber(b.remaining)}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">
                    {b.pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
