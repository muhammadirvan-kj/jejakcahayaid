"use client";

import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { Download } from "lucide-react";
import * as XLSX from "xlsx";

const COLORS = [
  "#10B981",
  "#3B82F6",
  "#8B5CF6",
  "#F59E0B",
  "#EC4899",
  "#06B6D4",
  "#64748B",
];

export interface AnalitikChartProps {
  topProvinces: { name: string; total: number; coord_ok: number }[];
  typologi: { name: string; total: number }[];
  coords: { name: string; value: number }[];
  levels: { name: string; total: number }[];
}

export default function AnalitikCharts({
  topProvinces,
  typologi,
  coords,
  levels,
}: AnalitikChartProps) {
  const handleExportXlsx = () => {
    const rows = [
      ["Provinsi", "Total Masjid", "Koordinat Akurat"],
      ...topProvinces.map((p) => [p.name, p.total, p.coord_ok]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap Provinsi");
    XLSX.writeFile(wb, "analitik-jejakcahaya-provinsi.xlsx");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div>
          <h2 className="text-base font-bold">Analitik Statistik &amp; Visualisasi Data</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Grafik interaktif sebaran masjid per provinsi, tipologi SIMAS, kualitas koordinat, dan levelisasi.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportXlsx}
          className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <Download className="h-4 w-4" />
          Export Excel (.xlsx) Provinsi
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Chart 1: Top 10 Provinsi */}
        <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[var(--heading-text)]">
            Top 10 Provinsi (Total Masjid)
          </h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topProvinces}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={110}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Bar dataKey="total" name="Total Masjid" fill="#10B981" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 2: Donut Kualitas Koordinat */}
        <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[var(--heading-text)]">
            Proporsi Kualitas Koordinat SIMAS
          </h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={coords}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={105}
                  paddingAngle={3}
                >
                  {coords.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 3: Distribusi Tipologi Masjid */}
        <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[var(--heading-text)]">
            Distribusi Tipologi Masjid
          </h3>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={typologi} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10 }}
                  angle={-18}
                  textAnchor="end"
                  interval={0}
                />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="total" name="Jumlah" fill="#3B82F6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Chart 4: Distribusi Levelisasi Masjid */}
        <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-[var(--heading-text)]">
            Progres Levelisasi Masjid (Hasil Marking)
          </h3>
          <div className="h-[300px] w-full">
            {levels.length === 0 ? (
              <div className="flex h-full items-center justify-center text-center text-xs text-[var(--text-muted)]">
                Belum ada masjid yang di-marking levelnya. Mulai tandai di menu{" "}
                <strong className="ml-1">Tugas &amp; Marking</strong>.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={levels} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="total" name="Masjid" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
