import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { resolveScopedRegionFilter } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { getSimasMigrationProgress } from "@/db/queries/simas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const requestedRegion = req.nextUrl.searchParams.get("region") || undefined;
    const effectiveRegion = resolveScopedRegionFilter(user, requestedRegion);
    const progress = await getSimasMigrationProgress(effectiveRegion);
    return NextResponse.json({ data: progress });
  } catch (err) {
    console.error("api/simas/progress error:", err);
    return handleApiError(err, "Gagal memuat progress migrasi SIMAS.");
  }
}
