"use client";

import React, { useEffect, useState } from "react";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { formatNumber } from "@/lib/utils";

interface RegionStat {
  code: string;
  name: string;
  total_masjid: number;
  coord_ok: number;
  with_image: number;
  promoted: number;
}

export default function DeepDivePage() {
  const [provCode, setProvCode] = useState<string | null>(null);
  const [provName, setProvName] = useState<string>("");
  const [rows, setRows] = useState<RegionStat[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const url = provCode
      ? `/api/deep-dive?prov_code=${encodeURIComponent(provCode)}`
      : "/api/deep-dive";
    fetch(url)
      .then((r) => r.json())
      .then((j) => setRows(j.data ?? []))
      .finally(() => setLoading(false));
  }, [provCode]);

  const maxTotal = Math.max(1, ...rows.map((r) => r.total_masjid));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div>
          <div className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
            {provCode ? "Level Kabupaten / Kota" : "Level Provinsi"}
          </div>
          <h2 className="text-base font-bold">
            {provCode ? provName : "Seluruh Provinsi Indonesia"} ({rows.length})
          </h2>
        </div>
        {provCode && (
          <button
            type="button"
            onClick={() => {
              setProvCode(null);
              setProvName("");
            }}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--bg-hover)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Provinsi
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3">Wilayah</th>
                <th className="px-5 py-3">Total Masjid</th>
                <th className="px-5 py-3">Koordinat Akurat</th>
                <th className="px-5 py-3">Berfoto</th>
                <th className="px-5 py-3">Dipromosikan</th>
                {!provCode && <th className="px-5 py-3 text-right">Detail</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Memuat agregat wilayah...
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((r) => {
                  const pct = Math.max(2, (r.total_masjid / maxTotal) * 100);
                  return (
                    <tr
                      key={r.code}
                      onClick={() => {
                        if (!provCode) {
                          setProvCode(r.code);
                          setProvName(r.name);
                        }
                      }}
                      className={
                        !provCode
                          ? "cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                          : "hover:bg-[var(--bg-hover)]"
                      }
                    >
                      <td className="px-5 py-3">
                        <div className="font-semibold text-[var(--heading-text)]">
                          {r.name}
                        </div>
                        <div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-[var(--bg-card-subtle)]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-5 py-3 font-medium">
                        {formatNumber(r.total_masjid)}
                      </td>
                      <td className="px-5 py-3 text-emerald-400">
                        {formatNumber(r.coord_ok)}
                      </td>
                      <td className="px-5 py-3 text-[var(--text-muted)]">
                        {formatNumber(r.with_image)}
                      </td>
                      <td className="px-5 py-3 text-sky-400">
                        {formatNumber(r.promoted)}
                      </td>
                      {!provCode && (
                        <td className="px-5 py-3 text-right text-[var(--text-dim)]">
                          <ChevronRight className="ml-auto h-4 w-4" />
                        </td>
                      )}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
