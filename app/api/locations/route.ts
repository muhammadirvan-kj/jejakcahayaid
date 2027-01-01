import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const type = sp.get("type")?.trim() || "";
    const status = sp.get("status")?.trim() || "";
    const q = sp.get("q")?.trim() || "";
    const limit = Math.min(100, Math.max(10, Number(sp.get("limit") || 25)));
    const offset = Math.max(0, Number(sp.get("offset") || 0));

    const where: string[] = [];
    const params: unknown[] = [];

    if (type) {
      params.push(type);
      where.push(`l.type = $${params.length}`);
    }
    if (status) {
      const list = status.split(",").map((s) => s.trim()).filter(Boolean);
      if (list.length === 1) {
        params.push(list[0]);
        where.push(`l.status = $${params.length}`);
      } else if (list.length > 1) {
        params.push(list);
        where.push(`l.status = ANY($${params.length})`);
      }
    }
    if (q) {
      params.push(`%${q}%`);
      where.push(`l.name ILIKE $${params.length}`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
    const [dataRes, countRes] = await Promise.all([
      query(
        `SELECT l.id, l.region_code, r.name AS region_name, l.type, l.name,
                l.address, l.lat, l.lng, l.geo_precision, l.status, l.source,
                l.has_photo, l.created_at
         FROM locations l
         LEFT JOIN regions r ON r.code = l.region_code
         ${whereSql}
         ORDER BY l.created_at DESC, l.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
      query<{ total: number }>(
        `SELECT count(*)::int AS total FROM locations l ${whereSql}`,
        params
      ),
    ]);

    return NextResponse.json({
      data: dataRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      limit,
      offset,
    });
  } catch (err) {
    console.error("api/locations GET error:", err);
    return NextResponse.json({ error: "Gagal memuat lokasi." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await getCurrentUser();
    const body = await req.json();
    const type = String(body.type || "mosque").trim();
    const name = String(body.name || "").trim();
    const regionCode = String(body.region_code || "").trim();
    const address = body.address ? String(body.address).trim() : null;
    const lat = body.lat !== "" && body.lat != null ? Number(body.lat) : null;
    const lng = body.lng !== "" && body.lng != null ? Number(body.lng) : null;
    const phone = body.phone ? String(body.phone).trim() : null;
    const description = body.description ? String(body.description).trim() : null;
    const dynamicValues =
      body.dynamic_values && typeof body.dynamic_values === "object"
        ? (body.dynamic_values as Record<string, unknown>)
        : {};

    if (!name || !regionCode) {
      return NextResponse.json(
        { error: "Nama lokasi dan wilayah wajib diisi." },
        { status: 400 }
      );
    }

    const geoPrecision =
      lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)
        ? "exact"
        : "unknown";

    const user = await getCurrentUser();
    const uRes = await query<{ id: string }>(
      `SELECT id FROM users WHERE email = $1 OR role = 'superadmin' ORDER BY (email = $1) DESC, id ASC LIMIT 1`,
      [user.email]
    );
    const createdBy = uRes.rows[0]?.id;

    const locRes = await query<{ id: string }>(
      `INSERT INTO locations
         (region_code, type, name, address, lat, lng, geo_precision, status, source, phone, description, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'pending','contributor',$8,$9,$10)
       RETURNING id`,
      [regionCode, type, name, address, lat, lng, geoPrecision, phone, description, createdBy]
    );
    const locationId = locRes.rows[0].id;

    // Save dynamic field values if provided
    const entries = Object.entries(dynamicValues).filter(
      ([, v]) => v !== "" && v !== null && v !== undefined
    );
    if (entries.length > 0) {
      const fdRes = await query<{ id: string; key: string; field_type: string }>(
        `SELECT id, key, field_type FROM field_definitions WHERE key = ANY($1)`,
        [entries.map(([k]) => k)]
      );
      const fdMap = new Map(fdRes.rows.map((r) => [r.key, r]));
      for (const [key, val] of entries) {
        const fd = fdMap.get(key);
        if (!fd) continue;
        if (fd.field_type === "number" || fd.field_type === "integer") {
          const num = Number(val);
          if (!Number.isFinite(num)) continue;
          await query(
            `INSERT INTO location_field_values (location_id, field_id, value_number)
             VALUES ($1,$2,$3)
             ON CONFLICT (location_id, field_id) DO UPDATE SET value_number = EXCLUDED.value_number`,
            [locationId, fd.id, num]
          );
        } else if (fd.field_type === "boolean") {
          await query(
            `INSERT INTO location_field_values (location_id, field_id, value_boolean)
             VALUES ($1,$2,$3)
             ON CONFLICT (location_id, field_id) DO UPDATE SET value_boolean = EXCLUDED.value_boolean`,
            [locationId, fd.id, val === true || val === "true"]
          );
        } else if (fd.field_type === "date") {
          await query(
            `INSERT INTO location_field_values (location_id, field_id, value_date)
             VALUES ($1,$2,$3)
             ON CONFLICT (location_id, field_id) DO UPDATE SET value_date = EXCLUDED.value_date`,
            [locationId, fd.id, String(val)]
          );
        } else {
          await query(
            `INSERT INTO location_field_values (location_id, field_id, value_text)
             VALUES ($1,$2,$3)
             ON CONFLICT (location_id, field_id) DO UPDATE SET value_text = EXCLUDED.value_text`,
            [locationId, fd.id, String(val)]
          );
        }
      }
    }

    return NextResponse.json({ id: locationId }, { status: 201 });
  } catch (err) {
    console.error("api/locations POST error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan lokasi baru." },
      { status: 500 }
    );
  }
}
