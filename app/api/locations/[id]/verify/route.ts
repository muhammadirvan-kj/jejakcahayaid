import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import { getLocationRegionCode, verifyLocation } from "@/db/queries/locations";

export const dynamic = "force-dynamic";

const verifyLocationSchema = z.object({
  status: z.enum(["verified", "rejected", "needs_revision"], {
    message: "Status verifikasi tidak valid.",
  }),
  note: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = verifyLocationSchema.parse(body);

    const regionCode = await getLocationRegionCode(id);
    if (!regionCode) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    assertRegionScope(user, regionCode);

    const updated = await verifyLocation(id, parsed.status, parsed.note);
    if (!updated) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("api/locations/[id]/verify PATCH error:", err);
    return handleApiError(err, "Gagal memproses verifikasi.");
  }
}
