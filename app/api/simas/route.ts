import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";
import { listSimasMasjid } from "@/db/queries/simas";

export const dynamic = "force-dynamic";

const simasQuerySchema = z.object({
  q: z.string().trim().optional().default(""),
  provCode: z.string().trim().optional().default(""),
  kabCode: z.string().trim().optional().default(""),
  kecCode: z.string().trim().optional().default(""),
  coordQuality: z.string().trim().optional().default(""),
  limit: z.coerce.number().int().min(10).max(100).catch(25),
  offset: z.coerce.number().int().min(0).catch(0),
});

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const parsed = simasQuerySchema.parse({
      q: sp.get("q") ?? undefined,
      provCode: sp.get("prov_code") ?? undefined,
      kabCode: sp.get("kab_code") ?? undefined,
      kecCode: sp.get("kec_code") ?? undefined,
      coordQuality: sp.get("coord_quality") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      offset: sp.get("offset") ?? undefined,
    });

    const { data, total } = await listSimasMasjid(parsed);
    return NextResponse.json({
      data,
      total,
      limit: parsed.limit,
      offset: parsed.offset,
    });
  } catch (err) {
    console.error("api/simas error:", err);
    return handleApiError(err, "Gagal memuat data masjid SIMAS.");
  }
}
