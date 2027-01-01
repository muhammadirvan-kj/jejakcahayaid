import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { generateOtpCode, hashOtpCode, sendOtpEmail } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";

export const dynamic = "force-dynamic";

const requestOtpSchema = z.object({
  email: z.string().trim().email("Format email tidak valid.").toLowerCase(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email } = requestOtpSchema.parse(body);

    const userRes = await query<{ id: string; email: string; is_active: boolean }>(
      `SELECT id, email, is_active FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );

    const user = userRes.rows[0];
    if (!user || !user.is_active) {
      // Sesuai ADR-0003: respons tetap ok:true agar tidak membocorkan keberadaan akun
      return NextResponse.json({ ok: true });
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
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;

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
