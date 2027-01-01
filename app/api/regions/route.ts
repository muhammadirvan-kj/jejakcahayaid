import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertSuperAdmin } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import {
  createRegion,
  getRegionByCode,
  listRegions,
  searchRegionsAdmin,
} from "@/db/queries/regions";

export const dynamic = "force-dynamic";

const createRegionSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Kode wilayah minimal 2 karakter")
    .max(20, "Kode wilayah maksimal 20 karakter")
    .regex(/^[0-9.]+$/, "Kode wilayah hanya boleh berisi angka dan titik"),
  parent_code: z
    .string()
    .trim()
    .max(20)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  name: z.string().trim().min(2, "Nama wilayah minimal 2 karakter").max(150),
  level: z.coerce.number().int().min(1).max(4),
  type: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .default("provinsi"),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
  population: z.coerce.number().int().min(0).optional().nullable(),
  is_active: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const manage = sp.get("manage") === "1";

    if (manage) {
      const user = await getCurrentUser();
      assertSuperAdmin(user);

      const levelRaw = sp.get("level");
      const level =
        levelRaw && Number.isFinite(Number(levelRaw))
          ? Number(levelRaw)
          : undefined;
      const limit = Number(sp.get("limit") ?? 25);
      const offset = Number(sp.get("offset") ?? 0);

      const result = await searchRegionsAdmin({
        q: sp.get("q") || undefined,
        level,
        parentCode: sp.get("parent") || undefined,
        includeInactive: sp.get("includeInactive") === "1",
        limit,
        offset,
      });

      return NextResponse.json({
        data: result.rows,
        total: result.total,
      });
    }

    const parent = sp.get("parent")?.trim() || null;
    const rows = await listRegions(parent);
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("api/regions GET error:", err);
    return handleApiError(err, "Gagal memuat data wilayah.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    assertSuperAdmin(user);

    const body = await req.json();
    const parsed = createRegionSchema.parse(body);

    const existing = await getRegionByCode(parsed.code);
    if (existing) {
      return apiError("CONFLICT", `Kode wilayah "${parsed.code}" sudah terdaftar.`, 409);
    }

    if (parsed.level > 1 && parsed.parent_code) {
      const parent = await getRegionByCode(parsed.parent_code);
      if (!parent) {
        return apiError("BAD_REQUEST", `Kode wilayah induk "${parsed.parent_code}" tidak ditemukan.`, 400);
      }
    }

    const created = await createRegion({
      code: parsed.code,
      parent_code: parsed.level === 1 ? null : parsed.parent_code ?? null,
      name: parsed.name,
      level: parsed.level,
      type: parsed.type,
      lat: parsed.lat ?? null,
      lng: parsed.lng ?? null,
      population: parsed.population ?? null,
      is_active: parsed.is_active,
    });

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error("api/regions POST error:", err);
    return handleApiError(err, "Gagal menambahkan wilayah baru.");
  }
}
