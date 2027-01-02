import "server-only";
import crypto from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { query } from "@/lib/db";
import { UnauthorizedError } from "@/lib/api-response";

export type UserRole =
  | "superadmin"
  | "admin_nasional"
  | "admin_provinsi"
  | "admin_kabkota"
  | "kontributor"
  | "viewer";

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  region_code: string | null;
}

export const SESSION_COOKIE_NAME =
  process.env.NODE_ENV === "production" ? "__Host-jc_session" : "jc_session";
export const IMPERSONATOR_COOKIE_NAME =
  process.env.NODE_ENV === "production"
    ? "__Host-jc_impersonator"
    : "jc_impersonator";
export const SESSION_MAX_AGE_SEC = 8 * 60 * 60; // 8 jam

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function hashOtpCode(email: string, code: string): string {
  const secret =
    process.env.OTP_SECRET ||
    process.env.RESEND_API_KEY ||
    "jejakcahaya-otp-fallback-secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase().trim()}:${code.trim()}`)
    .digest("hex");
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export async function createSessionForUser(
  userId: number,
  ipAddress: string | null,
  userAgent: string | null
): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_SEC * 1000);

  await query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, ip_address, user_agent, last_seen_at)
     VALUES ($1, $2, $3, $4::inet, $5, NOW())`,
    [userId, tokenHash, expiresAt.toISOString(), ipAddress, userAgent]
  );

  return rawToken;
}

export async function revokeSessionByToken(rawToken: string): Promise<void> {
  const tokenHash = hashSessionToken(rawToken);
  await query(
    `UPDATE sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash]
  );
}

export function buildSessionCookieOptions(maxAge = SESSION_MAX_AGE_SEC) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function sendOtpEmail(email: string, code: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY tidak diset; email OTP tidak dikirim.");
    return;
  }

  const domain = process.env.RESEND_EMAIL_DOMAIN || "jejakcahaya.id";
  const from = `Jejak Cahaya <noreply@${domain}>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: `Kode OTP Login Jejak Cahaya: ${code}`,
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#0f172a;">Kode Verifikasi Login</h2>
          <p style="margin:0 0 16px;color:#475569;font-size:14px;">
            Gunakan kode OTP berikut untuk masuk ke <strong>Jejak Cahaya (SPSN)</strong>. Kode berlaku selama <strong>10 menit</strong> dan hanya dapat dipakai sekali.
          </p>
          <div style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;background:#f0fdf4;color:#059669;border-radius:10px;border:1px solid #bbf7d0;">
            ${code}
          </div>
          <p style="margin:16px 0 0;color:#64748b;font-size:12px;">
            Jangan bagikan kode ini kepada siapa pun. Jika Anda tidak meminta login, abaikan email ini.
          </p>
        </div>
      `,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    console.error("Resend OTP email error:", res.status, errText);
    throw new Error("Gagal mengirim email OTP.");
  }
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  try {
    const cookieStore = await cookies();
    const rawToken =
      cookieStore.get(SESSION_COOKIE_NAME)?.value ||
      cookieStore.get("jc_session")?.value;

    if (!rawToken) return null;

    const tokenHash = hashSessionToken(rawToken);
    const { rows } = await query<{
      session_id: string;
      last_seen_at: string;
      id: string;
      email: string;
      name: string;
      role: UserRole;
      region_code: string | null;
    }>(
      `SELECT
         s.id AS session_id,
         s.last_seen_at,
         u.id,
         u.email,
         u.name,
         u.role,
         u.region_code
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
         AND u.is_active = true
       LIMIT 1`,
      [tokenHash]
    );

    const row = rows[0];
    if (!row) return null;

    // Throttled update last_seen_at (>= 5 menit)
    const lastSeen = new Date(row.last_seen_at).getTime();
    if (Date.now() - lastSeen > 5 * 60 * 1000) {
      void query(`UPDATE sessions SET last_seen_at = NOW() WHERE id = $1`, [
        row.session_id,
      ]).catch(() => {});
    }

    return {
      id: Number(row.id),
      email: row.email,
      name: row.name,
      role: row.role,
      region_code: row.region_code,
    };
  } catch {
    return null;
  }
});

export async function getCurrentUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new UnauthorizedError("Sesi tidak valid. Silakan login kembali.");
  }
  return user;
}
