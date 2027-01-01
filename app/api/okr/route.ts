import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getCurrentUser();
    const [periods, objectives, krs] = await Promise.all([
      query(
        `SELECT id, year, quarter, label, starts_on, ends_on, status
         FROM okr_periods
         ORDER BY year DESC, quarter ASC NULLS FIRST`
      ),
      query(
        `SELECT id, period_id, region_level, region_code, title, description, weight, status
         FROM okr_objectives
         ORDER BY sort_order ASC, id ASC`
      ),
      query(
        `SELECT kr.id, kr.objective_id, kr.title, kr.measure_type, kr.unit,
                kr.data_source, kr.field_id, fd.key AS field_key, fd.label AS field_label,
                kr.baseline, kr.target, kr.direction, kr.weight
         FROM okr_key_results kr
         LEFT JOIN field_definitions fd ON fd.id = kr.field_id
         ORDER BY kr.id ASC`
      ),
    ]);

    return NextResponse.json({
      periods: periods.rows,
      objectives: objectives.rows,
      keyResults: krs.rows,
    });
  } catch (err) {
    console.error("api/okr error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data OKR." },
      { status: 500 }
    );
  }
}
