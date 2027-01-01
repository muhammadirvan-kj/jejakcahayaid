import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import { deleteSdmPosition, updateSdmPosition } from "@/db/queries/sdm";

export const dynamic = "force-dynamic";

const updatePositionSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    description: z
      .string()
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v?.trim() || null)),
    sort_order: z.coerce.number().int().min(0).max(9999).optional(),
    is_active: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.name !== undefined ||
      d.description !== undefined ||
      d.sort_order !== undefined ||
      d.is_active !== undefined,
    { message: "Tidak ada perubahan." }
  );

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (user.role !== "superadmin" && user.role !== "admin_nasional") {
      return apiError(
        "FORBIDDEN",
        "Hanya Superadmin yang dapat mengubah master jabatan SDM.",
        403
      );
    }
    assertRegionScope(user, null);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updatePositionSchema.parse(body);

    const updated = await updateSdmPosition(id, {
      name: parsed.name,
      description: parsed.description,
      sortOrder: parsed.sort_order,
      isActive: parsed.is_active,
    });
    if (!updated) {
      return apiError("NOT_FOUND", "Jabatan tidak ditemukan.", 404);
    }
    return NextResponse.json({ data: updated });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return apiError("CONFLICT", "Nama jabatan sudah ada.", 409);
    }
    console.error("api/sdm/positions/[id] PATCH error:", err);
    return handleApiError(err, "Gagal mengubah jabatan SDM.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (user.role !== "superadmin" && user.role !== "admin_nasional") {
      return apiError(
        "FORBIDDEN",
        "Hanya Superadmin yang dapat menghapus master jabatan SDM.",
        403
      );
    }
    assertRegionScope(user, null);
    const { id } = await context.params;

    const deleted = await deleteSdmPosition(id);
    if (!deleted) {
      return apiError("NOT_FOUND", "Jabatan tidak ditemukan.", 404);
    }
    return NextResponse.json({ deleted: id });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23503") {
      return apiError(
        "CONFLICT",
        "Jabatan masih dipakai oleh data SDM. Nonaktifkan saja bila tidak digunakan lagi.",
        409
      );
    }
    console.error("api/sdm/positions/[id] DELETE error:", err);
    return handleApiError(err, "Gagal menghapus jabatan SDM.");
  }
}
