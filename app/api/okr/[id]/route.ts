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
    const entity = String(body.entity || "kr");

    if (entity === "objective") {
      const { rows } = await query(
        `UPDATE okr_objectives
         SET title = COALESCE($1, title),
             description = COALESCE($2, description),
             weight = COALESCE($3, weight),
             updated_at = NOW()
         WHERE id = $4
         RETURNING id, title, description, weight, status`,
        [
          body.title?.trim() || null,
          body.description !== undefined ? body.description : null,
          body.weight != null ? Number(body.weight) : null,
          id,
        ]
      );
      if (rows.length === 0) {
        return NextResponse.json({ error: "Objective tidak ditemukan." }, { status: 404 });
      }
      return NextResponse.json({ data: rows[0] });
    }

    const { rows } = await query(
      `UPDATE okr_key_results
       SET title = COALESCE($1, title),
           target = COALESCE($2, target),
           unit = COALESCE($3, unit),
           weight = COALESCE($4, weight),
           updated_at = NOW()
       WHERE id = $5
       RETURNING id, title, target, unit, weight`,
      [
        body.title?.trim() || null,
        body.target != null ? Number(body.target) : null,
        body.unit?.trim() || null,
        body.weight != null ? Number(body.weight) : null,
        id,
      ]
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Key Result tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ data: rows[0] });
  } catch (err) {
    console.error("api/okr/[id] PATCH error:", err);
    return NextResponse.json({ error: "Gagal mengubah OKR." }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await getCurrentUser();
    const { id } = await context.params;
    const entity = req.nextUrl.searchParams.get("entity") || "kr";

    const table = entity === "objective" ? "okr_objectives" : "okr_key_results";
    const { rows } = await query(
      `DELETE FROM ${table} WHERE id = $1 RETURNING id`,
      [id]
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ deleted: id });
  } catch (err) {
    console.error("api/okr/[id] DELETE error:", err);
    return NextResponse.json({ error: "Gagal menghapus data OKR." }, { status: 500 });
  }
}
