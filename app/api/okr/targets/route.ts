import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope, ForbiddenError } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { upsertOkrRegionTargets } from "@/db/queries/okr";

export const dynamic = "force-dynamic";

const targetItemSchema = z.object({
  key_result_id: z.string().trim().min(1),
  region_code: z.string().trim().min(2).max(20),
  target_value: z.coerce.number().min(0, "Target tidak boleh negatif."),
  note: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

const bulkTargetsSchema = z.object({
  targets: z.array(targetItemSchema).min(1, "Minimal 1 target harus diisi.").max(500),
});

export async function PUT(req: NextRequest) {
  try {
    const user = await getCurrentUser();

    if (
      user.role !== "superadmin" &&
      user.role !== "admin_nasional" &&
      user.role !== "admin_provinsi"
    ) {
      throw new ForbiddenError(
        "Hanya Superadmin, Admin Nasional, atau Admin Provinsi yang dapat mengatur alokasi target wilayah."
      );
    }

    const body = await req.json();
    const parsed = bulkTargetsSchema.parse(body);

    for (const item of parsed.targets) {
      assertRegionScope(user, item.region_code);
      // Admin provinsi hanya boleh mengalokasikan target ke wilayah di bawah provinsinya (Kab/Kota/Kecamatan)
      if (
        user.role === "admin_provinsi" &&
        user.region_code &&
        item.region_code === user.region_code
      ) {
        throw new ForbiddenError(
          "Admin Provinsi hanya dapat mengatur target untuk Kab/Kota di bawah provinsinya, bukan target provinsi induk."
        );
      }
    }

    const result = await upsertOkrRegionTargets(
      parsed.targets.map((t) => ({
        keyResultId: t.key_result_id,
        regionCode: t.region_code,
        targetValue: t.target_value,
        note: t.note ?? null,
      })),
      user.id ? String(user.id) : null
    );

    return NextResponse.json({ data: result });
  } catch (err) {
    console.error("api/okr/targets PUT error:", err);
    return handleApiError(err, "Gagal menyimpan alokasi target wilayah.");
  }
}
