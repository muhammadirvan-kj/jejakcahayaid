import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";
import { getOverviewStats } from "@/db/queries/stats";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getCurrentUser();
    const { stats, topProvinces } = await getOverviewStats();
    return NextResponse.json({ stats, topProvinces });
  } catch (err) {
    console.error("stats/overview error:", err);
    return handleApiError(err, "Gagal memuat ringkasan statistik.");
  }
}
