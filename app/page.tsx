import Link from "next/link";
import {
  Building2,
  MapPin,
  SlidersHorizontal,
  Target,
  Users,
  ImageIcon,
  ArrowRight,
  Globe2,
} from "lucide-react";
import { query } from "@/lib/db";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  let stats = {
    regions: 0,
    users: 0,
    simas_total: 0,
    simas_enriched: 0,
    simas_ok_coords: 0,
    simas_with_image: 0,
    locations_total: 0,
    field_definitions: 0,
    okr_objectives: 0,
  };
  let topProvinces: {
    prov_code: string;
    provinsi_raw: string;
    total: number;
    enriched: number;
  }[] = [];

  try {
    const [countsRes, provRes] = await Promise.all([
      query<typeof stats>(`
        SELECT
          (SELECT count(*)::int FROM regions) AS regions,
          (SELECT count(*)::int FROM users WHERE is_active = true) AS users,
          (SELECT count(*)::int FROM simas_masjid) AS simas_total,
          (SELECT count(*)::int FROM simas_masjid WHERE detail_fetched_at IS NOT NULL) AS simas_enriched,
          (SELECT count(*)::int FROM simas_masjid WHERE coord_quality = 'ok') AS simas_ok_coords,
          (SELECT count(*)::int FROM simas_masjid WHERE image_url IS NOT NULL) AS simas_with_image,
          (SELECT count(*)::int FROM locations) AS locations_total,
          (SELECT count(*)::int FROM field_definitions WHERE is_active = true) AS field_definitions,
          (SELECT count(*)::int FROM okr_objectives) AS okr_objectives
      `),
      query<{
        prov_code: string;
        provinsi_raw: string;
        total: number;
        enriched: number;
      }>(`
        SELECT
          prov_code,
          MAX(provinsi_raw) AS provinsi_raw,
          count(*)::int AS total,
          count(*) FILTER (WHERE detail_fetched_at IS NOT NULL)::int AS enriched
        FROM simas_masjid
        GROUP BY prov_code
        ORDER BY total DESC
        LIMIT 10
      `),
    ]);
    if (countsRes.rows[0]) stats = countsRes.rows[0];
    topProvinces = provRes.rows;
  } catch (err) {
    console.error("Dashboard DB query error:", err);
  }

  const maxProv = Math.max(1, ...topProvinces.map((p) => p.total));
  const enrichPct =
    stats.simas_total > 0
      ? ((stats.simas_enriched / stats.simas_total) * 100).toFixed(1)
      : "0.0";

  const cards = [
    {
      label: "Masjid SIMAS (Staging)",
      value: formatNumber(stats.simas_total),
      sub: `${formatNumber(stats.simas_with_image)} memiliki foto`,
      icon: Building2,
      color: "text-emerald-400 bg-emerald-500/15",
      href: "/direktori/mosque",
    },
    {
      label: "Koordinat Terisi",
      value: formatNumber(stats.simas_enriched),
      sub: `${enrichPct}% (${formatNumber(stats.simas_ok_coords)} akurat)`,
      icon: MapPin,
      color: "text-sky-400 bg-sky-500/15",
      href: "/peta",
    },
    {
      label: "Wilayah Kemendagri",
      value: formatNumber(stats.regions),
      sub: "38 prov · 514 kab/kota · 7.285 kec",
      icon: Globe2,
      color: "text-indigo-400 bg-indigo-500/15",
      href: "/direktori/mosque",
    },
    {
      label: "Akun Workspace",
      value: formatNumber(stats.users),
      sub: "Admin prov, kab/kota & superadmin",
      icon: Users,
      color: "text-amber-400 bg-amber-500/15",
      href: "/pengguna",
    },
    {
      label: "Field Dinamis Aktif",
      value: formatNumber(stats.field_definitions),
      sub: "SIMAS, Levelisasi 5 Level & IPMI",
      icon: SlidersHorizontal,
      color: "text-purple-400 bg-purple-500/15",
      href: "/pengaturan/field-dinamis",
    },
    {
      label: "Objective OKR 2027",
      value: formatNumber(stats.okr_objectives),
      sub: "Target aktif Q1 2027",
      icon: Target,
      color: "text-emerald-400 bg-emerald-500/15",
      href: "/okr",
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link
              key={c.label}
              href={c.href}
              className="group flex flex-col justify-between rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 transition-colors hover:border-emerald-500/50 hover:bg-[var(--bg-card-subtle)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-[var(--text-muted)]">
                    {c.label}
                  </p>
                  <p className="mt-2 font-[family-name:var(--font-cabin)] text-3xl font-bold text-[var(--heading-text)]">
                    {c.value}
                  </p>
                </div>
                <div className={`rounded-xl p-2.5 ${c.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>{c.sub}</span>
                <ArrowRight className="h-3.5 w-3.5 text-emerald-400 opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
            </Link>
          );
        })}
      </section>

      {/* Top 10 Provinces Breakdown */}
      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">
              10 Provinsi dengan Masjid SIMAS Terbanyak
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Jumlah total data staging dan progres pengayaan koordinat
            </p>
          </div>
          <Link
            href="/direktori/mosque"
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
          >
            Lihat Direktori
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="space-y-3">
          {topProvinces.map((p) => {
            const widthPct = Math.max(2, (p.total / maxProv) * 100);
            const enrPct = p.total > 0 ? Math.round((p.enriched / p.total) * 100) : 0;
            return (
              <div key={p.prov_code} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[var(--text-main)]">
                    {p.provinsi_raw}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">
                    <strong className="text-[var(--heading-text)]">
                      {formatNumber(p.total)}
                    </strong>{" "}
                    masjid · {enrPct}% koordinat
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-card-subtle)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399]"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              </div>
            );
          })}
          {topProvinces.length === 0 && (
            <div className="flex items-center gap-2 py-8 text-sm text-[var(--text-muted)]">
              <ImageIcon className="h-4 w-4" />
              Data belum tersedia atau DATABASE_URL belum dikonfigurasi di environment lokal.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
