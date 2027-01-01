"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";
import {
  Building2,
  CheckCircle2,
  Download,
  Filter,
  Globe2,
  MapPin,
  PlusCircle,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  UsersRound,
} from "lucide-react";
import type { getAnalyticsData } from "@/db/queries/analytics";

type AnalyticsPayload = Awaited<ReturnType<typeof getAnalyticsData>>;
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { useRegionScope } from "@/lib/useRegionScope";
import { formatNumber } from "@/lib/utils";
import { SimasMigrationProgressCard } from "@/components/simas/SimasMigrationProgressCard";

interface RegionOpt {
  code: string;
  name: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  mosque: "Masjid",
  school: "Sekolah",
  pesantren: "Pesantren",
  university: "Kampus",
  business: "Bisnis",
  ngo: "NGO",
};

const SEGMENT_COLORS: Record<string, string> = {
  mosque: "#7C3AED",
  school: "#1D4ED8",
  pesantren: "#0F766E",
  university: "#DC2626",
  business: "#111827",
  ngo: "#475569",
};

const LEVEL_OPTIONS = [
  { value: "", label: "Semua Level" },
  { value: "unmarked", label: "Belum Di-marking" },
  { value: "Level 0", label: "Level 0" },
  { value: "Level 1", label: "Level 1" },
  { value: "Level 2", label: "Level 2" },
  { value: "Level 3", label: "Level 3" },
  { value: "Level 4", label: "Level 4" },
  { value: "Level 5", label: "Level 5" },
];

export default function DashboardClient({
  initialData,
}: {
  initialData: AnalyticsPayload;
}) {
  const scope = useRegionScope();
  const [data, setData] = useState<AnalyticsPayload>(initialData);
  const [loading, setLoading] = useState(false);

  // Filters
  const [q, setQ] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("");
  const [prov, setProv] = useState("");
  const [kab, setKab] = useState("");
  const [kec, setKec] = useState("");
  const [level, setLevel] = useState("");

  // Region options
  const [provOpts, setProvOpts] = useState<RegionOpt[]>([]);
  const [kabOpts, setKabOpts] = useState<RegionOpt[]>([]);
  const [kecOpts, setKecOpts] = useState<RegionOpt[]>([]);

  useEffect(() => {
    if (scope.loading) return;
    if (scope.isProvAdmin && scope.provCode) {
      setProv(scope.provCode);
    } else if (scope.isKabAdmin && scope.provCode && scope.kabCode) {
      setProv(scope.provCode);
      setKab(scope.kabCode);
    }
  }, [scope.loading, scope.isProvAdmin, scope.isKabAdmin, scope.provCode, scope.kabCode]);

  useEffect(() => {
    fetch("/api/regions?level=1")
      .then((r) => r.json())
      .then((j) => setProvOpts(j.data ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!prov) {
      setKabOpts([]);
      return;
    }
    fetch(`/api/regions?parent=${encodeURIComponent(prov)}`)
      .then((r) => r.json())
      .then((j) => setKabOpts(j.data ?? []))
      .catch(() => {});
  }, [prov]);

  useEffect(() => {
    if (!kab) {
      setKecOpts([]);
      return;
    }
    fetch(`/api/regions?parent=${encodeURIComponent(kab)}`)
      .then((r) => r.json())
      .then((j) => setKecOpts(j.data ?? []))
      .catch(() => {});
  }, [kab]);

  const buildQueryString = useCallback(() => {
    const sp = new URLSearchParams();
    if (type && type !== "all") sp.set("type", type);
    if (q.trim()) sp.set("q", q.trim());
    if (status) sp.set("status", status);
    if (prov) sp.set("prov", prov);
    if (kab) sp.set("kab", kab);
    if (kec) sp.set("kec", kec);
    if (level) sp.set("level", level);
    return sp.toString();
  }, [type, q, status, prov, kab, kec, level]);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = buildQueryString();
        const res = await fetch(`/api/analytics${qs ? `?${qs}` : ""}`);
        if (res.ok) {
          const json = await res.json();
          setData(json);
        }
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [buildQueryString]);

  const resetAll = () => {
    setQ("");
    setType("all");
    setStatus("");
    setProv(scope.isProvAdmin || scope.isKabAdmin ? scope.provCode : "");
    setKab(scope.isKabAdmin ? scope.kabCode : "");
    setKec("");
    setLevel("");
  };

  const exportUrl = `/api/analytics/export${
    buildQueryString() ? `?${buildQueryString()}` : ""
  }`;

  const { scorecard } = data;
  const verifiedPct =
    scorecard.total_locations > 0
      ? ((scorecard.verified_count / scorecard.total_locations) * 100).toFixed(1)
      : "0.0";
  const coordPct =
    scorecard.total_locations > 0
      ? ((scorecard.coord_ok_count / scorecard.total_locations) * 100).toFixed(1)
      : "0.0";
  const markedPct =
    scorecard.total_locations > 0
      ? ((scorecard.marked_ipmi_count / scorecard.total_locations) * 100).toFixed(1)
      : "0.0";

  const segmentChartData = useMemo(
    () =>
      data.bySegment.map((s) => ({
        name: SEGMENT_LABELS[s.type] ?? s.type,
        total: s.total,
        color: SEGMENT_COLORS[s.type] ?? "#3B82F6",
      })),
    [data.bySegment]
  );

  const topSubRegions = useMemo(
    () =>
      [...data.subRegions]
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
    [data.subRegions]
  );

  const subRegionLabel =
    data.subRegionLevel === 1
      ? "Top 10 Provinsi"
      : data.subRegionLevel === 2
        ? "Top 10 Kabupaten/Kota"
        : "Top 10 Kecamatan";

  const scopeTitle = scope.isProvAdmin
    ? `Dashboard Provinsi · ${scope.regionName ?? scope.regionCode}`
    : scope.isKabAdmin
      ? `Dashboard Kab/Kota · ${scope.regionName ?? scope.regionCode}`
      : "Dashboard Nasional · Semua Wilayah";

  return (
    <div className="space-y-5">
      {/* Banner Identitas & Quick Actions */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-0.5 text-[11px] font-semibold text-emerald-500">
            <Globe2 className="h-3.5 w-3.5" />
            {scopeTitle}
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Statistik scorecard dan grafik otomatis menyesuaikan filter serta cakupan wilayah akun Anda.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/peta/mosque"
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] px-3 text-xs font-semibold hover:bg-[var(--bg-hover)]"
          >
            <MapPin className="h-3.5 w-3.5 text-purple-500" />
            Peta Spasial
          </Link>
          <Link
            href="/kontribusi/tambah"
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] px-3 text-xs font-semibold hover:bg-[var(--bg-hover)]"
          >
            <PlusCircle className="h-3.5 w-3.5 text-emerald-500" />
            Tambah Lokasi
          </Link>
          <a
            href={exportUrl}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-3.5 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel (.xlsx)
          </a>
        </div>
      </section>

      {/* Filter Bar Interaktif */}
      <section className="space-y-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--heading-text)]">
            <Filter className="h-3.5 w-3.5 text-emerald-500" />
            Filter Dashboard Interaktif
            {loading && (
              <span className="font-normal normal-case text-[var(--text-muted)]">
                (Memperbarui...)
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-color)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama lokasi, alamat..."
              className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] pl-9 pr-3 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <SearchableSelect
            value={type}
            onChange={setType}
            options={[
              { value: "all", label: "Semua Segmen (6 Entitas)" },
              { value: "mosque", label: "Masjid" },
              { value: "school", label: "Sekolah" },
              { value: "pesantren", label: "Pesantren" },
              { value: "university", label: "Kampus" },
              { value: "business", label: "Bisnis" },
              { value: "ngo", label: "NGO" },
            ]}
            placeholder="Pilih Segmen"
          />
          <SearchableSelect
            value={status}
            onChange={setStatus}
            options={[
              { value: "", label: "Semua Status" },
              { value: "verified", label: "Terverifikasi" },
              { value: "pending", label: "Menunggu Verifikasi" },
              { value: "revision", label: "Perlu Revisi" },
            ]}
            placeholder="Semua Status"
          />
          <SearchableSelect
            value={level}
            onChange={setLevel}
            options={LEVEL_OPTIONS}
            placeholder="Level Masjid"
          />
        </div>

        {/* Region Cascade Konsisten */}
        <div
          className={`grid gap-2.5 sm:grid-cols-2 ${
            scope.isKabAdmin
              ? "lg:grid-cols-1"
              : scope.isProvAdmin
                ? "lg:grid-cols-2"
                : "lg:grid-cols-3"
          }`}
        >
          {!scope.isProvAdmin && !scope.isKabAdmin && (
            <SearchableSelect
              value={prov}
              onChange={(v) => {
                setProv(v);
                setKab("");
                setKec("");
              }}
              options={[
                { value: "", label: "Semua Provinsi (Nasional)" },
                ...provOpts.map((p) => ({ value: p.code, label: p.name })),
              ]}
              placeholder="Pilih Provinsi"
            />
          )}
          {!scope.isKabAdmin && (
            <SearchableSelect
              value={kab}
              onChange={(v) => {
                setKab(v);
                setKec("");
              }}
              disabled={!prov}
              options={[
                { value: "", label: prov ? "Semua Kab/Kota" : "Pilih Provinsi dulu" },
                ...kabOpts.map((k) => ({ value: k.code, label: k.name })),
              ]}
              placeholder="Pilih Kab/Kota"
            />
          )}
          <SearchableSelect
            value={kec}
            onChange={setKec}
            disabled={!kab}
            options={[
              { value: "", label: kab ? "Semua Kecamatan" : "Pilih Kab/Kota dulu" },
              ...kecOpts.map((k) => ({ value: k.code, label: k.name })),
            ]}
            placeholder="Pilih Kecamatan"
          />
        </div>
      </section>

      {/* Monitoring Progress Migrasi SIMAS -> Locations */}
      <SimasMigrationProgressCard region={kec || kab || prov || undefined} compact />

      {/* 6 KPI Scorecards Interaktif */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Total Lokasi</span>
            <Building2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {formatNumber(scorecard.total_locations)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Data sesuai filter aktif
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Terverifikasi</span>
            <CheckCircle2 className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {formatNumber(scorecard.verified_count)}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-500">
            {verifiedPct}% dari total
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Koordinat Akurat</span>
            <MapPin className="h-4 w-4 text-purple-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {formatNumber(scorecard.coord_ok_count)}
          </div>
          <div className="mt-0.5 text-[11px] text-purple-400">
            {coordPct}% siap peta
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Sudah Di-marking</span>
            <Target className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {formatNumber(scorecard.marked_ipmi_count)}
          </div>
          <div className="mt-0.5 text-[11px] text-amber-500">
            {markedPct}% terlevelisasi
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Rata-rata IPMI</span>
            <Sparkles className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {scorecard.avg_ipmi !== null ? scorecard.avg_ipmi.toFixed(1) : "—"}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Skala indeks 0–100
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Sub-Wilayah Aktif</span>
            <UsersRound className="h-4 w-4 text-teal-500" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {formatNumber(data.subRegions.length)}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Wilayah terdata
          </div>
        </div>
      </section>

      {/* Grid 4 Chart Statistik Interaktif */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* Chart 1: Bar Horizontal Sub-Wilayah */}
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--heading-text)]">
              {subRegionLabel}
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              Total lokasi per wilayah
            </span>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topSubRegions}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={120}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Bar
                  dataKey="total"
                  name="Total Lokasi"
                  fill="#10B981"
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Donut 6 Segmen */}
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--heading-text)]">
              Distribusi 6 Segmen Ekosistem
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              Proporsi entitas terdata
            </span>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={segmentChartData}
                  dataKey="total"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={2}
                >
                  {segmentChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 3: Bar Vertikal Levelisasi Masjid */}
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--heading-text)]">
              Distribusi Levelisasi Masjid
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              Level 0 s.d. Level 5
            </span>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.levelDistribution}
                margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="level" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar
                  dataKey="total"
                  name="Jumlah Masjid"
                  fill="#6366F1"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 4: Radar 8 Dimensi IPMI */}
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--heading-text)]">
              Profil 8 Dimensi IPMI (Rata-rata)
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              Skor 0–100 per dimensi
            </span>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={data.ipmiDimensions}>
                <PolarGrid stroke="rgba(148,163,184,0.3)" />
                <PolarAngleAxis dataKey="label" tick={{ fontSize: 10 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Radar
                  name="Rata-rata IPMI"
                  dataKey="avg_score"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.35}
                />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
