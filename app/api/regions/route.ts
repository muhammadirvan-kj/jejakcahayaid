import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { listRegions } from "@/db/queries/regions";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const parent = req.nextUrl.searchParams.get("parent")?.trim() || null;
    const rows = await listRegions(parent);
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("api/regions error:", err);
    return handleApiError(err, "Gagal memuat data wilayah.");
  }
}
