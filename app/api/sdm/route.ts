import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  assertRegionScope,
  enforceAnalyticsRegionScope,
} from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { createRegionalSdm, listRegionalSdm } from "@/db/queries/sdm";

export const dynamic = "force-dynamic";

const listSdmQuerySchema = z.object({
  q: z.string().trim().optional().default(""),
  provCode: z.string().trim().optional().default(""),
  kabCode: z.string().trim().optional().default(""),
  positionId: z.string().trim().optional().default(""),
  gender: z.string().trim().optional().default(""),
  limit: z.coerce.number().int().min(10).max(100).catch(10),
  offset: z.coerce.number().int().min(0).catch(0),
});

const createSdmSchema = z.object({
  region_code: z.string().trim().min(1, "Wilayah wajib dipilih."),
  full_name: z.string().trim().min(1, "Nama lengkap wajib diisi."),
  gender: z.enum(["L", "P"], { message: "Jenis kelamin wajib dipilih (L/P)." }),
  phone: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  position_id: z.coerce.string().trim().min(1, "Jabatan wajib dipilih."),
  notes: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const parsed = listSdmQuerySchema.parse({
      q: sp.get("q") ?? undefined,
      provCode: sp.get("prov_code") ?? undefined,
      kabCode: sp.get("kab_code") ?? undefined,
      positionId: sp.get("position_id") ?? undefined,
      gender: sp.get("gender") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      offset: sp.get("offset") ?? undefined,
    });

    const scoped = enforceAnalyticsRegionScope(user, {
      prov: parsed.provCode || undefined,
      kab: parsed.kabCode || undefined,
    });

    const result = await listRegionalSdm({
      ...parsed,
      provCode: scoped.prov ?? "",
      kabCode: scoped.kab ?? "",
    });
    return NextResponse.json({
      ...result,
      limit: parsed.limit,
      offset: parsed.offset,
    });
  } catch (err) {
    console.error("api/sdm GET error:", err);
    return handleApiError(err, "Gagal memuat data SDM wilayah.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const parsed = createSdmSchema.parse(body);

    assertRegionScope(user, parsed.region_code);

    const created = await createRegionalSdm({
      regionCode: parsed.region_code,
      fullName: parsed.full_name,
      gender: parsed.gender,
      phone: parsed.phone,
      positionId: parsed.position_id,
      notes: parsed.notes,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error("api/sdm POST error:", err);
    return handleApiError(err, "Gagal menyimpan data SDM.");
  }
}
