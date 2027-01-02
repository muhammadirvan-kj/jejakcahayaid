import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  assertRegionScope,
  resolveScopedRegionFilter,
} from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import { validateCoordinate } from "@/lib/geo";
import {
  createLocation,
  listLocations,
  type DynamicFieldFilterValue,
} from "@/db/queries/locations";
import { getAutoVerifyNewLocations } from "@/db/queries/settings";

export const dynamic = "force-dynamic";

const listLocationsQuerySchema = z.object({
  type: z.string().trim().optional().default(""),
  status: z.string().trim().optional().default(""),
  marked: z.enum(["", "all", "marked", "unmarked"]).catch(""),
  has_photo: z.enum(["", "true", "false"]).catch(""),
  has_contact: z.enum(["", "true", "false"]).catch(""),
  q: z.string().trim().optional().default(""),
  region: z.string().trim().optional().default(""),
  df: z.string().trim().optional().default(""),
  limit: z.coerce.number().int().min(10).max(100).catch(25),
  offset: z.coerce.number().int().min(0).catch(0),
});

function parseDynamicFilters(
  raw: string
): Record<string, DynamicFieldFilterValue> | undefined {
  if (!raw) return undefined;
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return undefined;
    const out: Record<string, DynamicFieldFilterValue> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === "string" && v.trim()) {
        out[k] = v.trim();
      } else if (Array.isArray(v)) {
        const arr = v.map((x) => String(x).trim()).filter(Boolean);
        if (arr.length > 0) out[k] = arr;
      } else if (v && typeof v === "object") {
        const rec = v as { min?: unknown; max?: unknown };
        const min =
          rec.min !== undefined && rec.min !== "" && Number.isFinite(Number(rec.min))
            ? Number(rec.min)
            : undefined;
        const max =
          rec.max !== undefined && rec.max !== "" && Number.isFinite(Number(rec.max))
            ? Number(rec.max)
            : undefined;
        if (min !== undefined || max !== undefined) {
          out[k] = { min, max };
        }
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  } catch {
    return undefined;
  }
}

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
  auto_verify: z.boolean().optional().default(false),
  dynamic_values: z.record(z.string(), z.unknown()).optional().default({}),
});

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const sp = req.nextUrl.searchParams;
    const parsed = listLocationsQuerySchema.parse({
      type: sp.get("type") ?? undefined,
      status: sp.get("status") ?? undefined,
      marked: sp.get("marked") ?? undefined,
      has_photo: sp.get("has_photo") ?? undefined,
      has_contact: sp.get("has_contact") ?? undefined,
      q: sp.get("q") ?? undefined,
      region: sp.get("region") ?? undefined,
      df: sp.get("df") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      offset: sp.get("offset") ?? undefined,
    });

    const scopedRegion = resolveScopedRegionFilter(user, parsed.region) ?? "";
    const dynamicFilters = parseDynamicFilters(parsed.df);
    const { data, total, summary } = await listLocations({
      type: parsed.type,
      status: parsed.status,
      marked: parsed.marked || undefined,
      hasPhoto:
        parsed.has_photo === "true"
          ? true
          : parsed.has_photo === "false"
            ? false
            : undefined,
      hasContact:
        parsed.has_contact === "true"
          ? true
          : parsed.has_contact === "false"
            ? false
            : undefined,
      q: parsed.q,
      region: scopedRegion,
      dynamicFilters,
      limit: parsed.limit,
      offset: parsed.offset,
    });

    return NextResponse.json({
      data,
      total,
      summary,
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

    const coordCheck = validateCoordinate(
      parsed.region_code,
      parsed.lat,
      parsed.lng
    );
    if (!coordCheck.valid) {
      return apiError(
        "VALIDATION_ERROR",
        coordCheck.reason || "Koordinat berada di luar batas wilayah provinsi.",
        400
      );
    }

    const systemAutoVerify = await getAutoVerifyNewLocations();
    const canAutoVerify =
      systemAutoVerify &&
      (user.role === "superadmin" ||
        user.role === "admin_nasional" ||
        user.role === "admin_provinsi" ||
        user.role === "admin_kabkota");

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
      autoVerify: canAutoVerify,
      dynamicValues: parsed.dynamic_values,
    });

    return NextResponse.json(
      { id: locationId, status: canAutoVerify ? "verified" : "pending" },
      { status: 201 }
    );
  } catch (err) {
    console.error("api/locations POST error:", err);
    return handleApiError(err, "Gagal menyimpan lokasi baru.");
  }
}
