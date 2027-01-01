import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const type = sp.get("type")?.trim() || "mosque";
    const prov = sp.get("prov")?.trim() || "";
    const limit = Math.min(2000, Math.max(50, Number(sp.get("limit") || 1000)));

    if (type === "mosque") {
      const where: string[] = [
        `s.coord_quality = 'ok'`,
        `s.lat IS NOT NULL`,
        `s.lng IS NOT NULL`,
      ];
      const params: unknown[] = [];
      if (prov) {
        params.push(prov);
        where.push(`s.prov_code = $${params.length}`);
      }
      params.push(limit);

      const { rows } = await query(
        `SELECT s.card AS id, s.name, s.address, s.lat::float8 AS lat, s.lng::float8 AS lng,
                s.prov_code, s.kab_code, s.kec_code,
                rp.name AS prov_name, rk.name AS kab_name, rc.name AS kec_name,
                s.typologi, s.image_url, s.promotion_status
         FROM simas_masjid s
         LEFT JOIN regions rp ON rp.code = s.prov_code
         LEFT JOIN regions rk ON rk.code = s.kab_code
         LEFT JOIN regions rc ON rc.code = s.kec_code
         WHERE ${where.join(" AND ")}
         ORDER BY s.detail_fetched_at DESC
         LIMIT $${params.length}`,
        params
      );

      return NextResponse.json({ data: rows, count: rows.length, type });
    }

    const where: string[] = [`l.type = $1`, `l.lat IS NOT NULL`, `l.lng IS NOT NULL`];
    const params: unknown[] = [type];
    if (prov) {
      params.push(`${prov}%`);
      where.push(`l.region_code LIKE $${params.length}`);
    }
    params.push(limit);

    const { rows } = await query(
      `SELECT l.id::text AS id, l.name, l.address, l.lat::float8 AS lat, l.lng::float8 AS lng,
              r.name AS kab_name, l.status
       FROM locations l
       LEFT JOIN regions r ON r.code = l.region_code
       WHERE ${where.join(" AND ")}
       ORDER BY l.created_at DESC
       LIMIT $${params.length}`,
      params
    );

    return NextResponse.json({ data: rows, count: rows.length, type });
  } catch (err) {
    console.error("api/map/points GET error:", err);
    return NextResponse.json(
      { error: "Gagal memuat titik peta." },
      { status: 500 }
    );
  }
}
