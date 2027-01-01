import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const q = sp.get("q")?.trim() || "";
    const role = sp.get("role")?.trim() || "";
    const active = sp.get("active")?.trim() || "";
    const limit = Math.min(100, Math.max(10, Number(sp.get("limit") || 10)));
    const offset = Math.max(0, Number(sp.get("offset") || 0));

    const where: string[] = [];
    const params: unknown[] = [];

    if (q) {
      params.push(`%${q}%`);
      where.push(
        `(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR r.name ILIKE $${params.length})`
      );
    }
    if (role) {
      params.push(role);
      where.push(`u.role = $${params.length}`);
    }
    if (active === "true" || active === "false") {
      params.push(active === "true");
      where.push(`u.is_active = $${params.length}`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    const [rowsRes, countRes, summaryRes] = await Promise.all([
      query(
        `SELECT u.id, u.email, u.name, u.role, u.region_code, r.name AS region_name, u.is_active
         FROM users u
         LEFT JOIN regions r ON r.code = u.region_code
         ${whereSql}
         ORDER BY
           CASE u.role
             WHEN 'superadmin' THEN 1
             WHEN 'admin_provinsi' THEN 2
             WHEN 'admin_kabkota' THEN 3
             ELSE 4
           END,
           u.email ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      query<{ total: number }>(
        `SELECT count(*)::int AS total
         FROM users u
         LEFT JOIN regions r ON r.code = u.region_code
         ${whereSql}`,
        params
      ),
      query<{ role: string; count: number }>(
        `SELECT role, count(*)::int AS count FROM users GROUP BY role`
      ),
    ]);

    const counts: Record<string, number> = {};
    for (const r of summaryRes.rows) counts[r.role] = r.count;

    return NextResponse.json({
      data: rowsRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      counts,
      limit,
      offset,
    });
  } catch (err) {
    console.error("api/users GET error:", err);
    return NextResponse.json({ error: "Gagal memuat pengguna." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await getCurrentUser();
    const body = await req.json();
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const role = String(body.role || "admin_kabkota").trim();
    const regionCode = body.region_code ? String(body.region_code).trim() : null;

    if (!name || !email) {
      return NextResponse.json(
        { error: "Nama dan email wajib diisi." },
        { status: 400 }
      );
    }

    const { rows } = await query(
      `INSERT INTO users (name, email, role, region_code, is_active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, name, email, role, region_code, is_active`,
      [name, email, role, regionCode]
    );
    return NextResponse.json({ data: rows[0] }, { status: 201 });
  } catch (err: unknown) {
    const msg =
      err instanceof Error && err.message.includes("duplicate key")
        ? "Email sudah terdaftar."
        : "Gagal menambah pengguna.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
