import "server-only";
import { query } from "@/lib/db";

export interface ListMarkingParams {
  q?: string;
  prov?: string;
  markingStatus?: string;
  levelFilter?: string;
  limit: number;
  offset: number;
}

export async function listMarkingTasks(input: ListMarkingParams) {
  const where: string[] = [`l.type = 'mosque'`];
  const params: unknown[] = [];

  if (input.q) {
    params.push(`%${input.q}%`);
    where.push(
      `(l.name ILIKE $${params.length} OR l.address ILIKE $${params.length} OR r.name ILIKE $${params.length})`
    );
  }
  if (input.prov) {
    params.push(`${input.prov}%`);
    where.push(`l.region_code LIKE $${params.length}`);
  }
  if (input.markingStatus === "marked") {
    where.push(`(lvl.value_text IS NOT NULL OR ipmi.value_number IS NOT NULL)`);
  } else if (input.markingStatus === "unmarked") {
    where.push(`(lvl.value_text IS NULL AND ipmi.value_number IS NULL)`);
  }
  if (input.levelFilter) {
    params.push(input.levelFilter);
    where.push(`lvl.value_text = $${params.length}`);
  }

  const whereSql = `WHERE ${where.join(" AND ")}`;

  const baseJoin = `
    FROM locations l
    LEFT JOIN regions r ON r.code = l.region_code
    LEFT JOIN regions prov_r ON prov_r.code = LEFT(l.region_code, 2) AND prov_r.level = 1
    LEFT JOIN field_definitions fd_lvl ON fd_lvl.key = 'level_masjid'
    LEFT JOIN location_field_values lvl ON lvl.location_id = l.id AND lvl.field_id = fd_lvl.id
    LEFT JOIN field_definitions fd_ipmi ON fd_ipmi.key = 'skor_ipmi_total'
    LEFT JOIN location_field_values ipmi ON ipmi.location_id = l.id AND ipmi.field_id = fd_ipmi.id
  `;

  const [rowsRes, countRes, summaryRes, leaderboardRes] = await Promise.all([
    query(
      `SELECT l.id, l.name, l.address, l.region_code,
              r.name AS region_name, prov_r.name AS prov_name,
              l.lat::float8 AS lat, l.lng::float8 AS lng,
              l.status, lvl.value_text AS level_masjid,
              ipmi.value_number::float8 AS skor_ipmi_total
       ${baseJoin}
       ${whereSql}
       ORDER BY (lvl.value_text IS NULL) DESC, l.id ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, input.limit, input.offset]
    ),
    query<{ total: number }>(
      `SELECT count(*)::int AS total ${baseJoin} ${whereSql}`,
      params
    ),
    query<{
      total_locations: number;
      marked_level: number;
      level_1_plus: number;
      marked_ipmi: number;
    }>(
      `SELECT
         count(*)::int AS total_locations,
         count(*) FILTER (WHERE lvl.value_text IS NOT NULL)::int AS marked_level,
         count(*) FILTER (WHERE lvl.value_text IS NOT NULL AND lvl.value_text <> 'Level 0')::int AS level_1_plus,
         count(*) FILTER (WHERE ipmi.value_number IS NOT NULL)::int AS marked_ipmi
       ${baseJoin}
       WHERE l.type = 'mosque'`
    ),
    query<{
      prov_code: string;
      prov_name: string;
      total_masjid: number;
      marked_count: number;
      level_1_plus: number;
      avg_ipmi: number | null;
    }>(
      `SELECT
         LEFT(l.region_code, 2) AS prov_code,
         COALESCE(prov_r.name, LEFT(l.region_code, 2)) AS prov_name,
         count(*)::int AS total_masjid,
         count(*) FILTER (WHERE lvl.value_text IS NOT NULL OR ipmi.value_number IS NOT NULL)::int AS marked_count,
         count(*) FILTER (WHERE lvl.value_text IS NOT NULL AND lvl.value_text <> 'Level 0')::int AS level_1_plus,
         ROUND(AVG(ipmi.value_number)::numeric, 1)::float8 AS avg_ipmi
       ${baseJoin}
       WHERE l.type = 'mosque'
       GROUP BY LEFT(l.region_code, 2), prov_r.name
       ORDER BY marked_count DESC, total_masjid DESC
       LIMIT 20`
    ),
  ]);

  return {
    data: rowsRes.rows,
    total: countRes.rows[0]?.total ?? 0,
    summary: summaryRes.rows[0] ?? {
      total_locations: 0,
      marked_level: 0,
      level_1_plus: 0,
      marked_ipmi: 0,
    },
    leaderboard: leaderboardRes.rows,
  };
}

export async function getMarkingValues(locationId: string) {
  const { rows } = await query<{
    key: string;
    value_text: string | null;
    value_number: string | null;
    value_boolean: boolean | null;
    value_json: unknown;
  }>(
    `SELECT fd.key, lfv.value_text, lfv.value_number, lfv.value_boolean, lfv.value_json
     FROM location_field_values lfv
     JOIN field_definitions fd ON fd.id = lfv.field_id
     WHERE lfv.location_id = $1`,
    [locationId]
  );

  const values: Record<string, unknown> = {};
  for (const r of rows) {
    if (r.value_json !== null && r.value_json !== undefined) {
      values[r.key] = r.value_json;
    } else if (r.value_text !== null) {
      values[r.key] = r.value_text;
    } else if (r.value_number !== null) {
      values[r.key] = Number(r.value_number);
    } else if (r.value_boolean !== null) {
      values[r.key] = r.value_boolean;
    }
  }
  return values;
}

export async function saveMarkingValues(
  locationId: string,
  values: Record<string, unknown>
) {
  const keys = Object.keys(values).filter(
    (k) => values[k] !== "" && values[k] !== null && values[k] !== undefined
  );
  if (keys.length === 0) return;

  // Pastikan definisi field audit `ipmi_checklist` tersedia jika dikirim
  if (keys.includes("ipmi_checklist")) {
    await query(
      `INSERT INTO field_definitions (key, label, field_type, applies_to, is_active, group_label, options)
       VALUES ('ipmi_checklist', 'Audit Checklist Indikator IPMI', 'multiselect', ARRAY['mosque']::varchar(20)[], false, 'IPMI', '[]'::jsonb)
       ON CONFLICT (key) DO NOTHING`
    );
  }

  const fdRes = await query<{ id: string; key: string; field_type: string }>(
    `SELECT id, key, field_type FROM field_definitions WHERE key = ANY($1)`,
    [keys]
  );
  const fdMap = new Map(fdRes.rows.map((r) => [r.key, r]));

  for (const key of keys) {
    const fd = fdMap.get(key);
    if (!fd) continue;
    const val = values[key];

    if (key === "ipmi_checklist" || fd.field_type === "multiselect") {
      await query(
        `INSERT INTO location_field_values (location_id, field_id, value_json)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (location_id, field_id) DO UPDATE SET value_json = EXCLUDED.value_json`,
        [locationId, fd.id, JSON.stringify(val)]
      );
    } else if (fd.field_type === "number" || fd.field_type === "integer") {
      const num = Number(val);
      if (!Number.isFinite(num)) continue;
      await query(
        `INSERT INTO location_field_values (location_id, field_id, value_number)
         VALUES ($1, $2, $3)
         ON CONFLICT (location_id, field_id) DO UPDATE SET value_number = EXCLUDED.value_number`,
        [locationId, fd.id, num]
      );
    } else if (fd.field_type === "boolean") {
      const boolVal = val === true || val === "true";
      await query(
        `INSERT INTO location_field_values (location_id, field_id, value_boolean)
         VALUES ($1, $2, $3)
         ON CONFLICT (location_id, field_id) DO UPDATE SET value_boolean = EXCLUDED.value_boolean`,
        [locationId, fd.id, boolVal]
      );
    } else {
      await query(
        `INSERT INTO location_field_values (location_id, field_id, value_text)
         VALUES ($1, $2, $3)
         ON CONFLICT (location_id, field_id) DO UPDATE SET value_text = EXCLUDED.value_text`,
        [locationId, fd.id, String(val)]
      );
    }
  }
}

export async function revertMarkingValues(locationId: string) {
  const locRes = await query<{ type: string }>(
    `SELECT type FROM locations WHERE id = $1 LIMIT 1`,
    [locationId]
  );
  const locType = locRes.rows[0]?.type;
  if (!locType) return false;

  if (locType === "mosque") {
    await query(
      `DELETE FROM location_field_values lfv
       USING field_definitions fd
       WHERE lfv.field_id = fd.id
         AND lfv.location_id = $1
         AND (
           fd.key IN ('level_masjid', 'skor_ipmi_total', 'ipmi_checklist')
           OR fd.key LIKE 'ipmi_dim_%'
         )`,
      [locationId]
    );
  } else {
    await query(
      `DELETE FROM location_field_values WHERE location_id = $1`,
      [locationId]
    );
  }
  return true;
}
