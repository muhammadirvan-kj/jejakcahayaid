"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpDown,
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  Filter,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatNumber } from "@/lib/utils";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { RangeSlider } from "@/components/ui/RangeSlider";
import { useRegionScope } from "@/lib/useRegionScope";

interface RegionOpt {
  code: string;
  name: string;
}

interface AnalyticsPayload {
  scorecard: {
    total_locations: number;
    verified_count: number;
    verified_pct: number;
    coord_ok_count: number;
    coord_ok_pct: number;
    marked_ipmi_count: number;
    avg_ipmi: number | null;
    total_sdm: number;
  };
  bySegment: { type: string; total: number }[];
  levelDistribution: { level_name: string; total: number }[];
  ipmiDimensions: {
    key: string;
    label: string;
    weight: number;
    avg_score: number;
    count_filled: number;
  }[];
  gapAnalysis: {
    total_mosque: number;
    belum_marking: number;
    tanpa_koordinat: number;
    belum_sk_dkm: number;
    butuh_renovasi: number;
    belum_laporan_keuangan: number;
    belum_unit_ekonomi: number;
  };
  subRegions: {
    code: string;
    name: string;
    total: number;
    verified_count: number;
    coord_ok_count: number;
    marked_count: number;
    avg_ipmi: number | null;
  }[];
  subRegionLevel: number;
}

const SEGMENT_LABELS: Record<string, string> = {
  mosque: "Masjid",
  school: "Sekolah",
  pesantren: "Pesantren",
  university: "Kampus",
  business: "Bisnis",
  ngo: "Lembaga / NGO",
};

const SEGMENT_COLORS: Record<string, string> = {
  mosque: "#7C3AED",
  school: "#1D4ED8",
  pesantren: "#0D9488",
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

type SortKey = "total" | "verified_count" | "coord_ok_count" | "marked_count" | "avg_ipmi";

export function AnalitikDashboard({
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

  useEffect(() => {
    if (scope.loading) return;
    if (scope.isProvAdmin && scope.provCode) {
      setProv(scope.provCode);
    } else if (scope.isKabAdmin && scope.provCode && scope.kabCode) {
      setProv(scope.provCode);
      setKab(scope.kabCode);
    }
  }, [scope.loading, scope.isProvAdmin, scope.isKabAdmin, scope.provCode, scope.kabCode]);
  const [level, setLevel] = useState("");
  const [ipmiMin, setIpmiMin] = useState<number | undefined>(undefined);
  const [ipmiMax, setIpmiMax] = useState<number | undefined>(undefined);

  // Region options
  const [provOpts, setProvOpts] = useState<RegionOpt[]>([]);
  const [kabOpts, setKabOpts] = useState<RegionOpt[]>([]);
  const [kecOpts, setKecOpts] = useState<RegionOpt[]>([]);

  // Sub-region table sort
  const [sortBy, setSortBy] = useState<SortKey>("total");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  useEffect(() => {
    fetch("/api/regions?level=1")
      .then((r) => r.json())
      .then((j) => setProvOpts(j.data ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!prov) {
      setKabOpts([]);
      setKab("");
      setKecOpts([]);
      setKec("");
      return;
    }
    fetch(`/api/regions?level=2&parent=${encodeURIComponent(prov)}`)
      .then((r) => r.json())
      .then((j) => setKabOpts(j.data ?? []))
      .catch(() => {});
  }, [prov]);

  useEffect(() => {
    if (!kab) {
      setKecOpts([]);
      setKec("");
      return;
    }
    fetch(`/api/regions?level=3&parent=${encodeURIComponent(kab)}`)
      .then((r) => r.json())
      .then((j) => setKecOpts(j.data ?? []))
      .catch(() => {});
  }, [kab]);

  const buildQueryString = useCallback(() => {
    const sp = new URLSearchParams();
    if (type && type !== "all") sp.set("type", type);
    if (prov) sp.set("prov", prov);
    if (kab) sp.set("kab", kab);
    if (kec) sp.set("kec", kec);
    if (status) sp.set("status", status);
    if (q.trim()) sp.set("q", q.trim());
    if (level) sp.set("level", level);
    if (ipmiMin !== undefined) sp.set("ipmiMin", String(ipmiMin));
    if (ipmiMax !== undefined) sp.set("ipmiMax", String(ipmiMax));
    return sp.toString();
  }, [type, prov, kab, kec, status, q, level, ipmiMin, ipmiMax]);

  const hasActiveFilter = Boolean(
    type !== "all" ||
      prov ||
      kab ||
      kec ||
      status ||
      q.trim() ||
      level ||
      ipmiMin !== undefined ||
      ipmiMax !== undefined
  );

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = buildQueryString();
        const res = await fetch(`/api/analytics${qs ? `?${qs}` : ""}`);
        if (res.ok) {
          const json = (await res.json()) as AnalyticsPayload;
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
    setProv("");
    setKab("");
    setKec("");
    setLevel("");
    setIpmiMin(undefined);
    setIpmiMax(undefined);
  };

  const exportUrl = `/api/analytics/export${
    buildQueryString() ? `?${buildQueryString()}` : ""
  }`;

  const sortedSubRegions = useMemo(() => {
    const copy = [...data.subRegions];
    copy.sort((a, b) => {
      const av = a[sortBy] ?? -1;
      const bv = b[sortBy] ?? -1;
      return sortDir === "desc" ? Number(bv) - Number(av) : Number(av) - Number(bv);
    });
    return copy;
  }, [data.subRegions, sortBy, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortBy(key);
      setSortDir("desc");
    }
  };

  const handleDrillDown = (code: string) => {
    if (data.subRegionLevel === 1) {
      setProv(code);
      setKab("");
      setKec("");
    } else if (data.subRegionLevel === 2) {
      setKab(code);
      setKec("");
    } else if (data.subRegionLevel === 3) {
      setKec(code);
    }
  };

  const segmentChartData = useMemo(
    () =>
      data.bySegment.map((s) => ({
        type: s.type,
        name: SEGMENT_LABELS[s.type] ?? s.type,
        total: s.total,
        color: SEGMENT_COLORS[s.type] ?? "#3B82F6",
      })),
    [data.bySegment]
  );

  const subRegionTitle =
    data.subRegionLevel === 1
      ? "Rekap per Provinsi"
      : data.subRegionLevel === 2
        ? "Rekap per Kab/Kota"
        : "Rekap per Kecamatan";

  const { scorecard, gapAnalysis } = data;

  return (
    <div className="space-y-5">
      {/* TOOLBAR FILTER GLOBAL + EXPORT */}
      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-bold text-[var(--heading-text)]">
              Filter Analitik &amp; Export
            </h2>
            {loading && (
              <span className="text-xs text-[var(--text-muted)]">
                Memperbarui data...
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Filter
              </button>
            )}
            <a
              href={exportUrl}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)] hover:opacity-95"
            >
              <Download className="h-3.5 w-3.5" />
              Export Excel (.xlsx) ({formatNumber(scorecard.total_locations)} data)
            </a>
          </div>
        </div>

        {/* Baris 1: Pencarian, Segmen, Status, Level */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama lokasi, alamat, wilayah..."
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
              { value: "ngo", label: "Lembaga / NGO" },
            ]}
            placeholder="Pilih Segmen"
          />

          <SearchableSelect
            value={status}
            onChange={setStatus}
            options={[
              { value: "", label: "Semua Status Verifikasi" },
              { value: "verified", label: "Terverifikasi" },
              { value: "pending", label: "Pending" },
              { value: "revision", label: "Perlu Revisi" },
              { value: "rejected", label: "Ditolak" },
            ]}
            placeholder="Status Verifikasi"
          />

          <SearchableSelect
            value={level}
            onChange={setLevel}
            options={LEVEL_OPTIONS}
            placeholder="Level Masjid"
          />
        </div>

        {/* Baris 2: Region Cascade + Rentang Skor IPMI */}
        {scope.scopeBadge && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-500">
            Wilayah Terkunci: {scope.scopeBadge}
          </div>
        )}
        <div
          className={`grid gap-3 sm:grid-cols-2 ${
            scope.isKabAdmin
              ? "lg:grid-cols-2"
              : scope.isProvAdmin
                ? "lg:grid-cols-3"
                : "lg:grid-cols-4"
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

          <div className="rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-1.5">
            <div className="mb-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
              Rentang Skor IPMI
            </div>
            <RangeSlider
              minBound={0}
              maxBound={100}
              step={1}
              valueMin={ipmiMin}
              valueMax={ipmiMax}
              onChange={(lo, hi) => {
                setIpmiMin(lo);
                setIpmiMax(hi);
              }}
            />
          </div>
        </div>
      </section>

      {/* 5 SCORECARD KPI DINAMIS */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Total Lokasi</span>
            <BarChart3 className="h-4 w-4 text-violet-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-[var(--heading-text)]">
            {formatNumber(scorecard.total_locations)}
          </div>
          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
            Sesuai filter aktif
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Terverifikasi</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {scorecard.verified_pct}%
          </div>
          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
            {formatNumber(scorecard.verified_count)} lokasi verified
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Koordinat Akurat</span>
            <MapPin className="h-4 w-4 text-blue-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-blue-600 dark:text-blue-400">
            {scorecard.coord_ok_pct}%
          </div>
          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
            {formatNumber(scorecard.coord_ok_count)} titik terpetakan
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Rata-rata IPMI</span>
            <Sparkles className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-sky-600 dark:text-sky-400">
            {scorecard.avg_ipmi !== null ? `${scorecard.avg_ipmi}` : "—"}
          </div>
          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
            {formatNumber(scorecard.marked_ipmi_count)} masjid dinilai
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>SDM Wilayah</span>
            <Users className="h-4 w-4 text-teal-500" />
          </div>
          <div className="mt-1.5 text-2xl font-bold text-teal-600 dark:text-teal-400">
            {formatNumber(scorecard.total_sdm)}
          </div>
          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
            Pengurus &amp; koordinator tercatat
          </div>
        </div>
      </section>

      {/* CHART GRID: PROFIL 8 DIMENSI IPMI & DISTRIBUSI SEGMEN */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* Profil 8 Dimensi IPMI */}
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Profil Rata-rata 8 Dimensi IPMI (0–100)
              </h3>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Identifikasi dimensi terlemah sebagai prioritas pembinaan
              </p>
            </div>
          </div>
          {scorecard.marked_ipmi_count === 0 ? (
            <div className="flex h-[260px] flex-col items-center justify-center gap-2 text-center text-xs text-[var(--text-muted)]">
              <p>Belum ada masjid yang dinilai IPMI pada filter ini.</p>
              <Link
                href="/tugas/marking"
                className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Mulai penilaian IPMI di Tugas &amp; Marking →
              </Link>
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.ipmiDimensions}
                  layout="vertical"
                  margin={{ left: 10, right: 20, top: 5, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={115}
                    tick={{ fontSize: 11 }}
                  />
                  <Tooltip
                    formatter={(v) => [`${v} / 100`, "Rata-rata Skor"]}
                  />
                  <Bar dataKey="avg_score" fill="#7C3AED" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Distribusi Lintas 6 Segmen */}
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Distribusi Lintas 6 Segmen Entitas
            </h3>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              Komposisi data lokasi pada wilayah &amp; filter terpilih
            </p>
          </div>
          {segmentChartData.length === 0 ? (
            <div className="flex h-[260px] items-center justify-center text-xs text-[var(--text-muted)]">
              Tidak ada data lokasi pada filter ini.
            </div>
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={segmentChartData}
                  margin={{ left: 0, right: 15, top: 5, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(v) => [formatNumber(Number(v)), "Total Lokasi"]}
                  />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]}>
                    {segmentChartData.map((entry) => (
                      <Cell key={entry.type} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* DISTRIBUSI LEVEL MASJID & PRIORITAS INTERVENSI (GAP ANALYSIS) */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Distribusi Levelisasi Masjid (0–5)
          </h3>
          {data.levelDistribution.length === 0 ? (
            <div className="flex h-[240px] items-center justify-center text-xs text-[var(--text-muted)]">
              Tidak ada data pada filter ini.
            </div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.levelDistribution}
                  margin={{ left: 0, right: 15, top: 5, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="level_name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(v) => [formatNumber(Number(v)), "Jumlah"]}
                  />
                  <Bar dataKey="total" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Prioritas Intervensi / Gap Analysis */}
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Prioritas Intervensi &amp; Gap Data
              </h3>
            </div>
            <Link
              href="/tugas/marking"
              className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Tindaklanjuti →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              {
                label: "Belum Di-marking",
                val: gapAnalysis.belum_marking,
                tone: "text-rose-600 dark:text-rose-400",
              },
              {
                label: "Tanpa Koordinat",
                val: gapAnalysis.tanpa_koordinat,
                tone: "text-amber-600 dark:text-amber-400",
              },
              {
                label: "Butuh Renovasi",
                val: gapAnalysis.butuh_renovasi,
                tone: "text-red-600 dark:text-red-400",
              },
              {
                label: "Belum SK DKM",
                val: gapAnalysis.belum_sk_dkm,
                tone: "text-slate-700 dark:text-slate-300",
              },
              {
                label: "Belum Lap. Keuangan",
                val: gapAnalysis.belum_laporan_keuangan,
                tone: "text-slate-700 dark:text-slate-300",
              },
              {
                label: "Belum Unit Ekonomi",
                val: gapAnalysis.belum_unit_ekonomi,
                tone: "text-slate-700 dark:text-slate-300",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-3"
              >
                <div className="text-[11px] font-medium text-[var(--text-muted)]">
                  {item.label}
                </div>
                <div className={`mt-1 text-xl font-bold ${item.tone}`}>
                  {formatNumber(item.val)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TABEL REKAP SUB-WILAYAH (SORTABLE + DRILL-DOWN) */}
      <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--heading-text)]">
              {subRegionTitle}
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Klik nama wilayah untuk drill-down lebih dalam, atau klik header kolom untuk mengurutkan.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("total")}
                    className="inline-flex items-center gap-1 hover:text-[var(--heading-text)]"
                  >
                    Total <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("verified_count")}
                    className="inline-flex items-center gap-1 hover:text-[var(--heading-text)]"
                  >
                    Verified <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("coord_ok_count")}
                    className="inline-flex items-center gap-1 hover:text-[var(--heading-text)]"
                  >
                    Koordinat OK <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("marked_count")}
                    className="inline-flex items-center gap-1 hover:text-[var(--heading-text)]"
                  >
                    Di-marking <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort("avg_ipmi")}
                    className="inline-flex items-center gap-1 hover:text-[var(--heading-text)]"
                  >
                    Rata-rata IPMI <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">Direktori</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {sortedSubRegions.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-xs text-[var(--text-muted)]"
                  >
                    Tidak ada data wilayah yang cocok dengan filter saat ini.
                  </td>
                </tr>
              )}
              {sortedSubRegions.map((row) => {
                const verPct =
                  row.total > 0
                    ? Math.round((row.verified_count / row.total) * 100)
                    : 0;
                const coordPct =
                  row.total > 0
                    ? Math.round((row.coord_ok_count / row.total) * 100)
                    : 0;
                const dirType = type === "all" ? "mosque" : type;

                return (
                  <tr key={row.code} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-4 py-3 font-semibold text-[var(--heading-text)]">
                      {data.subRegionLevel < 3 ? (
                        <button
                          type="button"
                          onClick={() => handleDrillDown(row.code)}
                          className="text-left text-emerald-600 hover:underline dark:text-emerald-400"
                        >
                          {row.name}
                        </button>
                      ) : (
                        <span>{row.name}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatNumber(row.total)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {formatNumber(row.verified_count)}{" "}
                      <span className="text-[var(--text-muted)]">({verPct}%)</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {formatNumber(row.coord_ok_count)}{" "}
                      <span className="text-[var(--text-muted)]">({coordPct}%)</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {formatNumber(row.marked_count)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-sky-600 dark:text-sky-400">
                      {row.avg_ipmi !== null ? row.avg_ipmi : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/direktori/${dirType}?region=${encodeURIComponent(row.code)}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                      >
                        Buka <ExternalLink className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
