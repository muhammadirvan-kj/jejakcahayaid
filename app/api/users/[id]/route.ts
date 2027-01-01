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

    const sets: string[] = [];
    const params: unknown[] = [];

    if (typeof body.name === "string" && body.name.trim()) {
      params.push(body.name.trim());
      sets.push(`name = $${params.length}`);
    }
    if (typeof body.role === "string" && body.role.trim()) {
      params.push(body.role.trim());
      sets.push(`role = $${params.length}`);
    }
    if ("region_code" in body) {
      params.push(body.region_code ? String(body.region_code).trim() : null);
      sets.push(`region_code = $${params.length}`);
    }
    if (typeof body.is_active === "boolean") {
      params.push(body.is_active);
      sets.push(`is_active = $${params.length}`);
    }

    if (sets.length === 0) {
      return NextResponse.json({ error: "Tidak ada perubahan." }, { status: 400 });
    }

    params.push(id);
    const { rows } = await query(
      `UPDATE users
       SET ${sets.join(", ")}, updated_at = NOW()
       WHERE id = $${params.length}
       RETURNING id, name, email, role, region_code, is_active`,
      params
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Pengguna tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ data: rows[0] });
  } catch (err) {
    console.error("api/users/[id] PATCH error:", err);
    return NextResponse.json({ error: "Gagal mengubah pengguna." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await getCurrentUser();
    const { id } = await context.params;
    const { rows } = await query(
      `DELETE FROM users WHERE id = $1 RETURNING id`,
      [id]
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Pengguna tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ deleted: id });
  } catch (err) {
    console.error("api/users/[id] DELETE error:", err);
    return NextResponse.json({ error: "Gagal menghapus pengguna." }, { status: 500 });
  }
}
