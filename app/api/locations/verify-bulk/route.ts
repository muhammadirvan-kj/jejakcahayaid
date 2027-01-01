import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertCanVerify, assertRegionScope } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import {
  bulkVerifyLocations,
  getLocationRegionCode,
} from "@/db/queries/locations";

export const dynamic = "force-dynamic";

const bulkVerifySchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1, "Pilih minimal 1 lokasi.").max(200),
  status: z.enum(["verified", "rejected", "needs_revision"]),
  note: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    assertCanVerify(user);
    const body = await req.json();
    const parsed = bulkVerifySchema.parse(body);

    // Validasi scope wilayah untuk admin_provinsi / admin_kabkota (tolak jika regionCode null)
    if (user.role !== "superadmin" && user.role !== "admin_nasional") {
      for (const id of parsed.ids) {
        const regionCode = await getLocationRegionCode(id);
        assertRegionScope(user, regionCode);
      }
    }

    const result = await bulkVerifyLocations(
      parsed.ids,
      parsed.status,
      parsed.note
    );

    return NextResponse.json({ data: result });
  } catch (err) {
    console.error("api/locations/verify-bulk POST error:", err);
    return handleApiError(err, "Gagal memproses verifikasi massal.");
  }
}
