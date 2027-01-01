import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() || "";
    const prov = sp.get("prov")?.trim() || "";
    const markingStatus = sp.get("marking")?.trim() || ""; // "marked" | "unmarked" | ""
    const levelFilter = sp.get("level")?.trim() || "";
    const limit = Math.min(500, Math.max(10, Number(sp.get("limit") || 10)));
    const offset = Math.max(0, Number(sp.get("offset") || 0));

    const where: string[] = [`l.type = 'mosque'`];
    const params: unknown[] = [];

    if (q) {
      params.push(`%${q}%`);
      where.push(`(l.name ILIKE $${params.length} OR l.address ILIKE $${params.length} OR r.name ILIKE $${params.length})`);
    }
    if (prov) {
      params.push(`${prov}%`);
      where.push(`l.region_code LIKE $${params.length}`);
    }
    if (markingStatus === "marked") {
      where.push(`(lvl.value_text IS NOT NULL OR ipmi.value_number IS NOT NULL)`);
    } else if (markingStatus === "unmarked") {
      where.push(`(lvl.value_text IS NULL AND ipmi.value_number IS NULL)`);
    }
    if (levelFilter) {
      params.push(levelFilter);
      where.push(`lvl.value_text = $${params.length}`);
    }

    const whereSql = `WHERE ${where.join(" AND ")}`;

    const baseJoin = `
      FROM locations l
      LEFT JOIN regions r ON r.code = l.region_code
      LEFT JOIN regions prov_r ON prov_r.code = LEFT(l.region_code, 2) AND prov_r.level = 1
      LEFT JOIN field_definitions fd_lvl ON fd_lvl.key = 'level_masjid'
      LEFT JOIN location_field_values lvl ON lvl.location_id = l.id AND lvl.field_id = fd_lvl.id
      LEFT JOIN field_definitions fd_ipmi ON fd_ipmi.key = 'skor_ipmi_total'
      LEFT JOIN location_field_values ipmi ON ipmi.location_id = l.id AND ipmi.field_id = fd_ipmi.id
    `;

    const [rowsRes, countRes, summaryRes, leaderboardRes] = await Promise.all([
      query(
        `SELECT l.id, l.name, l.address, l.region_code,
                r.name AS region_name, prov_r.name AS prov_name,
                l.lat::float8 AS lat, l.lng::float8 AS lng,
                l.status, lvl.value_text AS level_masjid,
                ipmi.value_number::float8 AS skor_ipmi_total
         ${baseJoin}
         ${whereSql}
         ORDER BY (lvl.value_text IS NULL) DESC, l.id ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      query<{ total: number }>(
        `SELECT count(*)::int AS total ${baseJoin} ${whereSql}`,
        params
      ),
      query<{
        total_locations: number;
        marked_level: number;
        level_1_plus: number;
        marked_ipmi: number;
      }>(
        `SELECT
           count(*)::int AS total_locations,
           count(*) FILTER (WHERE lvl.value_text IS NOT NULL)::int AS marked_level,
           count(*) FILTER (WHERE lvl.value_text IS NOT NULL AND lvl.value_text <> 'Level 0')::int AS level_1_plus,
           count(*) FILTER (WHERE ipmi.value_number IS NOT NULL)::int AS marked_ipmi
         ${baseJoin}
         WHERE l.type = 'mosque'`
      ),
      query<{
        prov_code: string;
        prov_name: string;
        total_masjid: number;
        marked_count: number;
        level_1_plus: number;
        avg_ipmi: number | null;
      }>(
        `SELECT
           LEFT(l.region_code, 2) AS prov_code,
           COALESCE(prov_r.name, LEFT(l.region_code, 2)) AS prov_name,
           count(*)::int AS total_masjid,
           count(*) FILTER (WHERE lvl.value_text IS NOT NULL OR ipmi.value_number IS NOT NULL)::int AS marked_count,
           count(*) FILTER (WHERE lvl.value_text IS NOT NULL AND lvl.value_text <> 'Level 0')::int AS level_1_plus,
           ROUND(AVG(ipmi.value_number)::numeric, 1)::float8 AS avg_ipmi
         ${baseJoin}
         WHERE l.type = 'mosque'
         GROUP BY LEFT(l.region_code, 2), prov_r.name
         ORDER BY marked_count DESC, total_masjid DESC
         LIMIT 20`
      ),
    ]);

    return NextResponse.json({
      data: rowsRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      summary: summaryRes.rows[0] ?? {
        total_locations: 0,
        marked_level: 0,
        level_1_plus: 0,
        marked_ipmi: 0,
      },
      leaderboard: leaderboardRes.rows,
    });
  } catch (err) {
    console.error("api/marking GET error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data tugas marking." },
      { status: 500 }
    );
  }
}
