import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertSuperAdmin, ForbiddenError } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import { createUser, listUsers } from "@/db/queries/users";

export const dynamic = "force-dynamic";

const listUsersQuerySchema = z.object({
  q: z.string().trim().optional().default(""),
  role: z.string().trim().optional().default(""),
  active: z.string().trim().optional().default(""),
  limit: z.coerce.number().int().min(10).max(100).catch(10),
  offset: z.coerce.number().int().min(0).catch(0),
});

const createUserSchema = z.object({
  name: z.string().trim().min(1, "Nama wajib diisi."),
  email: z.string().trim().email("Format email tidak valid.").toLowerCase(),
  role: z
    .enum([
      "superadmin",
      "admin_nasional",
      "admin_provinsi",
      "admin_kabkota",
      "kontributor",
      "viewer",
    ])
    .default("admin_kabkota"),
  region_code: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    assertSuperAdmin(user);
    const sp = req.nextUrl.searchParams;
    const parsed = listUsersQuerySchema.parse({
      q: sp.get("q") ?? undefined,
      role: sp.get("role") ?? undefined,
      active: sp.get("active") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      offset: sp.get("offset") ?? undefined,
    });

    const { data, total, counts } = await listUsers(parsed);
    return NextResponse.json({
      data,
      total,
      counts,
      limit: parsed.limit,
      offset: parsed.offset,
    });
  } catch (err) {
    console.error("api/users GET error:", err);
    return handleApiError(err, "Gagal memuat pengguna.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    assertSuperAdmin(user);
    const body = await req.json();
    const parsed = createUserSchema.parse(body);

    if (parsed.role === "superadmin" && user.role !== "superadmin") {
      throw new ForbiddenError(
        "Hanya Superadmin yang dapat membuat akun Superadmin."
      );
    }

    const created = await createUser({
      name: parsed.name,
      email: parsed.email,
      role: parsed.role,
      regionCode: parsed.region_code,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes("duplicate key")) {
      return apiError("CONFLICT", "Email sudah terdaftar.", 409);
    }
    return handleApiError(err, "Gagal menambah pengguna.");
  }
}
