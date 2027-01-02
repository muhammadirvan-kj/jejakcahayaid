import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  getSessionUser,
  hashSessionToken,
  IMPERSONATOR_COOKIE_NAME,
} from "@/lib/auth";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }

  let region_name: string | null = null;
  let prov_name: string | null = null;

  if (user.region_code) {
    const provCode = user.region_code.split(".")[0];
    const { rows } = await query<{ code: string; name: string }>(
      `SELECT code, name FROM regions WHERE code = $1 OR code = $2`,
      [user.region_code, provCode]
    );
    for (const r of rows) {
      if (r.code === user.region_code) region_name = r.name;
      if (r.code === provCode) prov_name = r.name;
    }
  }

  let impersonator: {
    id: number;
    name: string;
    email: string;
    role: string;
  } | null = null;

  const cookieStore = await cookies();
  const impToken =
    cookieStore.get(IMPERSONATOR_COOKIE_NAME)?.value ||
    cookieStore.get("jc_impersonator")?.value;

  if (impToken) {
    const impHash = hashSessionToken(impToken);
    const { rows: impRows } = await query<{
      id: string;
      name: string;
      email: string;
      role: string;
    }>(
      `SELECT u.id, u.name, u.email, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.is_active = true
       LIMIT 1`,
      [impHash]
    );
    if (impRows[0]) {
      impersonator = {
        id: Number(impRows[0].id),
        name: impRows[0].name,
        email: impRows[0].email,
        role: impRows[0].role,
      };
    }
  }

  return NextResponse.json({
    user: {
      ...user,
      region_name,
      prov_name,
    },
    impersonator,
  });
}
