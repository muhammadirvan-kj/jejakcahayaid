import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { handleApiError } from "@/lib/api-response";
import {
  createKeyResult,
  createObjective,
  listOkrData,
} from "@/db/queries/okr";

export const dynamic = "force-dynamic";

const createObjectiveSchema = z.object({
  entity: z.literal("objective"),
  period_id: z.string().trim().min(1, "Periode wajib diisi."),
  title: z.string().trim().min(1, "Judul Objective wajib diisi."),
  description: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  region_level: z.string().trim().default("provinsi"),
  region_code: z.string().trim().nullable().optional(),
  weight: z.coerce.number().min(0).max(1000).default(100),
});

const createKeyResultSchema = z.object({
  entity: z.literal("kr").optional().default("kr"),
  objective_id: z.string().trim().min(1, "Objective wajib diisi."),
  title: z.string().trim().min(1, "Judul Key Result wajib diisi."),
  unit: z.string().trim().optional().default("masjid"),
  target: z.coerce.number().min(0).default(100),
  weight: z.coerce.number().min(0).max(1000).default(25),
  data_source: z.string().trim().default("dynamic_field"),
  field_id: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
});

export async function GET() {
  try {
    await getCurrentUser();
    const data = await listOkrData();
    return NextResponse.json(data);
  } catch (err) {
    console.error("api/okr GET error:", err);
    return handleApiError(err, "Gagal memuat data OKR.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();

    if (body?.entity === "objective") {
      const parsed = createObjectiveSchema.parse(body);
      assertRegionScope(user, parsed.region_code ?? null);
      const row = await createObjective({
        periodId: parsed.period_id,
        regionLevel: parsed.region_level,
        title: parsed.title,
        description: parsed.description,
        weight: parsed.weight,
      });
      return NextResponse.json({ data: row }, { status: 201 });
    }

    const parsed = createKeyResultSchema.parse(body);
    assertRegionScope(user, null);
    const row = await createKeyResult({
      objectiveId: parsed.objective_id,
      title: parsed.title,
      unit: parsed.unit || "masjid",
      dataSource: parsed.data_source,
      fieldId: parsed.field_id,
      target: parsed.target,
      weight: parsed.weight,
    });
    return NextResponse.json({ data: row }, { status: 201 });
  } catch (err) {
    console.error("api/okr POST error:", err);
    return handleApiError(err, "Gagal menyimpan data OKR.");
  }
}
