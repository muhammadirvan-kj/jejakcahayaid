import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import {
  deleteRegionalSdm,
  getSdmRegionCode,
  updateRegionalSdm,
} from "@/db/queries/sdm";

export const dynamic = "force-dynamic";

const updateSdmSchema = z
  .object({
    region_code: z.string().trim().min(1).optional(),
    full_name: z.string().trim().min(1).optional(),
    gender: z.enum(["L", "P"]).optional(),
    phone: z
      .string()
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v?.trim() || null)),
    position_id: z.coerce.string().trim().min(1).optional(),
    notes: z
      .string()
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v?.trim() || null)),
    is_active: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.region_code !== undefined ||
      d.full_name !== undefined ||
      d.gender !== undefined ||
      d.phone !== undefined ||
      d.position_id !== undefined ||
      d.notes !== undefined ||
      d.is_active !== undefined,
    { message: "Tidak ada perubahan." }
  );

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateSdmSchema.parse(body);

    const existingRegion = await getSdmRegionCode(id);
    if (!existingRegion) {
      return apiError("NOT_FOUND", "Data SDM tidak ditemukan.", 404);
    }
    assertRegionScope(user, existingRegion);
    if (parsed.region_code) {
      assertRegionScope(user, parsed.region_code);
    }

    const updated = await updateRegionalSdm(id, {
      regionCode: parsed.region_code,
      fullName: parsed.full_name,
      gender: parsed.gender,
      phone: parsed.phone,
      positionId: parsed.position_id,
      notes: parsed.notes,
      isActive: parsed.is_active,
    });
    if (!updated) {
      return apiError("NOT_FOUND", "Data SDM tidak ditemukan.", 404);
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("api/sdm/[id] PATCH error:", err);
    return handleApiError(err, "Gagal mengubah data SDM.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;

    const existingRegion = await getSdmRegionCode(id);
    if (!existingRegion) {
      return apiError("NOT_FOUND", "Data SDM tidak ditemukan.", 404);
    }
    assertRegionScope(user, existingRegion);

    const deleted = await deleteRegionalSdm(id);
    if (!deleted) {
      return apiError("NOT_FOUND", "Data SDM tidak ditemukan.", 404);
    }
    return NextResponse.json({ deleted: id });
  } catch (err) {
    console.error("api/sdm/[id] DELETE error:", err);
    return handleApiError(err, "Gagal menghapus data SDM.");
  }
}
