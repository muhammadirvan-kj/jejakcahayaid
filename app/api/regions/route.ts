import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const parent = req.nextUrl.searchParams.get("parent")?.trim() || null;
    if (!parent) {
      const { rows } = await query(
        `SELECT code, name, level, type, lat, lng
         FROM regions
         WHERE level = 1 AND is_active = true
         ORDER BY name ASC`
      );
      return NextResponse.json({ data: rows });
    }

    const { rows } = await query(
      `SELECT code, name, level, type, lat, lng
       FROM regions
       WHERE parent_code = $1 AND is_active = true
       ORDER BY name ASC`,
      [parent]
    );
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("api/regions error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data wilayah." },
      { status: 500 }
    );
  }
}
