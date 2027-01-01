import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertSuperAdmin } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import {
  deleteRegion,
  getRegionByCode,
  updateRegion,
} from "@/db/queries/regions";

export const dynamic = "force-dynamic";

const updateRegionSchema = z.object({
  parent_code: z
    .string()
    .trim()
    .max(20)
    .optional()
    .nullable()
    .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
  name: z.string().trim().min(2).max(150).optional(),
  level: z.coerce.number().int().min(1).max(4).optional(),
  type: z.string().trim().min(2).max(30).optional(),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
  population: z.coerce.number().int().min(0).optional().nullable(),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await getCurrentUser();
    assertSuperAdmin(user);

    const { code } = await context.params;
    const decodedCode = decodeURIComponent(code);

    const existing = await getRegionByCode(decodedCode);
    if (!existing) {
      return apiError("NOT_FOUND", "Wilayah tidak ditemukan.", 404);
    }

    const body = await req.json();
    const parsed = updateRegionSchema.parse(body);

    const updated = await updateRegion(decodedCode, {
      ...parsed,
      parent_code:
        parsed.level === 1 ? null : parsed.parent_code,
    });

    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("api/regions/[code] PATCH error:", err);
    return handleApiError(err, "Gagal memperbarui data wilayah.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const user = await getCurrentUser();
    assertSuperAdmin(user);

    const { code } = await context.params;
    const decodedCode = decodeURIComponent(code);

    const existing = await getRegionByCode(decodedCode);
    if (!existing) {
      return apiError("NOT_FOUND", "Wilayah tidak ditemukan.", 404);
    }

    const result = await deleteRegion(decodedCode);
    if (!result.deleted) {
      return apiError(
        "REGION_IN_USE",
        result.reason ?? "Wilayah gagal dihapus.",
        400
      );
    }

    return NextResponse.json({ deleted: decodedCode });
  } catch (err) {
    console.error("api/regions/[code] DELETE error:", err);
    return handleApiError(err, "Gagal menghapus data wilayah.");
  }
}
