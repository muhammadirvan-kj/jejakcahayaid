import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getCurrentUser();
    const [counts, topProvinces] = await Promise.all([
      query<{
        regions: number;
        users: number;
        simas_total: number;
        simas_enriched: number;
        simas_ok_coords: number;
        simas_with_image: number;
        locations_total: number;
        field_definitions: number;
        okr_objectives: number;
      }>(`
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

    return NextResponse.json({
      stats: counts.rows[0],
      topProvinces: topProvinces.rows,
    });
  } catch (err) {
    console.error("stats/overview error:", err);
    return NextResponse.json(
      { error: "Gagal memuat ringkasan statistik." },
      { status: 500 }
    );
  }
}
