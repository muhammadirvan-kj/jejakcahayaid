import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  buildSessionCookieOptions,
  revokeSessionByToken,
} from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const cookieStore = await cookies();
    const rawToken =
      cookieStore.get(SESSION_COOKIE_NAME)?.value ||
      cookieStore.get("jc_session")?.value;

    if (rawToken) {
      await revokeSessionByToken(rawToken);
    }
  } catch (err) {
    console.error("api/auth/logout POST error:", err);
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", buildSessionCookieOptions(0));
  return res;
}
