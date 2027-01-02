import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  buildSessionCookieOptions,
  createSessionForUser,
  getCurrentUser,
  IMPERSONATOR_COOKIE_NAME,
  revokeSessionByToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { query } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/api-response";
import { ForbiddenError } from "@/lib/permissions";

export const dynamic = "force-dynamic";

const impersonateSchema = z.object({
  userId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).transform(Number),
});

export async function POST(req: NextRequest) {
  try {
    const actor = await getCurrentUser();
    const cookieStore = await cookies();
    const existingImpersonator =
      cookieStore.get(IMPERSONATOR_COOKIE_NAME)?.value ||
      cookieStore.get("jc_impersonator")?.value;

    if (existingImpersonator) {
      return apiError(
        "BAD_REQUEST",
        "Keluar dari mode impersonate terlebih dulu sebelum berpindah akun lain.",
        400
      );
    }

    const currentRawToken =
      cookieStore.get(SESSION_COOKIE_NAME)?.value ||
      cookieStore.get("jc_session")?.value;

    if (!currentRawToken) {
      return apiError("UNAUTHORIZED", "Sesi aktif tidak ditemukan.", 401);
    }

    const body = await req.json();
    const { userId } = impersonateSchema.parse(body);

    if (actor.id === userId) {
      return apiError("BAD_REQUEST", "Tidak dapat meng-impersonate akun sendiri.", 400);
    }

    const { rows } = await query<{
      id: string;
      email: string;
      name: string;
      role: string;
      region_code: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, name, role, region_code, is_active FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );
    const target = rows[0];
    if (!target) {
      return apiError("NOT_FOUND", "Akun target tidak ditemukan.", 404);
    }
    if (!target.is_active) {
      return apiError("BAD_REQUEST", "Akun target sedang nonaktif.", 400);
    }

    const isNational = actor.role === "superadmin" || actor.role === "admin_nasional";
    const isProv = actor.role === "admin_provinsi";

    if (isNational) {
      if (target.role !== "admin_provinsi" && target.role !== "admin_kabkota") {
        throw new ForbiddenError(
          "Akun nasional hanya dapat meng-impersonate Admin Provinsi atau Admin Kab/Kota."
        );
      }
    } else if (isProv) {
      if (
        target.role !== "admin_kabkota" ||
        !actor.region_code ||
        !target.region_code?.startsWith(`${actor.region_code}.`)
      ) {
        throw new ForbiddenError(
          "Admin Provinsi hanya dapat meng-impersonate Admin Kab/Kota di wilayah provinsinya sendiri."
        );
      }
    } else {
      throw new ForbiddenError("Role Anda tidak memiliki izin impersonate.");
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      null;
    const ua = req.headers.get("user-agent") || null;

    const targetToken = await createSessionForUser(Number(target.id), ip, ua);

    const res = NextResponse.json({
      ok: true,
      target: {
        id: Number(target.id),
        name: target.name,
        email: target.email,
        role: target.role,
        region_code: target.region_code,
      },
    });
    res.cookies.set(
      IMPERSONATOR_COOKIE_NAME,
      currentRawToken,
      buildSessionCookieOptions()
    );
    res.cookies.set(
      SESSION_COOKIE_NAME,
      targetToken,
      buildSessionCookieOptions()
    );
    return res;
  } catch (err) {
    console.error("api/auth/impersonate POST error:", err);
    return handleApiError(err, "Gagal masuk sebagai akun target.");
  }
}

export async function DELETE() {
  try {
    const cookieStore = await cookies();
    const impersonatorRawToken =
      cookieStore.get(IMPERSONATOR_COOKIE_NAME)?.value ||
      cookieStore.get("jc_impersonator")?.value;
    const currentRawToken =
      cookieStore.get(SESSION_COOKIE_NAME)?.value ||
      cookieStore.get("jc_session")?.value;

    if (!impersonatorRawToken) {
      return apiError("BAD_REQUEST", "Anda tidak sedang dalam mode impersonate.", 400);
    }

    if (currentRawToken && currentRawToken !== impersonatorRawToken) {
      await revokeSessionByToken(currentRawToken).catch(() => {});
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set(
      SESSION_COOKIE_NAME,
      impersonatorRawToken,
      buildSessionCookieOptions()
    );
    res.cookies.set(IMPERSONATOR_COOKIE_NAME, "", buildSessionCookieOptions(0));
    if (IMPERSONATOR_COOKIE_NAME !== "jc_impersonator") {
      res.cookies.set("jc_impersonator", "", buildSessionCookieOptions(0));
    }
    return res;
  } catch (err) {
    console.error("api/auth/impersonate DELETE error:", err);
    return handleApiError(err, "Gagal kembali ke akun asli.");
  }
}
