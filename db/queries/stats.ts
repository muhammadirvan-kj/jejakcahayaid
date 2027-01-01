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

export async function getOverviewStats(regionScope?: string): Promise<{
  stats: OverviewStats;
  topProvinces: TopProvinceRow[];
}> {
  if (regionScope) {
    const isKab = regionScope.includes(".");
    const simasFilter = isKab
      ? `kabkota_code = $1`
      : `prov_code = $1`;
    const [countsRes, subRes] = await Promise.all([
      query<OverviewStats>(
        `SELECT
          (SELECT count(*)::int FROM regions WHERE code = $1 OR code LIKE $1 || '.%') AS regions,
          (SELECT count(*)::int FROM users WHERE is_active = true AND (region_code = $1 OR region_code LIKE $1 || '.%')) AS users,
          (SELECT count(*)::int FROM simas_masjid WHERE ${simasFilter}) AS simas_total,
          (SELECT count(*)::int FROM simas_masjid WHERE ${simasFilter} AND detail_fetched_at IS NOT NULL) AS simas_enriched,
          (SELECT count(*)::int FROM simas_masjid WHERE ${simasFilter} AND coord_quality = 'ok') AS simas_ok_coords,
          (SELECT count(*)::int FROM simas_masjid WHERE ${simasFilter} AND image_url IS NOT NULL) AS simas_with_image,
          (SELECT count(*)::int FROM locations WHERE region_code = $1 OR region_code LIKE $1 || '.%') AS locations_total,
          (SELECT count(*)::int FROM field_definitions WHERE is_active = true) AS field_definitions,
          (SELECT count(*)::int FROM okr_objectives) AS okr_objectives`,
        [regionScope]
      ),
      isKab
        ? query<TopProvinceRow>(
            `SELECT
              COALESCE(kec_code, kabkota_code) AS prov_code,
              COALESCE(MAX(kecamatan_raw), MAX(kabkota_raw), $1) AS provinsi_raw,
              count(*)::int AS total,
              count(*) FILTER (WHERE detail_fetched_at IS NOT NULL)::int AS enriched
            FROM simas_masjid
            WHERE kabkota_code = $1
            GROUP BY COALESCE(kec_code, kabkota_code)
            ORDER BY total DESC
            LIMIT 10`,
            [regionScope]
          )
        : query<TopProvinceRow>(
            `SELECT
              COALESCE(kabkota_code, prov_code) AS prov_code,
              COALESCE(MAX(kabkota_raw), MAX(provinsi_raw), $1) AS provinsi_raw,
              count(*)::int AS total,
              count(*) FILTER (WHERE detail_fetched_at IS NOT NULL)::int AS enriched
            FROM simas_masjid
            WHERE prov_code = $1
            GROUP BY COALESCE(kabkota_code, prov_code)
            ORDER BY total DESC
            LIMIT 10`,
            [regionScope]
          ),
    ]);

    return {
      stats: countsRes.rows[0] ?? {
        regions: 0,
        users: 0,
        simas_total: 0,
        simas_enriched: 0,
        simas_ok_coords: 0,
        simas_with_image: 0,
        locations_total: 0,
        field_definitions: 0,
        okr_objectives: 0,
      },
      topProvinces: subRes.rows,
    };
  }

  const [countsRes, provRes] = await Promise.all([
    query<OverviewStats>(`
      SELECT
        (SELECT count(*)::int FROM regions) AS regions,
        (SELECT count(*)::int FROM users WHERE is_active = true) AS users,
        (SELECT count(*)::int FROM simas_masjid) AS simas_total,
        (SELECT count(*)::int FROM simas_masjid WHERE detail_fetched_at IS NOT NULL) AS simas_enriched,
        (SELECT count(*)::int FROM simas_masjid WHERE coord_quality = 'ok') AS simas_ok_coords,
        (SELECT count(*)::int FROM simas_masjid WHERE image_url IS NOT NULL) AS simas_with_image,
        (SELECT count(*)::int FROM locations) AS locations_total,
        (SELECT count(*)::int FROM field_definitions WHERE is_active = true) AS field_definitions,
        (SELECT count(*)::int FROM okr_objectives) AS okr_objectives
    `),
    query<TopProvinceRow>(`
      SELECT
        prov_code,
        MAX(provinsi_raw) AS provinsi_raw,
        count(*)::int AS total,
        count(*) FILTER (WHERE detail_fetched_at IS NOT NULL)::int AS enriched
      FROM simas_masjid
      GROUP BY prov_code
      ORDER BY total DESC
      LIMIT 10
    `),
  ]);

  return {
    stats: countsRes.rows[0] ?? {
      regions: 0,
      users: 0,
      simas_total: 0,
      simas_enriched: 0,
      simas_ok_coords: 0,
      simas_with_image: 0,
      locations_total: 0,
      field_definitions: 0,
      okr_objectives: 0,
    },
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
      count(*) FILTER (WHERE coord_quality = 'ok')::int AS ok,
      count(*) FILTER (WHERE coord_quality = 'duplicate')::int AS duplicate,
      count(*) FILTER (WHERE coord_quality = 'out_of_bounds')::int AS out_of_bounds,
      count(*) FILTER (WHERE coord_quality = 'missing')::int AS missing
    FROM simas_masjid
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
      SELECT COALESCE(r.name, s.provinsi_raw, 'Lainnya') AS name,
             count(*)::int AS total,
             count(*) FILTER (WHERE s.coord_quality = 'ok')::int AS coord_ok
      FROM simas_masjid s
      LEFT JOIN regions r ON r.code = s.prov_code AND r.level = 1
      GROUP BY 1
      ORDER BY total DESC
      LIMIT 10
    `),
    query<{ name: string; total: number }>(`
      SELECT COALESCE(typologi, 'Lainnya') AS name, count(*)::int AS total
      FROM simas_masjid
      GROUP BY 1
      ORDER BY total DESC
    `),
    query<{ name: string; value: number }>(`
      SELECT UPPER(coord_quality) AS name, count(*)::int AS value
      FROM simas_masjid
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
