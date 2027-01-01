import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getCurrentUser();
    const { rows } = await query(
      `SELECT id, key, label, description, field_type, is_required, is_active,
              applies_to, options, group_label, sort_order
       FROM field_definitions
       ORDER BY sort_order ASC, id ASC`
    );
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("api/fields error:", err);
    return NextResponse.json(
      { error: "Gagal memuat definisi field dinamis." },
      { status: 500 }
    );
  }
}
