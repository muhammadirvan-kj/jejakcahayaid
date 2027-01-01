import { NextRequest, NextResponse } from "next/server";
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
    console.error("api/okr GET error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data OKR." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await getCurrentUser();
    const body = await req.json();
    const entity = String(body.entity || "kr");

    if (entity === "objective") {
      const periodId = String(body.period_id || "").trim();
      const title = String(body.title || "").trim();
      const description = body.description ? String(body.description).trim() : null;
      const regionLevel = String(body.region_level || "provinsi").trim();
      const weight = Number(body.weight ?? 100);

      if (!periodId || !title) {
        return NextResponse.json(
          { error: "Periode dan judul Objective wajib diisi." },
          { status: 400 }
        );
      }

      const { rows } = await query(
        `INSERT INTO okr_objectives (period_id, region_level, title, description, weight, status)
         VALUES ($1, $2, $3, $4, $5, 'active')
         RETURNING id, period_id, region_level, title, description, weight, status`,
        [periodId, regionLevel, title, description, weight]
      );
      return NextResponse.json({ data: rows[0] }, { status: 201 });
    }

    // Default: Key Result
    const objectiveId = String(body.objective_id || "").trim();
    const title = String(body.title || "").trim();
    const unit = body.unit ? String(body.unit).trim() : "masjid";
    const target = Number(body.target ?? 100);
    const weight = Number(body.weight ?? 25);
    const dataSource = String(body.data_source || "dynamic_field").trim();
    const fieldId = body.field_id ? String(body.field_id).trim() : null;

    if (!objectiveId || !title) {
      return NextResponse.json(
        { error: "Objective dan judul Key Result wajib diisi." },
        { status: 400 }
      );
    }

    const { rows } = await query(
      `INSERT INTO okr_key_results
         (objective_id, title, measure_type, unit, data_source, field_id, baseline, target, direction, weight)
       VALUES ($1, $2, 'count', $3, $4, $5, 0, $6, 'increase', $7)
       RETURNING id, objective_id, title, unit, data_source, field_id, target, weight`,
      [objectiveId, title, unit, dataSource, fieldId, target, weight]
    );
    return NextResponse.json({ data: rows[0] }, { status: 201 });
  } catch (err) {
    console.error("api/okr POST error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan data OKR." },
      { status: 500 }
    );
  }
}
