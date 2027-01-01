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

    const where: string[] = [`l.type = $1`, `l.lat IS NOT NULL`, `l.lng IS NOT NULL`];
    const params: unknown[] = [type];
    if (prov) {
      params.push(`${prov}%`);
      where.push(`l.region_code LIKE $${params.length}`);
    }
    params.push(limit);

    const { rows } = await query(
      `SELECT l.id::text AS id, l.name, l.address, l.lat::float8 AS lat, l.lng::float8 AS lng,
              l.region_code,
              rp.name AS prov_name,
              rk.name AS kab_name,
              rc.name AS kec_name,
              l.status
       FROM locations l
       LEFT JOIN regions rp ON rp.code = LEFT(l.region_code, 2) AND rp.level = 1
       LEFT JOIN regions rk ON rk.code = LEFT(l.region_code, 5) AND rk.level = 2
       LEFT JOIN regions rc ON rc.code = l.region_code
       WHERE ${where.join(" AND ")}
       ORDER BY l.created_at DESC, l.id DESC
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
