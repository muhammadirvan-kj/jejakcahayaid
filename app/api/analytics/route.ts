import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { enforceAnalyticsRegionScope } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { getAnalyticsData, type AnalyticsFilter } from "@/db/queries/analytics";

export const dynamic = "force-dynamic";

function parseFilter(sp: URLSearchParams): AnalyticsFilter {
  const ipmiMinRaw = sp.get("ipmiMin");
  const ipmiMaxRaw = sp.get("ipmiMax");
  return {
    type: sp.get("type") || "all",
    prov: sp.get("prov") || undefined,
    kab: sp.get("kab") || undefined,
    kec: sp.get("kec") || undefined,
    status: sp.get("status") || undefined,
    q: sp.get("q") || undefined,
    level: sp.get("level") || undefined,
    ipmiMin:
      ipmiMinRaw !== null && ipmiMinRaw !== "" && Number.isFinite(Number(ipmiMinRaw))
        ? Number(ipmiMinRaw)
        : undefined,
    ipmiMax:
      ipmiMaxRaw !== null && ipmiMaxRaw !== "" && Number.isFinite(Number(ipmiMaxRaw))
        ? Number(ipmiMaxRaw)
        : undefined,
  };
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const filter = parseFilter(req.nextUrl.searchParams);
    const scoped = enforceAnalyticsRegionScope(user, {
      prov: filter.prov,
      kab: filter.kab,
      kec: filter.kec,
    });
    const data = await getAnalyticsData({
      ...filter,
      prov: scoped.prov,
      kab: scoped.kab,
      kec: scoped.kec,
    });
    return NextResponse.json(data);
  } catch (err) {
    console.error("api/analytics GET error:", err);
    return handleApiError(err, "Gagal memuat data analitik.");
  }
}
