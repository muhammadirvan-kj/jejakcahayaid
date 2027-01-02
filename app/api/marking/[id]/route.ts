import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { assertRegionScope } from "@/lib/permissions";
import { apiError, handleApiError } from "@/lib/api-response";
import { getLocationRegionCode } from "@/db/queries/locations";
import {
  getMarkingValues,
  revertMarkingValues,
  saveMarkingValues,
} from "@/db/queries/marking";
import { IPMI_WEIGHTS, calculateIpmiFromChecklist } from "@/lib/ipmi";

export const dynamic = "force-dynamic";

const saveMarkingSchema = z.object({
  values: z.record(z.string(), z.unknown()),
  ipmiChecklist: z.record(z.string(), z.boolean()).optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await getCurrentUser();
    const { id } = await context.params;
    const values = await getMarkingValues(id);
    return NextResponse.json({ values });
  } catch (err) {
    console.error("api/marking/[id] GET error:", err);
    return handleApiError(err, "Gagal memuat detail marking.");
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = saveMarkingSchema.parse(body);

    const regionCode = await getLocationRegionCode(id);
    if (!regionCode) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    assertRegionScope(user, regionCode);

    const values: Record<string, unknown> = { ...parsed.values };

    if (parsed.ipmiChecklist) {
      const calc = calculateIpmiFromChecklist(parsed.ipmiChecklist);
      for (const [dimKey, score] of Object.entries(calc.dimensionScores)) {
        values[dimKey] = score;
      }
      values.skor_ipmi_total = calc.totalScore;
      for (const [factKey, factVal] of Object.entries(calc.syncedFacts)) {
        values[factKey] = factVal;
      }
      values.ipmi_checklist = parsed.ipmiChecklist;
    } else {
      let weightedSum = 0;
      let hasIpmi = false;
      for (const [k, w] of Object.entries(IPMI_WEIGHTS)) {
        const raw = values[k];
        if (raw !== "" && raw !== null && raw !== undefined) {
          const num = Number(raw);
          if (Number.isFinite(num)) {
            weightedSum += num * w;
            hasIpmi = true;
          }
        }
      }
      if (hasIpmi) {
        values.skor_ipmi_total = Math.round(weightedSum * 10) / 10;
      }
    }

    const keys = Object.keys(values).filter(
      (k) => values[k] !== "" && values[k] !== null && values[k] !== undefined
    );
    if (keys.length === 0) {
      return apiError("VALIDATION_ERROR", "Belum ada nilai yang diisi.", 400);
    }

    await saveMarkingValues(id, values);

    return NextResponse.json({
      saved: true,
      skor_ipmi_total: values.skor_ipmi_total ?? null,
    });
  } catch (err) {
    console.error("api/marking/[id] POST error:", err);
    return handleApiError(err, "Gagal menyimpan marking.");
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const regionCode = await getLocationRegionCode(id);
    if (!regionCode) {
      return apiError("NOT_FOUND", "Lokasi tidak ditemukan.", 404);
    }
    assertRegionScope(user, regionCode);

    await revertMarkingValues(id);
    return NextResponse.json({ reverted: true });
  } catch (err) {
    console.error("api/marking/[id] DELETE error:", err);
    return handleApiError(err, "Gagal membatalkan status marking.");
  }
}
