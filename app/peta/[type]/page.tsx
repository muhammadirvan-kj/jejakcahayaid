import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { query } from "@/lib/db";
import { ENTITY_CONFIG, type LocationType } from "@/lib/constants";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PetaTypePage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  const meta = ENTITY_CONFIG[type as LocationType];
  if (!meta) notFound();

  let summary = { total: 0, exact: 0, kecamatan: 0, unknown: 0 };
  try {
    if (type === "mosque") {
      const res = await query<{
        total: number;
        ok: number;
        duplicate: number;
        missing: number;
      }>(`
        SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE coord_quality = 'ok')::int AS ok,
          count(*) FILTER (WHERE coord_quality = 'duplicate')::int AS duplicate,
          count(*) FILTER (WHERE coord_quality = 'missing')::int AS missing
        FROM simas_masjid
      `);
      if (res.rows[0]) {
        summary = {
          total: res.rows[0].total,
          exact: res.rows[0].ok,
          kecamatan: res.rows[0].duplicate,
          unknown: res.rows[0].missing,
        };
      }
    } else {
      const res = await query<typeof summary>(
        `SELECT
           count(*)::int AS total,
           count(*) FILTER (WHERE geo_precision = 'exact')::int AS exact,
           count(*) FILTER (WHERE geo_precision = 'kecamatan')::int AS kecamatan,
           count(*) FILTER (WHERE geo_precision = 'unknown')::int AS unknown
         FROM locations
         WHERE type = $1`,
        [type]
      );
      if (res.rows[0]) summary = res.rows[0];
    }
  } catch (err) {
    console.error("Peta type error:", err);
  }

  return (
    <div className="space-y-6">
      <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-500/15 p-3 text-emerald-400">
              <MapPin className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Peta Sebaran {meta.plural}</h2>
              <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">
                {meta.shortDesc}
              </p>
            </div>
          </div>
          <Link
            href={`/direktori/${type}`}
            className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
          >
            Buka Direktori {meta.label}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
            <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">
              Total Data
            </div>
            <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold">
              {formatNumber(summary.total)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Koordinat Akurat
            </div>
            <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold">
              {formatNumber(summary.exact)}
            </div>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-amber-400">
              <Clock className="h-3.5 w-3.5" />
              Perkiraan Kec.
            </div>
            <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold">
              {formatNumber(summary.kecamatan)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
            <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">
              Belum Ada Koordinat
            </div>
            <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold">
              {formatNumber(summary.unknown)}
            </div>
          </div>
        </div>
      </div>

      <div className="flex h-[360px] flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] px-6 text-center">
        <MapPin className="h-10 w-10 text-emerald-400/60" />
        <p className="mt-3 font-[family-name:var(--font-cabin)] text-lg font-bold">
          Kanvas Peta Interaktif {meta.plural}
        </p>
        <p className="mt-1 max-w-md text-sm text-[var(--text-muted)]">
          Siap dihubungkan ke marker cluster Leaflet setelah koordinat terisi atau lokasi baru ditambahkan lewat menu Kontribusi.
        </p>
      </div>
    </div>
  );
}
