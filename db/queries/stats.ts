import "server-only";
import { query } from "@/lib/db";

export interface OverviewStats {
  regions: number;
  users: number;
  simas_total: number;
  simas_enriched: number;
  simas_ok_coords: number;
  simas_with_image: number;
  locations_total: number;
  field_definitions: number;
  okr_objectives: number;
}

export interface TopProvinceRow {
  prov_code: string;
  provinsi_raw: string;
  total: number;
  enriched: number;
}

const KEMENAG_FILTER = `type = 'mosque' AND source = 'kemenag_import'`;

export async function getOverviewStats(regionScope?: string): Promise<{
  stats: OverviewStats;
  topProvinces: TopProvinceRow[];
}> {
  const emptyStats: OverviewStats = {
    regions: 0,
    users: 0,
    simas_total: 0,
    simas_enriched: 0,
    simas_ok_coords: 0,
    simas_with_image: 0,
    locations_total: 0,
    field_definitions: 0,
    okr_objectives: 0,
  };

  if (regionScope) {
    const [countsRes, subRes] = await Promise.all([
      query<OverviewStats>(
        `SELECT
          (SELECT count(*)::int FROM regions WHERE code = $1 OR code LIKE $1 || '.%') AS regions,
          (SELECT count(*)::int FROM users WHERE is_active = true AND (region_code = $1 OR region_code LIKE $1 || '.%')) AS users,
          (SELECT count(*)::int FROM locations WHERE ${KEMENAG_FILTER} AND region_code LIKE $1 || '%') AS simas_total,
          (SELECT count(*)::int FROM locations WHERE ${KEMENAG_FILTER} AND region_code LIKE $1 || '%' AND geo_precision <> 'unknown') AS simas_enriched,
          (SELECT count(*)::int FROM locations WHERE ${KEMENAG_FILTER} AND region_code LIKE $1 || '%' AND geo_precision = 'exact') AS simas_ok_coords,
          (SELECT count(*)::int FROM locations WHERE ${KEMENAG_FILTER} AND region_code LIKE $1 || '%' AND has_photo = true) AS simas_with_image,
          (SELECT count(*)::int FROM locations WHERE region_code = $1 OR region_code LIKE $1 || '.%') AS locations_total,
          (SELECT count(*)::int FROM field_definitions WHERE is_active = true) AS field_definitions,
          (SELECT count(*)::int FROM okr_objectives) AS okr_objectives`,
        [regionScope]
      ),
      regionScope.includes(".")
        ? query<TopProvinceRow>(
            `SELECT substr(l.region_code, 1, 8) AS prov_code,
                    COALESCE(MAX(r.name), MAX(substr(l.region_code, 1, 8))) AS provinsi_raw,
                    count(*)::int AS total,
                    count(*) FILTER (WHERE l.geo_precision <> 'unknown')::int AS enriched
             FROM locations l
             LEFT JOIN regions r ON r.code = substr(l.region_code, 1, 8) AND r.level = 3
             WHERE l.type = 'mosque' AND l.source = 'kemenag_import'
               AND l.region_code LIKE $1 || '%'
             GROUP BY substr(l.region_code, 1, 8)
             ORDER BY total DESC
             LIMIT 10`,
            [regionScope]
          )
        : query<TopProvinceRow>(
            `SELECT substr(l.region_code, 1, 5) AS prov_code,
                    COALESCE(MAX(r.name), MAX(substr(l.region_code, 1, 5))) AS provinsi_raw,
                    count(*)::int AS total,
                    count(*) FILTER (WHERE l.geo_precision <> 'unknown')::int AS enriched
             FROM locations l
             LEFT JOIN regions r ON r.code = substr(l.region_code, 1, 5) AND r.level = 2
             WHERE l.type = 'mosque' AND l.source = 'kemenag_import'
               AND l.region_code LIKE $1 || '%'
             GROUP BY substr(l.region_code, 1, 5)
             ORDER BY total DESC
             LIMIT 10`,
            [regionScope]
          ),
    ]);

    return {
      stats: countsRes.rows[0] ?? emptyStats,
      topProvinces: subRes.rows,
    };
  }

  const [countsRes, provRes] = await Promise.all([
    query<OverviewStats>(`
      SELECT
        (SELECT count(*)::int FROM regions) AS regions,
        (SELECT count(*)::int FROM users WHERE is_active = true) AS users,
        (SELECT count(*)::int FROM locations WHERE ${KEMENAG_FILTER}) AS simas_total,
        (SELECT count(*)::int FROM locations WHERE ${KEMENAG_FILTER} AND geo_precision <> 'unknown') AS simas_enriched,
        (SELECT count(*)::int FROM locations WHERE ${KEMENAG_FILTER} AND geo_precision = 'exact') AS simas_ok_coords,
        (SELECT count(*)::int FROM locations WHERE ${KEMENAG_FILTER} AND has_photo = true) AS simas_with_image,
        (SELECT count(*)::int FROM locations) AS locations_total,
        (SELECT count(*)::int FROM field_definitions WHERE is_active = true) AS field_definitions,
        (SELECT count(*)::int FROM okr_objectives) AS okr_objectives
    `),
    query<TopProvinceRow>(`
      SELECT substr(l.region_code, 1, 2) AS prov_code,
             COALESCE(MAX(r.name), MAX(substr(l.region_code, 1, 2))) AS provinsi_raw,
             count(*)::int AS total,
             count(*) FILTER (WHERE l.geo_precision <> 'unknown')::int AS enriched
      FROM locations l
      LEFT JOIN regions r ON r.code = substr(l.region_code, 1, 2) AND r.level = 1
      WHERE l.type = 'mosque' AND l.source = 'kemenag_import'
      GROUP BY substr(l.region_code, 1, 2)
      ORDER BY total DESC
      LIMIT 10
    `),
  ]);

  return {
    stats: countsRes.rows[0] ?? emptyStats,
    topProvinces: provRes.rows,
  };
}

export async function getSimasCoordSummary() {
  const res = await query<{
    total: number;
    ok: number;
    duplicate: number;
    out_of_bounds: number;
    missing: number;
  }>(`
    SELECT
      count(*)::int AS total,
      count(*) FILTER (WHERE geo_precision = 'exact' AND lat IS NOT NULL AND lng IS NOT NULL)::int AS ok,
      0::int AS duplicate,
      0::int AS out_of_bounds,
      count(*) FILTER (WHERE NOT (geo_precision = 'exact' AND lat IS NOT NULL AND lng IS NOT NULL))::int AS missing
    FROM locations
    WHERE ${KEMENAG_FILTER}
  `);
  return (
    res.rows[0] ?? {
      total: 0,
      ok: 0,
      duplicate: 0,
      out_of_bounds: 0,
      missing: 0,
    }
  );
}

export async function getLocationPrecisionSummary(
  type: string,
  regionScope?: string
) {
  const res = regionScope
    ? await query<{
        total: number;
        exact: number;
        kecamatan: number;
        unknown: number;
      }>(
        `SELECT
           count(*)::int AS total,
           count(*) FILTER (WHERE geo_precision = 'exact')::int AS exact,
           count(*) FILTER (WHERE geo_precision = 'kecamatan')::int AS kecamatan,
           count(*) FILTER (WHERE geo_precision = 'unknown')::int AS unknown
         FROM locations
         WHERE type = $1
           AND (region_code = $2 OR region_code LIKE $2 || '.%')`,
        [type, regionScope]
      )
    : await query<{
        total: number;
        exact: number;
        kecamatan: number;
        unknown: number;
      }>(
        `SELECT
           count(*)::int AS total,
           count(*) FILTER (WHERE geo_precision = 'exact')::int AS exact,
           count(*) FILTER (WHERE geo_precision = 'kecamatan')::int AS kecamatan,
           count(*) FILTER (WHERE geo_precision = 'unknown')::int AS unknown
         FROM locations
         WHERE type = $1`,
        [type]
      );
  return res.rows[0] ?? { total: 0, exact: 0, kecamatan: 0, unknown: 0 };
}

export async function getAnalitikChartsData() {
  const [pRes, tRes, cRes, lRes] = await Promise.all([
    query<{ name: string; total: number; coord_ok: number }>(`
      SELECT COALESCE(r.name, substr(l.region_code, 1, 2), 'Lainnya') AS name,
             count(*)::int AS total,
             count(*) FILTER (WHERE l.geo_precision = 'exact')::int AS coord_ok
      FROM locations l
      LEFT JOIN regions r ON r.code = substr(l.region_code, 1, 2) AND r.level = 1
      WHERE l.type = 'mosque' AND l.source = 'kemenag_import'
      GROUP BY 1
      ORDER BY total DESC
      LIMIT 10
    `),
    query<{ name: string; total: number }>(`
      SELECT COALESCE(lfv.value_text, 'Lainnya') AS name, count(*)::int AS total
      FROM location_field_values lfv
      JOIN field_definitions fd ON fd.id = lfv.field_id
      WHERE fd.key = 'typologi_masjid' AND lfv.value_text IS NOT NULL
      GROUP BY 1
      ORDER BY total DESC
    `),
    query<{ name: string; value: number }>(`
      SELECT UPPER(CASE WHEN geo_precision = 'exact' THEN 'ok' ELSE geo_precision END) AS name,
             count(*)::int AS value
      FROM locations
      WHERE ${KEMENAG_FILTER}
      GROUP BY 1
      ORDER BY value DESC
    `),
    query<{ name: string; total: number }>(`
      SELECT lfv.value_text AS name, count(*)::int AS total
      FROM location_field_values lfv
      JOIN field_definitions fd ON fd.id = lfv.field_id
      WHERE fd.key = 'level_masjid' AND lfv.value_text IS NOT NULL
      GROUP BY 1
      ORDER BY 1 ASC
    `),
  ]);

  return {
    topProvinces: pRes.rows,
    typologi: tRes.rows,
    coords: cRes.rows,
    levels: lRes.rows,
  };
}
