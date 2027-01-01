import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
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

  return NextResponse.json({
    user: {
      ...user,
      region_name,
      prov_name,
    },
  });
}
