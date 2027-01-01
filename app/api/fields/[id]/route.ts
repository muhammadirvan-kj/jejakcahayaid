import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import {
  deleteFieldDefinition,
  updateFieldDefinition,
} from "@/db/queries/fields";

export const dynamic = "force-dynamic";

const updateFieldSchema = z
  .object({
    is_active: z.boolean().optional(),
    label: z.string().trim().min(1).optional(),
    description: z
      .string()
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v?.trim() || null)),
    field_type: z.string().trim().min(1).optional(),
    group_label: z.string().trim().min(1).optional(),
    applies_to: z.array(z.string()).min(1).optional(),
    is_required: z.boolean().optional(),
    options: z
      .union([
        z.array(z.union([z.string(), z.object({ value: z.string(), label: z.string() })])),
        z.string(),
        z.null(),
      ])
      .optional(),
    validation: z.record(z.string(), z.unknown()).nullable().optional(),
  })
  .refine(
    (d) =>
      d.is_active !== undefined ||
      d.label !== undefined ||
      d.description !== undefined ||
      d.field_type !== undefined ||
      d.group_label !== undefined ||
      d.applies_to !== undefined ||
      d.is_required !== undefined ||
      d.options !== undefined ||
      d.validation !== undefined,
    { message: "Tidak ada perubahan." }
  );

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    assertRegionScope(user, null);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateFieldSchema.parse(body);

    const parsedOptions =
      parsed.options === undefined
        ? undefined
        : parsed.options === null
          ? null
          : Array.isArray(parsed.options)
            ? parsed.options
            : String(parsed.options)
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);

    const updated = await updateFieldDefinition(id, {
      isActive: parsed.is_active,
      label: parsed.label,
      description: parsed.description,
      fieldType: parsed.field_type,
      groupLabel: parsed.group_label,
      appliesTo: parsed.applies_to,
      isRequired: parsed.is_required,
      options: parsedOptions,
      validation: parsed.validation,
    });
    if (!updated) {
      return apiError("NOT_FOUND", "Field tidak ditemukan.", 404);
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("api/fields/[id] PATCH error:", err);
    return handleApiError(err, "Gagal mengubah field.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    assertRegionScope(user, null);
    const { id } = await context.params;

    const deleted = await deleteFieldDefinition(id);
    if (!deleted) {
      return apiError("NOT_FOUND", "Field tidak ditemukan.", 404);
    }
    return NextResponse.json({ deleted: id });
  } catch (err) {
    console.error("api/fields/[id] DELETE error:", err);
    return apiError(
      "CONFLICT",
      "Gagal menghapus field (mungkin masih tertaut di OKR).",
      400
    );
  }
}
