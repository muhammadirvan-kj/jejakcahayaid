import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import {
  deleteOkrItem,
  updateKeyResult,
  updateObjective,
} from "@/db/queries/okr";

export const dynamic = "force-dynamic";

const patchObjectiveSchema = z.object({
  entity: z.literal("objective"),
  title: z.string().trim().min(1).optional(),
  description: z.string().nullable().optional(),
  weight: z.coerce.number().min(0).max(1000).optional(),
});

const patchKeyResultSchema = z.object({
  entity: z.literal("kr").optional().default("kr"),
  title: z.string().trim().min(1).optional(),
  target: z.coerce.number().min(0).optional(),
  unit: z.string().trim().min(1).optional(),
  weight: z.coerce.number().min(0).max(1000).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    assertRegionScope(user, null);
    const { id } = await context.params;
    const body = await req.json();

    if (body?.entity === "objective") {
      const parsed = patchObjectiveSchema.parse(body);
      const updated = await updateObjective(id, {
        title: parsed.title ?? null,
        description: parsed.description,
        weight: parsed.weight ?? null,
      });
      if (!updated) {
        return apiError("NOT_FOUND", "Objective tidak ditemukan.", 404);
      }
      return NextResponse.json({ data: updated });
    }

    const parsed = patchKeyResultSchema.parse(body);
    const updated = await updateKeyResult(id, {
      title: parsed.title ?? null,
      target: parsed.target ?? null,
      unit: parsed.unit ?? null,
      weight: parsed.weight ?? null,
    });
    if (!updated) {
      return apiError("NOT_FOUND", "Key Result tidak ditemukan.", 404);
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("api/okr/[id] PATCH error:", err);
    return handleApiError(err, "Gagal mengubah OKR.");
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    assertRegionScope(user, null);
    const { id } = await context.params;
    const entity =
      req.nextUrl.searchParams.get("entity") === "objective"
        ? "objective"
        : "kr";

    const deleted = await deleteOkrItem(id, entity);
    if (!deleted) {
      return apiError("NOT_FOUND", "Data tidak ditemukan.", 404);
    }
    return NextResponse.json({ deleted: id });
  } catch (err) {
    console.error("api/okr/[id] DELETE error:", err);
    return handleApiError(err, "Gagal menghapus data OKR.");
  }
}
