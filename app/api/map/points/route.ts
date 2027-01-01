import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";
import { listMapPoints } from "@/db/queries/locations";

export const dynamic = "force-dynamic";

const mapPointsQuerySchema = z.object({
  type: z.string().trim().min(1).catch("mosque"),
  prov: z.string().trim().optional().default(""),
  limit: z.coerce.number().int().min(50).max(2000).catch(1000),
});

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const parsed = mapPointsQuerySchema.parse({
      type: sp.get("type") || "mosque",
      prov: sp.get("prov") ?? undefined,
      limit: sp.get("limit") ?? undefined,
    });

    const rows = await listMapPoints(parsed);
    return NextResponse.json({
      data: rows,
      count: rows.length,
      type: parsed.type,
    });
  } catch (err) {
    console.error("api/map/points GET error:", err);
    return handleApiError(err, "Gagal memuat titik peta.");
  }
}
