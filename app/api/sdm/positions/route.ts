import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import { createSdmPosition, listSdmPositions } from "@/db/queries/sdm";

export const dynamic = "force-dynamic";

const createPositionSchema = z.object({
  name: z.string().trim().min(1, "Nama jabatan wajib diisi."),
  description: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  sort_order: z.coerce.number().int().min(0).max(9999).default(100),
});

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const activeOnly = req.nextUrl.searchParams.get("active") === "true";
    const rows = await listSdmPositions(activeOnly);
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("api/sdm/positions GET error:", err);
    return handleApiError(err, "Gagal memuat master jabatan SDM.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (user.role !== "superadmin" && user.role !== "admin_nasional") {
      return apiError(
        "FORBIDDEN",
        "Hanya Superadmin yang dapat mengatur master jabatan SDM.",
        403
      );
    }
    assertRegionScope(user, null);
    const body = await req.json();
    const parsed = createPositionSchema.parse(body);

    const created = await createSdmPosition({
      name: parsed.name,
      description: parsed.description,
      sortOrder: parsed.sort_order,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return apiError("CONFLICT", "Nama jabatan sudah ada.", 409);
    }
    console.error("api/sdm/positions POST error:", err);
    return handleApiError(err, "Gagal menambah jabatan SDM.");
  }
}
