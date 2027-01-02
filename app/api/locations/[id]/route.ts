import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import { validateCoordinate } from "@/lib/geo";
import {
  deleteLocation,
  getLocationDetail,
  getLocationRegionCode,
  updateLocation,
} from "@/db/queries/locations";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const detail = await getLocationDetail(id);
    if (!detail) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    assertRegionScope(user, detail.location.region_code);
    return NextResponse.json(detail);
  } catch (err) {
    console.error("api/locations/[id] GET error:", err);
    return handleApiError(err, "Gagal memuat detail lokasi.");
  }
}

const optionalCoord = z
  .union([z.number(), z.string(), z.null()])
  .transform((v) => {
    if (v === "" || v === null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  });

const updateLocationSchema = z
  .object({
    name: z.string().trim().min(1, "Nama tidak boleh kosong.").optional(),
    address: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v || null)),
    status: z
      .enum(["verified", "pending", "needs_revision", "rejected"])
      .optional(),
    lat: optionalCoord.optional(),
    lng: optionalCoord.optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.address !== undefined ||
      data.status !== undefined ||
      data.lat !== undefined ||
      data.lng !== undefined,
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
    const parsed = updateLocationSchema.parse(body);

    const regionCode = await getLocationRegionCode(id);
    if (!regionCode) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    assertRegionScope(user, regionCode);

    if (parsed.lat !== undefined || parsed.lng !== undefined) {
      const coordCheck = validateCoordinate(regionCode, parsed.lat, parsed.lng);
      if (!coordCheck.valid) {
        return apiError(
          "VALIDATION_ERROR",
          coordCheck.reason || "Koordinat berada di luar batas wilayah provinsi.",
          400
        );
      }
    }

    const updated = await updateLocation(id, parsed);
    if (!updated) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error("api/locations/[id] PATCH error:", err);
    return handleApiError(err, "Gagal mengubah lokasi.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;

    const regionCode = await getLocationRegionCode(id);
    if (!regionCode) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    assertRegionScope(user, regionCode);

    const deleted = await deleteLocation(id);
    if (!deleted) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    return NextResponse.json({ deleted: id });
  } catch (err) {
    console.error("api/locations/[id] DELETE error:", err);
    return handleApiError(err, "Gagal menghapus lokasi.");
  }
}
