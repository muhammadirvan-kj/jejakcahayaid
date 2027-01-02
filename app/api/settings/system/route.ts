import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { isNationalAdmin } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import {
  getAutoVerifyNewLocations,
  setSystemSetting,
} from "@/db/queries/settings";

export const dynamic = "force-dynamic";

const patchSystemSettingsSchema = z.object({
  auto_verify_new_locations: z.boolean(),
});

export async function GET() {
  try {
    await getCurrentUser();
    const autoVerify = await getAutoVerifyNewLocations();
    return NextResponse.json({
      auto_verify_new_locations: autoVerify,
    });
  } catch (err) {
    console.error("api/settings/system GET error:", err);
    return handleApiError(err, "Gagal memuat konfigurasi sistem.");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!isNationalAdmin(user)) {
      return apiError(
        "FORBIDDEN",
        "Hanya Superadmin / Admin Nasional yang dapat mengubah konfigurasi sistem.",
        403
      );
    }
    const body = await req.json();
    const parsed = patchSystemSettingsSchema.parse(body);

    await setSystemSetting(
      "auto_verify_new_locations",
      parsed.auto_verify_new_locations,
      user.email
    );

    return NextResponse.json({
      updated: true,
      auto_verify_new_locations: parsed.auto_verify_new_locations,
    });
  } catch (err) {
    console.error("api/settings/system PATCH error:", err);
    return handleApiError(err, "Gagal menyimpan konfigurasi sistem.");
  }
}
