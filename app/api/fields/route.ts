import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import {
  createFieldDefinition,
  listFieldDefinitions,
} from "@/db/queries/fields";

export const dynamic = "force-dynamic";

const createFieldSchema = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/[^a-z0-9_]/g, "_"))
    .refine((v) => /^[a-z][a-z0-9_]{1,79}$/.test(v), {
      message:
        "Key harus diawali huruf kecil (a-z), hanya a-z/0-9/_ (2-80 karakter).",
    }),
  label: z.string().trim().min(1, "Label wajib diisi."),
  field_type: z.string().trim().default("text"),
  description: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  is_required: z.boolean().optional().default(false),
  group_label: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : "Umum")),
  applies_to: z
    .array(z.string())
    .optional()
    .transform((v) =>
      v && v.length > 0
        ? v
        : ["mosque", "school", "pesantren", "university", "business", "ngo"]
    ),
  options: z
    .union([
      z.array(z.union([z.string(), z.object({ value: z.string(), label: z.string() })])),
      z.string(),
      z.null(),
    ])
    .optional(),
  validation: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function GET() {
  try {
    await getCurrentUser();
    const rows = await listFieldDefinitions();
    return NextResponse.json({ data: rows });
  } catch (err) {
    console.error("api/fields GET error:", err);
    return handleApiError(err, "Gagal memuat definisi field dinamis.");
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    assertRegionScope(user, null);
    const body = await req.json();
    const parsed = createFieldSchema.parse(body);

    const needsOptions =
      parsed.field_type === "select" || parsed.field_type === "multiselect";
    const options = needsOptions
      ? Array.isArray(parsed.options)
        ? parsed.options
        : String(parsed.options || "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
      : null;

    const created = await createFieldDefinition({
      key: parsed.key,
      label: parsed.label,
      description: parsed.description,
      fieldType: parsed.field_type,
      isRequired: parsed.is_required,
      appliesTo: parsed.applies_to,
      options,
      validation: parsed.validation ?? null,
      groupLabel: parsed.group_label,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === "23505") {
      return apiError("CONFLICT", "Key field sudah dipakai.", 409);
    }
    console.error("api/fields POST error:", err);
    return handleApiError(err, "Gagal menambah field dinamis.");
  }
}
