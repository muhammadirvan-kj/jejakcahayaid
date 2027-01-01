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

    const fields: string[] = [];
    const params: unknown[] = [];

    if (typeof body.is_active === "boolean") {
      params.push(body.is_active);
      fields.push(`is_active = $${params.length}`);
    }
    if (typeof body.label === "string" && body.label.trim()) {
      params.push(body.label.trim());
      fields.push(`label = $${params.length}`);
    }
    if (typeof body.is_required === "boolean") {
      params.push(body.is_required);
      fields.push(`is_required = $${params.length}`);
    }

    if (fields.length === 0) {
      return NextResponse.json({ error: "Tidak ada perubahan." }, { status: 400 });
    }

    params.push(id);
    const { rows } = await query(
      `UPDATE field_definitions
       SET ${fields.join(", ")}, updated_at = NOW()
       WHERE id = $${params.length}
       RETURNING id, key, label, field_type, is_required, is_active, applies_to, group_label`,
      params
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Field tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ data: rows[0] });
  } catch (err) {
    console.error("api/fields/[id] PATCH error:", err);
    return NextResponse.json({ error: "Gagal mengubah field." }, { status: 500 });
  }
}
