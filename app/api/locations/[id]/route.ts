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
    if ("address" in body) {
      params.push(body.address ? String(body.address).trim() : null);
      sets.push(`address = $${params.length}`);
    }
    if (typeof body.status === "string" && body.status.trim()) {
      params.push(body.status.trim());
      sets.push(`status = $${params.length}`);
    }
    if ("lat" in body) {
      const lat = body.lat !== "" && body.lat != null ? Number(body.lat) : null;
      params.push(Number.isFinite(lat as number) ? lat : null);
      sets.push(`lat = $${params.length}`);
    }
    if ("lng" in body) {
      const lng = body.lng !== "" && body.lng != null ? Number(body.lng) : null;
      params.push(Number.isFinite(lng as number) ? lng : null);
      sets.push(`lng = $${params.length}`);
    }

    if (sets.length === 0) {
      return NextResponse.json({ error: "Tidak ada perubahan." }, { status: 400 });
    }

    params.push(id);
    const { rows } = await query(
      `UPDATE locations
       SET ${sets.join(", ")}, updated_at = NOW()
       WHERE id = $${params.length}
       RETURNING id, name, address, status, lat, lng`,
      params
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Lokasi tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ data: rows[0] });
  } catch (err) {
    console.error("api/locations/[id] PATCH error:", err);
    return NextResponse.json({ error: "Gagal mengubah lokasi." }, { status: 500 });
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
      `DELETE FROM locations WHERE id = $1 RETURNING id`,
      [id]
    );
    if (rows.length === 0) {
      return NextResponse.json({ error: "Lokasi tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ deleted: id });
  } catch (err) {
    console.error("api/locations/[id] DELETE error:", err);
    return NextResponse.json({ error: "Gagal menghapus lokasi." }, { status: 500 });
  }
}
