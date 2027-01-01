import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await getCurrentUser();
    const { id } = await context.params;
    const body = await req.json();
    const status = String(body.status || "").trim();
    const note = body.note ? String(body.note).trim() : null;

    if (!["verified", "rejected", "needs_revision"].includes(status)) {
      return NextResponse.json(
        { error: "Status verifikasi tidak valid." },
        { status: 400 }
      );
    }

    const { rows } = await query(
      `UPDATE locations
       SET status = $1,
           rejection_note = CASE WHEN $1 IN ('rejected','needs_revision') THEN $2 ELSE NULL END,
           verified_at = CASE WHEN $1 = 'verified' THEN NOW() ELSE verified_at END,
           updated_at = NOW()
       WHERE id = $3
       RETURNING id, name, status`,
      [status, note, id]
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Lokasi tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ data: rows[0] });
  } catch (err) {
    console.error("api/locations/[id]/verify PATCH error:", err);
    return NextResponse.json(
      { error: "Gagal memproses verifikasi." },
      { status: 500 }
    );
  }
}
