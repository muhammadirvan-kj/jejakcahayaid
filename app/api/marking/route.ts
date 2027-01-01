import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { resolveScopedRegionFilter } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { listMarkingTasks } from "@/db/queries/marking";

export const dynamic = "force-dynamic";

const markingQuerySchema = z.object({
  q: z.string().trim().optional().default(""),
  prov: z.string().trim().optional().default(""),
  markingStatus: z.string().trim().optional().default(""),
  levelFilter: z.string().trim().optional().default(""),
  limit: z.coerce.number().int().min(10).max(500).catch(10),
  offset: z.coerce.number().int().min(0).catch(0),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const parsed = markingQuerySchema.parse({
      q: sp.get("q") ?? undefined,
      prov: sp.get("prov") ?? undefined,
      markingStatus: sp.get("marking") ?? undefined,
      levelFilter: sp.get("level") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      offset: sp.get("offset") ?? undefined,
    });

    const scopedProv = resolveScopedRegionFilter(user, parsed.prov) ?? "";
    const result = await listMarkingTasks({
      ...parsed,
      prov: scopedProv,
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error("api/marking GET error:", err);
    return handleApiError(err, "Gagal memuat data tugas marking.");
  }
}
