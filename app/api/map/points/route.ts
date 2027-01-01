import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { resolveScopedRegionFilter } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { listMapPoints } from "@/db/queries/locations";

export const dynamic = "force-dynamic";

const mapPointsQuerySchema = z.object({
  type: z.string().trim().min(1).catch("mosque"),
  region: z.string().trim().optional().default(""),
  prov: z.string().trim().optional().default(""),
  q: z.string().trim().optional().default(""),
  status: z.string().trim().optional().default(""),
  marked: z.enum(["", "all", "marked", "unmarked"]).catch(""),
  mode: z.enum(["auto", "cluster", "points"]).catch("auto"),
  df: z.string().optional().default(""),
});

function parseDynamicFilters(
  raw: string
): Record<string, string | string[] | { min?: number; max?: number }> | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return undefined;
    }
    const out: Record<string, string | string[] | { min?: number; max?: number }> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (!/^[a-z][a-z0-9_]{1,79}$/.test(k)) continue;
      if (typeof v === "string" && v.trim()) {
        out[k] = v.trim();
      } else if (Array.isArray(v)) {
        const arr = v.map((x) => String(x).trim()).filter(Boolean);
        if (arr.length > 0) out[k] = arr;
      } else if (v && typeof v === "object") {
        const obj = v as { min?: unknown; max?: unknown };
        const min =
          obj.min !== undefined && obj.min !== "" ? Number(obj.min) : undefined;
        const max =
          obj.max !== undefined && obj.max !== "" ? Number(obj.max) : undefined;
        if (
          (min !== undefined && Number.isFinite(min)) ||
          (max !== undefined && Number.isFinite(max))
        ) {
          out[k] = {
            ...(min !== undefined && Number.isFinite(min) ? { min } : {}),
            ...(max !== undefined && Number.isFinite(max) ? { max } : {}),
          };
        }
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  } catch {
    return undefined;
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const parsed = mapPointsQuerySchema.parse({
      type: sp.get("type") || "mosque",
      region: sp.get("region") ?? undefined,
      prov: sp.get("prov") ?? undefined,
      q: sp.get("q") ?? undefined,
      status: sp.get("status") ?? undefined,
      marked: sp.get("marked") ?? undefined,
      mode: sp.get("mode") ?? undefined,
      df: sp.get("df") ?? undefined,
    });

    const requestedRegion = parsed.region || parsed.prov || undefined;
    const effectiveRegion = resolveScopedRegionFilter(user, requestedRegion);
    const dynamicFilters = parseDynamicFilters(parsed.df);

    const { renderMode, rows, clusters, summary, truncated } = await listMapPoints({
      type: parsed.type,
      region: effectiveRegion,
      q: parsed.q || undefined,
      status: parsed.status || undefined,
      marked: parsed.marked || undefined,
      mode: parsed.mode,
      dynamicFilters,
    });

    return NextResponse.json({
      renderMode,
      data: rows,
      clusters,
      count: rows.length,
      truncated,
      summary,
      type: parsed.type,
    });
  } catch (err) {
    console.error("api/map/points GET error:", err);
    return handleApiError(err, "Gagal memuat titik peta.");
  }
}
