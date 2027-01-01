import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const provCode = req.nextUrl.searchParams.get("prov_code")?.trim() || null;

    if (!provCode) {
      const { rows } = await query(
        `SELECT prov_code AS code,
                MAX(provinsi_raw) AS name,
                count(*)::int AS total_masjid,
                count(*) FILTER (WHERE coord_quality = 'ok')::int AS coord_ok,
                count(*) FILTER (WHERE image_url IS NOT NULL)::int AS with_image,
                count(*) FILTER (WHERE promotion_status = 'promoted')::int AS promoted
         FROM simas_masjid
         GROUP BY prov_code
         ORDER BY total_masjid DESC`
      );
      return NextResponse.json({ level: "provinsi", data: rows });
    }

    const { rows } = await query(
      `SELECT kab_code AS code,
              MAX(kabupaten_raw) AS name,
              count(*)::int AS total_masjid,
              count(*) FILTER (WHERE coord_quality = 'ok')::int AS coord_ok,
              count(*) FILTER (WHERE image_url IS NOT NULL)::int AS with_image,
              count(*) FILTER (WHERE promotion_status = 'promoted')::int AS promoted
       FROM simas_masjid
       WHERE prov_code = $1
       GROUP BY kab_code
       ORDER BY total_masjid DESC`,
      [provCode]
    );
    return NextResponse.json({ level: "kabkota", prov_code: provCode, data: rows });
  } catch (err) {
    console.error("api/deep-dive error:", err);
    return NextResponse.json({ error: "Gagal memuat deep-dive wilayah." }, { status: 500 });
  }
}
