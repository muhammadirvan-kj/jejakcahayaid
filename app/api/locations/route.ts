import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import { createLocation, listLocations } from "@/db/queries/locations";

export const dynamic = "force-dynamic";

const listLocationsQuerySchema = z.object({
  type: z.string().trim().optional().default(""),
  status: z.string().trim().optional().default(""),
  q: z.string().trim().optional().default(""),
  limit: z.coerce.number().int().min(10).max(100).catch(25),
  offset: z.coerce.number().int().min(0).catch(0),
});

const optionalCoord = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === "" || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  });

const createLocationSchema = z.object({
  type: z
    .enum(["mosque", "school", "pesantren", "university", "business", "ngo"])
    .default("mosque"),
  name: z.string().trim().min(1, "Nama lokasi wajib diisi."),
  region_code: z.string().trim().min(1, "Wilayah wajib diisi."),
  address: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  lat: optionalCoord,
  lng: optionalCoord,
  phone: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  description: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  dynamic_values: z.record(z.string(), z.unknown()).optional().default({}),
});

export async function GET(req: NextRequest) {
  try {
    await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const parsed = listLocationsQuerySchema.parse({
      type: sp.get("type") ?? undefined,
      status: sp.get("status") ?? undefined,
      q: sp.get("q") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      offset: sp.get("offset") ?? undefined,
    });

    const { data, total } = await listLocations(parsed);

    return NextResponse.json({
      data,
      total,
      limit: parsed.limit,
      offset: parsed.offset,
    });
  } catch (err) {
    console.error("api/locations GET error:", err);
    return handleApiError(err, "Gagal memuat lokasi.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();
    const parsed = createLocationSchema.parse(body);

    assertRegionScope(user, parsed.region_code);

    const locationId = await createLocation({
      regionCode: parsed.region_code,
      type: parsed.type,
      name: parsed.name,
      address: parsed.address,
      lat: parsed.lat,
      lng: parsed.lng,
      phone: parsed.phone,
      description: parsed.description,
      userEmail: user.email,
      dynamicValues: parsed.dynamic_values,
    });

    return NextResponse.json({ id: locationId }, { status: 201 });
  } catch (err) {
    console.error("api/locations POST error:", err);
    return handleApiError(err, "Gagal menyimpan lokasi baru.");
  }
}
