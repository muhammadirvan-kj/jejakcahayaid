import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-response";
import { getDeepDiveByProvince } from "@/db/queries/simas";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const provCode = req.nextUrl.searchParams.get("prov_code")?.trim() || null;
    const result = await getDeepDiveByProvince(provCode);
    return NextResponse.json(result);
  } catch (err) {
    console.error("api/deep-dive error:", err);
    return handleApiError(err, "Gagal memuat deep-dive wilayah.");
  }
}
