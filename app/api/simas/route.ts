import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() || "";
    const provCode = sp.get("prov_code")?.trim() || "";
    const kabCode = sp.get("kab_code")?.trim() || "";
    const kecCode = sp.get("kec_code")?.trim() || "";
    const coordQuality = sp.get("coord_quality")?.trim() || "";
    const limit = Math.min(100, Math.max(10, Number(sp.get("limit") || 25)));
    const offset = Math.max(0, Number(sp.get("offset") || 0));

    const where: string[] = [];
    const params: unknown[] = [];

    if (q) {
      params.push(`%${q}%`);
      where.push(`(name ILIKE $${params.length} OR card ILIKE $${params.length})`);
    }
    if (provCode) {
      params.push(provCode);
      where.push(`prov_code = $${params.length}`);
    }
    if (kabCode) {
      params.push(kabCode);
      where.push(`kab_code = $${params.length}`);
    }
    if (kecCode) {
      params.push(kecCode);
      where.push(`kec_code = $${params.length}`);
    }
    if (coordQuality) {
      params.push(coordQuality);
      where.push(`coord_quality = $${params.length}`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    const dataParams = [...params, limit, offset];
    const [dataRes, countRes] = await Promise.all([
      query(
        `SELECT card, name, typologi, address, image_url, lat, lng, coord_quality,
                prov_code, kab_code, kec_code, desa_code,
                provinsi_raw, kabupaten_raw, kecamatan_raw,
                detail_fetched_at, promotion_status
         FROM simas_masjid
         ${whereSql}
         ORDER BY name ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        dataParams
      ),
      query<{ total: number }>(
        `SELECT count(*)::int AS total FROM simas_masjid ${whereSql}`,
        params
      ),
    ]);

    return NextResponse.json({
      data: dataRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      limit,
      offset,
    });
  } catch (err) {
    console.error("api/simas error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data masjid SIMAS." },
      { status: 500 }
    );
  }
}
