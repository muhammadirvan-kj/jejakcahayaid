import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { generateOtpCode, hashOtpCode, sendOtpEmail } from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

const requestOtpSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254, "Alamat email terlalu panjang.")
    .email("Format email tidak valid.")
    .toLowerCase(),
});

function sanitizeIp(raw: string | null): string | null {
  if (!raw) return null;
  const first = raw.split(",")[0]?.trim() || "";
  // Validasi sederhana IPv4 / IPv6 agar aman saat cast ::inet
  if (/^[0-9a-fA-F:.]{3,45}$/.test(first)) {
    return first;
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email } = requestOtpSchema.parse(body);

    const userRes = await query<{
      id: string;
      email: string;
      is_active: boolean;
    }>(
      `SELECT id, email, is_active FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );

    const user = userRes.rows[0];
    if (!user) {
      return apiError(
        "EMAIL_NOT_REGISTERED",
        "Email ini belum terdaftar di sistem Jejak Cahaya. Silakan hubungi Administrator untuk pendaftaran akun.",
        404
      );
    }

    if (!user.is_active) {
      return apiError(
        "ACCOUNT_INACTIVE",
        "Akun Anda sedang nonaktif. Silakan hubungi Administrator.",
        403
      );
    }

    // Rate limit: maksimal 5 permintaan OTP dalam 10 menit per user
    const rateRes = await query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM otp_codes
       WHERE user_id = $1 AND created_at > NOW() - INTERVAL '10 minutes'`,
      [user.id]
    );
    if (Number(rateRes.rows[0]?.cnt || 0) >= 5) {
      return apiError(
        "RATE_LIMITED",
        "Terlalu banyak permintaan kode OTP. Silakan tunggu beberapa menit lalu coba lagi.",
        429
      );
    }

    // Invalidasi OTP lama yang belum dipakai
    await query(
      `UPDATE otp_codes
       SET invalidated_at = NOW()
       WHERE user_id = $1 AND consumed_at IS NULL AND invalidated_at IS NULL`,
      [user.id]
    );

    const code = generateOtpCode();
    const codeHash = hashOtpCode(email, code);
    const ip = sanitizeIp(req.headers.get("x-forwarded-for"));

    await query(
      `INSERT INTO otp_codes (user_id, email, code_hash, expires_at, attempts, request_ip)
       VALUES ($1, $2, $3, NOW() + INTERVAL '10 minutes', 0, $4::inet)`,
      [user.id, email, codeHash, ip]
    );

    await sendOtpEmail(email, code);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("api/auth/otp POST error:", err);
    return handleApiError(err, "Gagal mengirim kode OTP.");
  }
}
