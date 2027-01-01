import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertSuperAdmin, ForbiddenError } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import { deleteUser, updateUser } from "@/db/queries/users";

export const dynamic = "force-dynamic";

const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    role: z
      .enum([
        "superadmin",
        "admin_nasional",
        "admin_provinsi",
        "admin_kabkota",
        "kontributor",
        "viewer",
      ])
      .optional(),
    region_code: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v || null)),
    is_active: z.boolean().optional(),
  })
  .refine(
    (d) =>
      d.name !== undefined ||
      d.role !== undefined ||
      d.region_code !== undefined ||
      d.is_active !== undefined,
    { message: "Tidak ada perubahan." }
  );

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    assertSuperAdmin(user);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateUserSchema.parse(body);

    if (String(user.id) === String(id)) {
      if (parsed.role !== undefined && parsed.role !== user.role) {
        throw new ForbiddenError("Anda tidak dapat mengubah role akun Anda sendiri.");
      }
      if (parsed.is_active === false) {
        throw new ForbiddenError("Anda tidak dapat menonaktifkan akun Anda sendiri.");
      }
    }

    if (parsed.role === "superadmin" && user.role !== "superadmin") {
      throw new ForbiddenError(
        "Hanya Superadmin yang dapat menetapkan role Superadmin."
      );
    }

    const updated = await updateUser(id, {
      name: parsed.name,
      role: parsed.role,
      regionCode: parsed.region_code,
      isActive: parsed.is_active,
    });
    if (!updated) {
      return apiError("NOT_FOUND", "Pengguna tidak ditemukan.", 404);
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("api/users/[id] PATCH error:", err);
    return handleApiError(err, "Gagal mengubah pengguna.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    assertSuperAdmin(user);
    const { id } = await context.params;

    if (String(user.id) === String(id)) {
      throw new ForbiddenError("Anda tidak dapat menghapus akun Anda sendiri.");
    }

    const deleted = await deleteUser(id);
    if (!deleted) {
      return apiError("NOT_FOUND", "Pengguna tidak ditemukan.", 404);
    }
    return NextResponse.json({ deleted: id });
  } catch (err) {
    console.error("api/users/[id] DELETE error:", err);
    return handleApiError(err, "Gagal menghapus pengguna.");
  }
}
