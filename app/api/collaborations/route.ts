import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  assertRegionScope,
  enforceAnalyticsRegionScope,
  ForbiddenError,
} from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import {
  createCollaboration,
  listCollaborations,
  type CollaborationLevel,
} from "@/db/queries/collaborations";

export const dynamic = "force-dynamic";

const listQuerySchema = z.object({
  q: z.string().trim().optional().default(""),
  category: z.string().trim().optional().default(""),
  level: z.string().trim().optional().default(""),
  provCode: z.string().trim().optional().default(""),
  kabCode: z.string().trim().optional().default(""),
  limit: z.coerce.number().int().min(10).max(100).catch(20),
  offset: z.coerce.number().int().min(0).catch(0),
});

export const collaborationPayloadSchema = z.object({
  institution_name: z.string().trim().min(1, "Nama lembaga wajib diisi."),
  category: z.enum(["KO", "WA", "MA"], {
    message: "Jenis lembaga wajib dipilih (KO / WA / MA).",
  }),
  level: z.enum(["nasional", "provinsi", "kabkota"], {
    message: "Level wajib dipilih (Nasional / Provinsi / Kota Kabupaten).",
  }),
  region_code: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  contact_name: z.string().trim().min(1, "Nama kontak wajib diisi."),
  contact_phone: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  notes: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export function resolveCollabScope(user: {
  role: string;
  region_code?: string | null;
}): {
  scopeRole: "national" | "provinsi" | "kabkota";
  scopeRegionCode: string | null;
} {
  if (user.role === "admin_provinsi" && user.region_code) {
    return { scopeRole: "provinsi", scopeRegionCode: user.region_code.slice(0, 2) };
  }
  if (user.role === "admin_kabkota" && user.region_code) {
    return { scopeRole: "kabkota", scopeRegionCode: user.region_code.slice(0, 5) };
  }
  return { scopeRole: "national", scopeRegionCode: null };
}

export function validateCollaborationHierarchy(
  user: Parameters<typeof assertRegionScope>[0],
  level: CollaborationLevel,
  regionCode: string | null
): string | null {
  if (level === "nasional") {
    if (user.role !== "superadmin" && user.role !== "admin_nasional") {
      throw new ForbiddenError(
        "Hanya Superadmin / Admin Nasional yang dapat mengelola data kolaborasi tingkat Nasional."
      );
    }
    return null;
  }

  if (level === "provinsi") {
    if (user.role === "admin_kabkota") {
      throw new ForbiddenError(
        "Admin Kab/Kota hanya dapat mengelola data kolaborasi tingkat Kota/Kabupaten."
      );
    }
    if (!regionCode || regionCode.length !== 2) {
      throw new Error("Provinsi wajib dipilih untuk level Provinsi.");
    }
    assertRegionScope(user, regionCode);
    return regionCode;
  }

  // kabkota
  if (!regionCode || regionCode.length < 5) {
    throw new Error("Kota/Kabupaten wajib dipilih untuk level Kota/Kabupaten.");
  }
  const normalizedKab = regionCode.slice(0, 5);
  assertRegionScope(user, normalizedKab);
  return normalizedKab;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const parsed = listQuerySchema.parse({
      q: sp.get("q") ?? undefined,
      category: sp.get("category") ?? undefined,
      level: sp.get("level") ?? undefined,
      provCode: sp.get("prov_code") ?? undefined,
      kabCode: sp.get("kab_code") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      offset: sp.get("offset") ?? undefined,
    });

    const scope = resolveCollabScope(user);
    const scoped = enforceAnalyticsRegionScope(user, {
      prov: parsed.provCode || undefined,
      kab: parsed.kabCode || undefined,
    });

    const result = await listCollaborations({
      q: parsed.q || undefined,
      category: parsed.category || undefined,
      level: parsed.level || undefined,
      provCode: scoped.prov ?? "",
      kabCode: scoped.kab ?? "",
      scopeRole: scope.scopeRole,
      scopeRegionCode: scope.scopeRegionCode,
      limit: parsed.limit,
      offset: parsed.offset,
    });

    return NextResponse.json({
      ...result,
      limit: parsed.limit,
      offset: parsed.offset,
    });
  } catch (err) {
    console.error("api/collaborations GET error:", err);
    return handleApiError(err, "Gagal memuat data kolaborasi.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const parsed = collaborationPayloadSchema.parse(body);

    const normalizedRegion = validateCollaborationHierarchy(
      user,
      parsed.level,
      parsed.region_code
    );

    const created = await createCollaboration({
      institutionName: parsed.institution_name,
      category: parsed.category,
      level: parsed.level,
      regionCode: normalizedRegion,
      contactName: parsed.contact_name,
      contactPhone: parsed.contact_phone,
      notes: parsed.notes,
      userEmail: user.email,
    });

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error("api/collaborations POST error:", err);
    return handleApiError(err, "Gagal menyimpan data kolaborasi.");
  }
}
