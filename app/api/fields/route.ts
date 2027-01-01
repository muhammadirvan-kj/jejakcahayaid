import { NextRequest, NextResponse } from "next/server";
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
    console.error("api/fields GET error:", err);
    return NextResponse.json(
      { error: "Gagal memuat definisi field dinamis." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await getCurrentUser();
    const body = await req.json();
    const key = String(body.key || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_");
    const label = String(body.label || "").trim();
    const fieldType = String(body.field_type || "text").trim();
    const description = body.description ? String(body.description).trim() : null;
    const isRequired = Boolean(body.is_required);
    const groupLabel = body.group_label ? String(body.group_label).trim() : "Umum";
    const appliesTo =
      Array.isArray(body.applies_to) && body.applies_to.length > 0
        ? body.applies_to
        : ["mosque", "school", "pesantren", "university", "business", "ngo"];
    const needsOptions = fieldType === "select" || fieldType === "multiselect";
    const options = needsOptions
      ? Array.isArray(body.options)
        ? body.options
        : String(body.options || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
      : null;

    if (!key || !/^[a-z][a-z0-9_]{1,79}$/.test(key)) {
      return NextResponse.json(
        { error: "Key harus diawali huruf kecil (a-z), hanya a-z/0-9/_ (2-80 karakter)." },
        { status: 400 }
      );
    }
    if (!label) {
      return NextResponse.json({ error: "Label wajib diisi." }, { status: 400 });
    }

    const { rows } = await query(
      `INSERT INTO field_definitions
         (key, label, description, field_type, is_required, is_active, applies_to, options, group_label, sort_order)
       VALUES ($1,$2,$3,$4::field_type,$5,true,$6,$7::jsonb,$8,100)
       RETURNING id, key, label, description, field_type, is_required, is_active, applies_to, options, group_label, sort_order`,
      [
        key,
        label,
        description,
        fieldType,
        isRequired,
        appliesTo,
        options ? JSON.stringify(options) : null,
        groupLabel,
      ]
    );
    return NextResponse.json({ data: rows[0] }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr?.code === "23505") {
      return NextResponse.json({ error: "Key field sudah dipakai." }, { status: 409 });
    }
    console.error("api/fields POST error:", err);
    return NextResponse.json(
      { error: pgErr?.message || "Gagal menambah field dinamis." },
      { status: 500 }
    );
  }
}
