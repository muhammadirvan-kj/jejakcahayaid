import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const IPMI_WEIGHTS: Record<string, number> = {
  ipmi_kelembagaan: 0.15,
  ipmi_sdm: 0.15,
  ipmi_dakwah: 0.15,
  ipmi_jamaah: 0.1,
  ipmi_sosial: 0.1,
  ipmi_ekonomi: 0.15,
  ipmi_aset: 0.1,
  ipmi_digitalisasi: 0.1,
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await getCurrentUser();
    const { id } = await context.params;
    const { rows } = await query<{
      key: string;
      value_text: string | null;
      value_number: string | null;
      value_boolean: boolean | null;
    }>(
      `SELECT fd.key, lfv.value_text, lfv.value_number, lfv.value_boolean
       FROM location_field_values lfv
       JOIN field_definitions fd ON fd.id = lfv.field_id
       WHERE lfv.location_id = $1`,
      [id]
    );

    const values: Record<string, string | number | boolean> = {};
    for (const r of rows) {
      if (r.value_text !== null) values[r.key] = r.value_text;
      else if (r.value_number !== null) values[r.key] = Number(r.value_number);
      else if (r.value_boolean !== null) values[r.key] = r.value_boolean;
    }

    return NextResponse.json({ values });
  } catch (err) {
    console.error("api/marking/[id] GET error:", err);
    return NextResponse.json({ error: "Gagal memuat detail marking." }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await getCurrentUser();
    const { id } = await context.params;
    const body = await req.json();
    const values = (body.values ?? {}) as Record<string, unknown>;

    // Hitung skor IPMI berbobot otomatis bila ada dimensi yang diisi
    let weightedSum = 0;
    let hasIpmi = false;
    for (const [k, w] of Object.entries(IPMI_WEIGHTS)) {
      const raw = values[k];
      if (raw !== "" && raw !== null && raw !== undefined) {
        const num = Number(raw);
        if (Number.isFinite(num)) {
          weightedSum += num * w;
          hasIpmi = true;
        }
      }
    }
    if (hasIpmi) {
      values.skor_ipmi_total = Math.round(weightedSum * 10) / 10;
    }

    const keys = Object.keys(values).filter(
      (k) => values[k] !== "" && values[k] !== null && values[k] !== undefined
    );

    if (keys.length === 0) {
      return NextResponse.json({ error: "Belum ada nilai yang diisi." }, { status: 400 });
    }

    const fdRes = await query<{ id: string; key: string; field_type: string }>(
      `SELECT id, key, field_type FROM field_definitions WHERE key = ANY($1)`,
      [keys]
    );
    const fdMap = new Map(fdRes.rows.map((r) => [r.key, r]));

    for (const key of keys) {
      const fd = fdMap.get(key);
      if (!fd) continue;
      const val = values[key];

      if (fd.field_type === "number" || fd.field_type === "integer") {
        const num = Number(val);
        if (!Number.isFinite(num)) continue;
        await query(
          `INSERT INTO location_field_values (location_id, field_id, value_number)
           VALUES ($1, $2, $3)
           ON CONFLICT (location_id, field_id) DO UPDATE SET value_number = EXCLUDED.value_number`,
          [id, fd.id, num]
        );
      } else if (fd.field_type === "boolean") {
        const boolVal = val === true || val === "true";
        await query(
          `INSERT INTO location_field_values (location_id, field_id, value_boolean)
           VALUES ($1, $2, $3)
           ON CONFLICT (location_id, field_id) DO UPDATE SET value_boolean = EXCLUDED.value_boolean`,
          [id, fd.id, boolVal]
        );
      } else {
        await query(
          `INSERT INTO location_field_values (location_id, field_id, value_text)
           VALUES ($1, $2, $3)
           ON CONFLICT (location_id, field_id) DO UPDATE SET value_text = EXCLUDED.value_text`,
          [id, fd.id, String(val)]
        );
      }
    }

    return NextResponse.json({
      saved: true,
      skor_ipmi_total: values.skor_ipmi_total ?? null,
    });
  } catch (err) {
    console.error("api/marking/[id] POST error:", err);
    return NextResponse.json({ error: "Gagal menyimpan marking." }, { status: 500 });
  }
}
