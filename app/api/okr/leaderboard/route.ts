import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { getOkrLeaderboard } from "@/db/queries/okr";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const { searchParams } = new URL(req.url);
    const periodId = searchParams.get("period_id") || null;
    const objectiveId = searchParams.get("objective_id") || null;
    let parentCode = searchParams.get("parent_code")?.trim() || null;

    // Enforce region scope untuk admin_provinsi & admin_kabkota
    if (
      (user.role === "admin_provinsi" || user.role === "admin_kabkota") &&
      user.region_code
    ) {
      if (!parentCode) {
        parentCode = user.region_code;
      } else {
        assertRegionScope(user, parentCode);
      }
    }

    const data = await getOkrLeaderboard({
      periodId,
      objectiveId,
      parentRegionCode: parentCode,
    });

    const isNational =
      user.role === "superadmin" || user.role === "admin_nasional";
    const canEditTargets = isNational || user.role === "admin_provinsi";

    return NextResponse.json({
      ...data,
      user_scope: {
        role: user.role,
        region_code: user.region_code ?? null,
        can_manage_master: isNational,
        can_edit_targets: canEditTargets,
      },
    });
  } catch (err) {
    console.error("api/okr/leaderboard GET error:", err);
    return handleApiError(err, "Gagal memuat leaderboard OKR.");
  }
}
