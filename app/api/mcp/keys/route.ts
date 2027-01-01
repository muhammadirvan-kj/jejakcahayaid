import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { ForbiddenError } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import {
  createMcpApiKey,
  listMcpApiKeys,
  listRecentMcpAuditLogs,
} from "@/db/queries/mcp";

export const dynamic = "force-dynamic";

const createKeySchema = z.object({
  partner_name: z
    .string()
    .trim()
    .min(2, "Nama partner minimal 2 karakter.")
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/, "Gunakan huruf, angka, garis bawah (_), atau strip (-)."),
  description: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  scopes: z
    .array(z.string().trim().min(1))
    .min(1)
    .default(["locations:read", "stats:read", "collaborations:read"]),
  region_scope: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  include_pii: z.boolean().optional().default(false),
});

function assertSuperadmin(role: string) {
  if (role !== "superadmin") {
    throw new ForbiddenError("Hanya Superadmin yang dapat mengelola akses MCP.");
  }
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    assertSuperadmin(user.role);
    const [keys, logs] = await Promise.all([
      listMcpApiKeys(),
      listRecentMcpAuditLogs(40),
    ]);
    return NextResponse.json({ keys, logs });
  } catch (err) {
    console.error("api/mcp/keys GET error:", err);
    return handleApiError(err, "Gagal memuat daftar akses MCP.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    assertSuperadmin(user.role);
    const body = await req.json();
    const parsed = createKeySchema.parse(body);

    const { record, rawKey } = await createMcpApiKey({
      partnerName: parsed.partner_name,
      description: parsed.description,
      scopes: parsed.scopes,
      regionScope: parsed.region_scope,
      includePii: parsed.include_pii,
      userEmail: user.email,
    });

    return NextResponse.json({ data: record, api_key: rawKey }, { status: 201 });
  } catch (err) {
    console.error("api/mcp/keys POST error:", err);
    return handleApiError(err, "Gagal membuat API key MCP.");
  }
}
