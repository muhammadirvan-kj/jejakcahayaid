import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  buildSessionCookieOptions,
  createSessionForUser,
  type UserRole,
} from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

const ALLOWED_QA_EMAILS = new Set([
  "qa-superadmin@jejakcahaya.id",
  "qa-provinsi@jejakcahaya.id",
  "qa-kabkota@jejakcahaya.id",
]);

const qaSessionSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
});

/**
 * QA Auth Opsi 1 (Staging/Preview ONLY):
 * - Wajib MATI di production (VERCEL_ENV === 'production' -> 404).
 * - Hanya aktif bila ENABLE_QA_AUTH === 'true' + header x-qa-auth-secret cocok.
 * - Hanya mengizinkan 3 akun QA khusus.
 */
export async function POST(req: NextRequest) {
  if (
    process.env.VERCEL_ENV === "production" ||
    process.env.ENABLE_QA_AUTH !== "true"
  ) {
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  }

  const expectedSecret = process.env.QA_AUTH_SECRET;
  const providedSecret = req.headers.get("x-qa-auth-secret");
  if (!expectedSecret || !providedSecret || providedSecret !== expectedSecret) {
    return apiError("FORBIDDEN", "Invalid QA auth secret.", 403);
  }

  try {
    const body = await req.json();
    const { email } = qaSessionSchema.parse(body);

    if (!ALLOWED_QA_EMAILS.has(email)) {
      return apiError("FORBIDDEN", "Akun tidak termasuk akun QA.", 403);
    }

    const userRes = await query<{
      id: string;
      email: string;
      name: string;
      role: UserRole;
      region_code: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, name, role, region_code, is_active
       FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );

    const user = userRes.rows[0];
    if (!user || !user.is_active) {
      return apiError("NOT_FOUND", "Akun QA tidak ditemukan.", 404);
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
    const ua = req.headers.get("user-agent") || null;
    const rawToken = await createSessionForUser(Number(user.id), ip, ua);

    const res = NextResponse.json({
      ok: true,
      user: {
        id: Number(user.id),
        email: user.email,
        name: user.name,
        role: user.role,
        region_code: user.region_code,
      },
    });
    res.cookies.set(
      SESSION_COOKIE_NAME,
      rawToken,
      buildSessionCookieOptions()
    );
    return res;
  } catch (err) {
    console.error("api/auth/qa-session POST error:", err);
    return handleApiError(err, "Gagal membuat sesi QA.");
  }
}
