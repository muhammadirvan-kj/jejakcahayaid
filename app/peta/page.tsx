import Link from "next/link";
import { MapPin, ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { query } from "@/lib/db";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PetaPage() {
  let summary = { total: 0, ok: 0, duplicate: 0, out_of_bounds: 0, missing: 0 };
  try {
    const res = await query<typeof summary>(`
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE coord_quality = 'ok')::int AS ok,
        count(*) FILTER (WHERE coord_quality = 'duplicate')::int AS duplicate,
        count(*) FILTER (WHERE coord_quality = 'out_of_bounds')::int AS out_of_bounds,
        count(*) FILTER (WHERE coord_quality = 'missing')::int AS missing
      FROM simas_masjid
    `);
    if (res.rows[0]) summary = res.rows[0];
  } catch (err) {
    console.error("Peta summary error:", err);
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
              <h2 className="text-lg font-bold">
                Kesiapan Koordinat Peta Sebaran
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">
                Marker presisi otomatis muncul setelah workflow{" "}
                <strong className="text-[var(--heading-text)]">
                  SIMAS Detail Enrichment
                </strong>{" "}
                di GitHub Actions mengisi kolom <code>lat</code> &amp;{" "}
                <code>lng</code> dari API detail SIMAS Kemenag.
              </p>
            </div>
          </div>
          <Link
            href="/direktori/mosque"
            className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
          >
            Buka Direktori Masjid
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Akurat (ok)
            </div>
            <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold text-[var(--heading-text)]">
              {formatNumber(summary.ok)}
            </div>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-amber-400">
              <Clock className="h-4 w-4" />
              Duplikat
            </div>
            <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold text-[var(--heading-text)]">
              {formatNumber(summary.duplicate)}
            </div>
          </div>
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
            <div className="text-xs font-semibold uppercase text-red-400">
              Luar Batas
            </div>
            <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold text-[var(--heading-text)]">
              {formatNumber(summary.out_of_bounds)}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
            <div className="text-xs font-semibold uppercase text-[var(--text-muted)]">
              Belum Diambil (missing)
            </div>
            <div className="mt-2 font-[family-name:var(--font-cabin)] text-2xl font-bold text-[var(--heading-text)]">
              {formatNumber(summary.missing)}
            </div>
          </div>
        </div>
      </div>

      <div className="flex h-[360px] flex-col items-center justify-center rounded-[14px] border border-dashed border-[var(--border-color)] bg-[var(--bg-card)] px-6 text-center">
        <MapPin className="h-10 w-10 text-emerald-400/60" />
        <p className="mt-3 font-[family-name:var(--font-cabin)] text-lg font-bold">
          Kanvas Peta Interaktif (Leaflet + Cluster)
        </p>
        <p className="mt-1 max-w-md text-sm text-[var(--text-muted)]">
          Siap dihubungkan ke endpoint marker setelah batch pertama koordinat
          SIMAS masuk ke database.
        </p>
      </div>
    </div>
  );
}
