import "server-only";
import { query } from "@/lib/db";

export async function listOkrData() {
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

  return {
    periods: periods.rows,
    objectives: objectives.rows,
    keyResults: krs.rows,
  };
}

export async function createObjective(input: {
  periodId: string;
  regionLevel: string;
  title: string;
  description: string | null;
  weight: number;
}) {
  const { rows } = await query(
    `INSERT INTO okr_objectives (period_id, region_level, title, description, weight, status)
     VALUES ($1, $2, $3, $4, $5, 'active')
     RETURNING id, period_id, region_level, title, description, weight, status`,
    [
      input.periodId,
      input.regionLevel,
      input.title,
      input.description,
      input.weight,
    ]
  );
  return rows[0];
}

export async function createKeyResult(input: {
  objectiveId: string;
  title: string;
  unit: string;
  dataSource: string;
  fieldId: string | null;
  target: number;
  weight: number;
}) {
  const { rows } = await query(
    `INSERT INTO okr_key_results
       (objective_id, title, measure_type, unit, data_source, field_id, baseline, target, direction, weight)
     VALUES ($1, $2, 'count', $3, $4, $5, 0, $6, 'increase', $7)
     RETURNING id, objective_id, title, unit, data_source, field_id, target, weight`,
    [
      input.objectiveId,
      input.title,
      input.unit,
      input.dataSource,
      input.fieldId,
      input.target,
      input.weight,
    ]
  );
  return rows[0];
}

export async function updateObjective(
  id: string,
  input: {
    title?: string | null;
    description?: string | null;
    weight?: number | null;
  }
) {
  const { rows } = await query(
    `UPDATE okr_objectives
     SET title = COALESCE($1, title),
         description = COALESCE($2, description),
         weight = COALESCE($3, weight),
         updated_at = NOW()
     WHERE id = $4
     RETURNING id, title, description, weight, status`,
    [
      input.title ?? null,
      input.description !== undefined ? input.description : null,
      input.weight ?? null,
      id,
    ]
  );
  return rows[0] ?? null;
}

export async function updateKeyResult(
  id: string,
  input: {
    title?: string | null;
    target?: number | null;
    unit?: string | null;
    weight?: number | null;
  }
) {
  const { rows } = await query(
    `UPDATE okr_key_results
     SET title = COALESCE($1, title),
         target = COALESCE($2, target),
         unit = COALESCE($3, unit),
         weight = COALESCE($4, weight),
         updated_at = NOW()
     WHERE id = $5
     RETURNING id, title, target, unit, weight`,
    [
      input.title ?? null,
      input.target ?? null,
      input.unit ?? null,
      input.weight ?? null,
      id,
    ]
  );
  return rows[0] ?? null;
}

export async function deleteOkrItem(id: string, entity: "objective" | "kr") {
  const table = entity === "objective" ? "okr_objectives" : "okr_key_results";
  const { rows } = await query<{ id: string }>(
    `DELETE FROM ${table} WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows[0] ?? null;
}
