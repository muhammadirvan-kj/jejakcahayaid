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

export interface OkrKrSummary {
  id: string;
  objective_id: string;
  title: string;
  measure_type: string;
  unit: string | null;
  data_source: string;
  field_id: string | null;
  field_key: string | null;
  weight: number;
  global_target: number;
  parent_target: number | null;
  allocated_target: number;
  total_actual: number;
  pct: number | null;
}

export interface OkrRegionKrItem {
  kr_id: string;
  target: number;
  actual: number;
  pct: number | null;
}

export interface OkrLeaderboardRow {
  rank: number | null;
  region_code: string;
  region_name: string;
  region_level: number;
  region_type: string;
  has_children: boolean;
  weighted_score: number | null;
  status: "on_track" | "at_risk" | "off_track" | "no_target";
  total_target: number;
  total_actual: number;
  krs: OkrRegionKrItem[];
}

export interface OkrBreadcrumb {
  code: string | null;
  name: string;
  level: number;
}

function getChildLevelAndPrefixLen(parentCode: string | null): {
  childLevel: number;
  prefixLen: number;
} {
  if (!parentCode) return { childLevel: 1, prefixLen: 2 };
  const parts = parentCode.split(".");
  if (parts.length === 1) return { childLevel: 2, prefixLen: 5 };
  if (parts.length === 2) return { childLevel: 3, prefixLen: 8 };
  return { childLevel: 4, prefixLen: 13 };
}

export async function getOkrLeaderboard(params: {
  periodId?: string | null;
  objectiveId?: string | null;
  parentRegionCode?: string | null;
}) {
  const parentCode = params.parentRegionCode?.trim() || null;
  const { childLevel, prefixLen } = getChildLevelAndPrefixLen(parentCode);

  // 1. Breadcrumbs
  const breadcrumbs: OkrBreadcrumb[] = [{ code: null, name: "Nasional", level: 0 }];
  if (parentCode) {
    const parts = parentCode.split(".");
    const ancestorCodes: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      ancestorCodes.push(parts.slice(0, i + 1).join("."));
    }
    const { rows: ancRows } = await query<{
      code: string;
      name: string;
      level: number;
    }>(
      `SELECT code, name, level FROM regions WHERE code = ANY($1::text[]) ORDER BY level ASC`,
      [ancestorCodes]
    );
    for (const r of ancRows) {
      breadcrumbs.push({ code: r.code, name: r.name, level: Number(r.level) });
    }
  }

  // 2. Key Results
  const krConditions: string[] = [];
  const krParams: unknown[] = [];
  if (params.periodId) {
    krParams.push(params.periodId);
    krConditions.push(`o.period_id = $${krParams.length}`);
  }
  if (params.objectiveId) {
    krParams.push(params.objectiveId);
    krConditions.push(`kr.objective_id = $${krParams.length}`);
  }
  const krWhere = krConditions.length > 0 ? `WHERE ${krConditions.join(" AND ")}` : "";

  const { rows: krRows } = await query<{
    id: string;
    objective_id: string;
    title: string;
    measure_type: string;
    unit: string | null;
    data_source: string;
    field_id: string | null;
    field_key: string | null;
    target: string;
    weight: string;
  }>(
    `SELECT kr.id, kr.objective_id, kr.title, kr.measure_type, kr.unit,
            kr.data_source, kr.field_id, fd.key AS field_key, kr.target, kr.weight
     FROM okr_key_results kr
     JOIN okr_objectives o ON o.id = kr.objective_id
     LEFT JOIN field_definitions fd ON fd.id = kr.field_id
     ${krWhere}
     ORDER BY kr.sort_order ASC, kr.id ASC`,
    krParams
  );

  // 3. Child regions
  const { rows: childRegions } = await query<{
    code: string;
    name: string;
    level: number;
    type: string;
  }>(
    parentCode
      ? `SELECT code, name, level, type
         FROM regions
         WHERE level = $1 AND parent_code = $2 AND is_active = TRUE
         ORDER BY name ASC`
      : `SELECT code, name, level, type
         FROM regions
         WHERE level = $1 AND is_active = TRUE
         ORDER BY name ASC`,
    parentCode ? [childLevel, parentCode] : [childLevel]
  );

  const krIds = krRows.map((k) => k.id);
  const childCodes = childRegions.map((r) => r.code);

  // 4. Region targets (for child regions + parent region if any)
  const targetMap = new Map<string, number>(); // `${region_code}:${kr_id}` -> target
  const parentTargetMap = new Map<string, number>(); // `kr_id` -> parent target

  if (krIds.length > 0) {
    const targetCodes = parentCode ? [...childCodes, parentCode] : childCodes;
    if (targetCodes.length > 0) {
      const { rows: tRows } = await query<{
        key_result_id: string;
        region_code: string;
        target_value: string;
      }>(
        `SELECT key_result_id, region_code, target_value
         FROM okr_region_targets
         WHERE key_result_id = ANY($1::bigint[])
           AND region_code = ANY($2::text[])`,
        [krIds, targetCodes]
      );
      for (const tr of tRows) {
        const val = Number(tr.target_value) || 0;
        if (parentCode && tr.region_code === parentCode) {
          parentTargetMap.set(String(tr.key_result_id), val);
        } else {
          targetMap.set(`${tr.region_code}:${tr.key_result_id}`, val);
        }
      }
    }
  }

  // 5. Realisasi aktual dari location_field_values, locations, dan okr_progress
  const actualMap = new Map<string, number>(); // `${region_code}:${kr_id}` -> actual

  const dynamicFieldIds = Array.from(
    new Set(
      krRows
        .filter((k) => k.data_source === "dynamic_field" && k.field_id)
        .map((k) => k.field_id as string)
    )
  );

  if (dynamicFieldIds.length > 0 && childCodes.length > 0) {
    const likePattern = parentCode ? `${parentCode}.%` : null;
    const { rows: aggRows } = await query<{
      region_prefix: string;
      field_id: string;
      cnt: string;
      sum_val: string;
      avg_val: string;
    }>(
      likePattern
        ? `SELECT LEFT(l.region_code, $1) AS region_prefix,
                  lfv.field_id,
                  COUNT(DISTINCT l.id) AS cnt,
                  COALESCE(SUM(lfv.value_number), 0) AS sum_val,
                  COALESCE(AVG(lfv.value_number), 0) AS avg_val
           FROM location_field_values lfv
           JOIN locations l ON l.id = lfv.location_id
           WHERE lfv.field_id = ANY($2::bigint[])
             AND l.region_code LIKE $3
             AND (
               (lfv.value_text IS NOT NULL AND lfv.value_text <> '')
               OR lfv.value_number IS NOT NULL
               OR lfv.value_boolean IS NOT NULL
               OR lfv.value_date IS NOT NULL
               OR lfv.value_json IS NOT NULL
             )
           GROUP BY LEFT(l.region_code, $1), lfv.field_id`
        : `SELECT LEFT(l.region_code, $1) AS region_prefix,
                  lfv.field_id,
                  COUNT(DISTINCT l.id) AS cnt,
                  COALESCE(SUM(lfv.value_number), 0) AS sum_val,
                  COALESCE(AVG(lfv.value_number), 0) AS avg_val
           FROM location_field_values lfv
           JOIN locations l ON l.id = lfv.location_id
           WHERE lfv.field_id = ANY($2::bigint[])
             AND (
               (lfv.value_text IS NOT NULL AND lfv.value_text <> '')
               OR lfv.value_number IS NOT NULL
               OR lfv.value_boolean IS NOT NULL
               OR lfv.value_date IS NOT NULL
               OR lfv.value_json IS NOT NULL
             )
           GROUP BY LEFT(l.region_code, $1), lfv.field_id`,
      likePattern ? [prefixLen, dynamicFieldIds, likePattern] : [prefixLen, dynamicFieldIds]
    );

    const fieldAgg = new Map<string, { cnt: number; sum: number; avg: number }>();
    for (const row of aggRows) {
      fieldAgg.set(`${row.region_prefix}:${row.field_id}`, {
        cnt: Number(row.cnt) || 0,
        sum: Number(row.sum_val) || 0,
        avg: Number(row.avg_val) || 0,
      });
    }

    for (const kr of krRows) {
      if (kr.data_source !== "dynamic_field" || !kr.field_id) continue;
      for (const r of childRegions) {
        const stat = fieldAgg.get(`${r.code}:${kr.field_id}`);
        if (!stat) continue;
        const val =
          kr.measure_type === "sum" || kr.measure_type === "currency"
            ? stat.sum
            : kr.measure_type === "average" || kr.measure_type === "index"
              ? Math.round(stat.avg * 100) / 100
              : stat.cnt;
        actualMap.set(`${r.code}:${kr.id}`, val);
      }
    }
  }

  // Fallback untuk location_stat
  const locStatKrs = krRows.filter((k) => k.data_source === "location_stat");
  if (locStatKrs.length > 0 && childCodes.length > 0) {
    const likePattern = parentCode ? `${parentCode}.%` : null;
    const { rows: locRows } = await query<{ region_prefix: string; cnt: string }>(
      likePattern
        ? `SELECT LEFT(region_code, $1) AS region_prefix, COUNT(*) AS cnt
           FROM locations WHERE region_code LIKE $2 GROUP BY LEFT(region_code, $1)`
        : `SELECT LEFT(region_code, $1) AS region_prefix, COUNT(*) AS cnt
           FROM locations GROUP BY LEFT(region_code, $1)`,
      likePattern ? [prefixLen, likePattern] : [prefixLen]
    );
    for (const lr of locRows) {
      const val = Number(lr.cnt) || 0;
      for (const kr of locStatKrs) {
        actualMap.set(`${lr.region_prefix}:${kr.id}`, val);
      }
    }
  }

  // Fallback untuk manual (dari okr_progress)
  const manualKrIds = krRows
    .filter((k) => k.data_source === "manual")
    .map((k) => k.id);
  if (manualKrIds.length > 0 && childCodes.length > 0) {
    const { rows: progRows } = await query<{
      key_result_id: string;
      region_code: string;
      current_value: string;
    }>(
      `SELECT key_result_id, region_code, current_value
       FROM okr_progress
       WHERE key_result_id = ANY($1::bigint[]) AND region_code = ANY($2::text[])`,
      [manualKrIds, childCodes]
    );
    for (const pr of progRows) {
      actualMap.set(`${pr.region_code}:${pr.key_result_id}`, Number(pr.current_value) || 0);
    }
  }

  // 6. Susun baris leaderboard
  const rows: OkrLeaderboardRow[] = childRegions.map((reg) => {
    let weightedSum = 0;
    let weightTotal = 0;
    let totalTarget = 0;
    let totalActual = 0;

    const krs: OkrRegionKrItem[] = krRows.map((kr) => {
      const target = targetMap.get(`${reg.code}:${kr.id}`) ?? 0;
      const actual = actualMap.get(`${reg.code}:${kr.id}`) ?? 0;
      const pct = target > 0 ? Math.round((actual / target) * 1000) / 10 : null;

      totalTarget += target;
      totalActual += actual;

      if (pct !== null) {
        const w = Number(kr.weight) || 1;
        weightedSum += Math.min(Math.max(pct, 0), 100) * w;
        weightTotal += w;
      }

      return { kr_id: String(kr.id), target, actual, pct };
    });

    const weightedScore =
      weightTotal > 0 ? Math.round((weightedSum / weightTotal) * 10) / 10 : null;

    const status: OkrLeaderboardRow["status"] =
      weightedScore === null
        ? "no_target"
        : weightedScore >= 80
          ? "on_track"
          : weightedScore >= 40
            ? "at_risk"
            : "off_track";

    return {
      rank: null,
      region_code: reg.code,
      region_name: reg.name,
      region_level: Number(reg.level),
      region_type: reg.type,
      has_children: Number(reg.level) < 3,
      weighted_score: weightedScore,
      status,
      total_target: totalTarget,
      total_actual: totalActual,
      krs,
    };
  });

  // Sort leaderboard: skor tertimbang tertinggi, lalu aktual tertinggi, lalu nama
  rows.sort((a, b) => {
    if (a.weighted_score !== null && b.weighted_score !== null) {
      if (b.weighted_score !== a.weighted_score) return b.weighted_score - a.weighted_score;
    } else if (a.weighted_score !== null) {
      return -1;
    } else if (b.weighted_score !== null) {
      return 1;
    }
    if (b.total_actual !== a.total_actual) return b.total_actual - a.total_actual;
    return a.region_name.localeCompare(b.region_name, "id");
  });

  let rankCounter = 0;
  for (const row of rows) {
    if (row.weighted_score !== null) {
      rankCounter += 1;
      row.rank = rankCounter;
    }
  }

  // 7. Ringkasan per KR & KPI Scope Aktif
  let scopeWeightedSum = 0;
  let scopeWeightTotal = 0;

  const krSummaries: OkrKrSummary[] = krRows.map((kr) => {
    let allocated = 0;
    let totalActual = 0;
    for (const r of rows) {
      const item = r.krs.find((k) => k.kr_id === String(kr.id));
      if (item) {
        allocated += item.target;
        totalActual += item.actual;
      }
    }
    const parentTarget = parentCode ? (parentTargetMap.get(String(kr.id)) ?? null) : null;
    const effectiveTarget = parentTarget && parentTarget > 0 ? parentTarget : allocated > 0 ? allocated : Number(kr.target) || 0;
    const pct =
      effectiveTarget > 0 ? Math.round((totalActual / effectiveTarget) * 1000) / 10 : null;

    if (pct !== null) {
      const w = Number(kr.weight) || 1;
      scopeWeightedSum += Math.min(Math.max(pct, 0), 100) * w;
      scopeWeightTotal += w;
    }

    return {
      id: String(kr.id),
      objective_id: String(kr.objective_id),
      title: kr.title,
      measure_type: kr.measure_type,
      unit: kr.unit,
      data_source: kr.data_source,
      field_id: kr.field_id ? String(kr.field_id) : null,
      field_key: kr.field_key,
      weight: Number(kr.weight) || 0,
      global_target: Number(kr.target) || 0,
      parent_target: parentTarget,
      allocated_target: allocated,
      total_actual: totalActual,
      pct,
    };
  });

  const summary = {
    total_regions: rows.length,
    regions_with_target: rows.filter((r) => r.weighted_score !== null).length,
    on_track_count: rows.filter((r) => r.status === "on_track").length,
    at_risk_count: rows.filter((r) => r.status === "at_risk").length,
    off_track_count: rows.filter((r) => r.status === "off_track").length,
    no_target_count: rows.filter((r) => r.status === "no_target").length,
    overall_score:
      scopeWeightTotal > 0
        ? Math.round((scopeWeightedSum / scopeWeightTotal) * 10) / 10
        : null,
    child_level: childLevel,
  };

  return {
    parent_region_code: parentCode,
    breadcrumbs,
    summary,
    kr_summaries: krSummaries,
    rows,
  };
}

export async function upsertOkrRegionTargets(
  items: Array<{
    keyResultId: string;
    regionCode: string;
    targetValue: number;
    note?: string | null;
  }>,
  updatedBy: string | null
) {
  if (items.length === 0) return { updated: 0 };

  const krIds: string[] = [];
  const regionCodes: string[] = [];
  const targetValues: number[] = [];
  const notes: (string | null)[] = [];

  for (const item of items) {
    krIds.push(item.keyResultId);
    regionCodes.push(item.regionCode);
    targetValues.push(item.targetValue);
    notes.push(item.note ?? null);
  }

  const { rowCount } = await query(
    `INSERT INTO okr_region_targets (key_result_id, region_code, target_value, note, updated_by)
     SELECT * FROM UNNEST($1::bigint[], $2::text[], $3::numeric[], $4::text[]) AS t(kr_id, r_code, t_val, n)
     CROSS JOIN (SELECT $5::bigint AS upd_by) u
     ON CONFLICT (key_result_id, region_code)
     DO UPDATE SET
       target_value = EXCLUDED.target_value,
       note = COALESCE(EXCLUDED.note, okr_region_targets.note),
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [krIds, regionCodes, targetValues, notes, updatedBy]
  );

  return { updated: rowCount ?? items.length };
}
