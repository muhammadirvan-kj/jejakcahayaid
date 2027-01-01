import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { query } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  buildSessionCookieOptions,
  createSessionForUser,
  hashOtpCode,
  type UserRole,
} from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

const verifyOtpSchema = z.object({
  email: z.string().trim().email("Format email tidak valid.").toLowerCase(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Kode OTP harus 6 digit angka."),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, code } = verifyOtpSchema.parse(body);

    const otpRes = await query<{
      otp_id: string;
      code_hash: string;
      attempts: number;
      user_id: string;
      email: string;
      name: string;
      role: UserRole;
      region_code: string | null;
      is_active: boolean;
    }>(
      `SELECT
         o.id AS otp_id,
         o.code_hash,
         o.attempts,
         u.id AS user_id,
         u.email,
         u.name,
         u.role,
         u.region_code,
         u.is_active
       FROM otp_codes o
       JOIN users u ON u.id = o.user_id
       WHERE LOWER(o.email) = $1
         AND o.consumed_at IS NULL
         AND o.invalidated_at IS NULL
         AND o.expires_at > NOW()
       ORDER BY o.created_at DESC
       LIMIT 1`,
      [email]
    );

    const row = otpRes.rows[0];
    if (!row || !row.is_active) {
      return apiError(
        "INVALID_OTP",
        "Kode OTP tidak valid atau sudah kedaluwarsa.",
        400
      );
    }

    if (row.attempts >= 5) {
      await query(
        `UPDATE otp_codes SET invalidated_at = NOW() WHERE id = $1`,
        [row.otp_id]
      );
      return apiError(
        "OTP_LOCKED",
        "Terlalu banyak percobaan salah. Silakan minta kode OTP baru.",
        429
      );
    }

    const expectedHash = hashOtpCode(email, code);
    const a = Buffer.from(row.code_hash, "utf8");
    const b = Buffer.from(expectedHash, "utf8");
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!match) {
      await query(
        `UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1`,
        [row.otp_id]
      );
      return apiError("INVALID_OTP", "Kode OTP salah. Silakan coba lagi.", 400);
    }

    // Tandai OTP terpakai & update last_login_at
    await Promise.all([
      query(`UPDATE otp_codes SET consumed_at = NOW() WHERE id = $1`, [
        row.otp_id,
      ]),
      query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [
        row.user_id,
      ]),
    ]);

    const rawIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const ip = /^[0-9a-fA-F:.]{3,45}$/.test(rawIp) ? rawIp : null;
    const ua = req.headers.get("user-agent") || null;
    const rawToken = await createSessionForUser(Number(row.user_id), ip, ua);

    const res = NextResponse.json({
      ok: true,
      user: {
        id: Number(row.user_id),
        email: row.email,
        name: row.name,
        role: row.role,
        region_code: row.region_code,
      },
    });

    res.cookies.set(
      SESSION_COOKIE_NAME,
      rawToken,
      buildSessionCookieOptions()
    );
    return res;
  } catch (err) {
    console.error("api/auth/verify POST error:", err);
    return handleApiError(err, "Gagal memverifikasi kode OTP.");
  }
}
