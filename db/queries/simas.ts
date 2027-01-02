import "server-only";
import { query } from "@/lib/db";

export interface ListSimasParams {
  q?: string;
  provCode?: string;
  kabCode?: string;
  kecCode?: string;
  coordQuality?: string;
  limit: number;
  offset: number;
}

/**
 * Daftar masjid & mushalla hasil impor SIMAS Kemenag.
 * Sejak staging `simas_masjid` dihapus (hemat storage), sumber data adalah
 * tabel produksi `locations` (source='kemenag_import', type='mosque').
 */
export async function listSimasMasjid(input: ListSimasParams) {
  const where: string[] = ["l.type = 'mosque'", "l.source = 'kemenag_import'"];
  const params: unknown[] = [];

  if (input.q) {
    params.push(`%${input.q}%`);
    where.push(`(l.name ILIKE $${params.length} OR l.external_ref ILIKE $${params.length})`);
  }
  if (input.provCode) {
    params.push(`${input.provCode}%`);
    where.push(`l.region_code LIKE $${params.length}`);
  }
  if (input.kabCode) {
    params.push(`${input.kabCode}%`);
    where.push(`l.region_code LIKE $${params.length}`);
  }
  if (input.kecCode) {
    params.push(`${input.kecCode}%`);
    where.push(`l.region_code LIKE $${params.length}`);
  }
  if (input.coordQuality) {
    if (input.coordQuality === "ok") {
      where.push(`l.geo_precision = 'exact'`);
    } else if (input.coordQuality === "duplicate" || input.coordQuality === "out_of_bounds") {
      where.push(`FALSE`);
    } else {
      where.push(`l.geo_precision <> 'exact'`);
    }
  }

  const whereSql = `WHERE ${where.join(" AND ")}`;
  const [dataRes, countRes] = await Promise.all([
    query(
      `SELECT l.external_ref AS card, l.name,
              fv.value_text AS typologi, l.address, NULL::text AS image_url,
              l.lat, l.lng,
              CASE WHEN l.geo_precision = 'exact' THEN 'ok' ELSE 'missing' END AS coord_quality,
              substr(l.region_code, 1, 2) AS prov_code,
              substr(l.region_code, 1, 5) AS kab_code,
              substr(l.region_code, 1, 8) AS kec_code,
              l.region_code AS desa_code,
              r1.name AS provinsi_raw, r2.name AS kabupaten_raw, r3.name AS kecamatan_raw,
              l.updated_at AS detail_fetched_at,
              'promoted'::text AS promotion_status
       FROM locations l
       LEFT JOIN regions r1 ON r1.code = substr(l.region_code, 1, 2) AND r1.level = 1
       LEFT JOIN regions r2 ON r2.code = substr(l.region_code, 1, 5) AND r2.level = 2
       LEFT JOIN regions r3 ON r3.code = substr(l.region_code, 1, 8) AND r3.level = 3
       LEFT JOIN location_field_values fv
         ON fv.location_id = l.id
        AND fv.field_id = (SELECT id FROM field_definitions WHERE key = 'typologi_masjid' LIMIT 1)
       ${whereSql}
       ORDER BY l.name ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, input.limit, input.offset]
    ),
    query<{ total: number }>(
      `SELECT count(*)::int AS total FROM locations l ${whereSql}`,
      params
    ),
  ]);

  return {
    data: dataRes.rows,
    total: countRes.rows[0]?.total ?? 0,
  };
}

export async function getDeepDiveByProvince(provCode: string | null) {
  if (!provCode) {
    const { rows } = await query(
      `SELECT substr(l.region_code, 1, 2) AS code,
              MAX(r.name) AS name,
              count(*)::int AS total_masjid,
              count(*) FILTER (WHERE l.geo_precision = 'exact')::int AS coord_ok,
              count(*) FILTER (WHERE l.has_photo)::int AS with_image,
              count(*)::int AS promoted
       FROM locations l
       JOIN regions r ON r.code = substr(l.region_code, 1, 2) AND r.level = 1
       WHERE l.type = 'mosque' AND l.source = 'kemenag_import'
       GROUP BY substr(l.region_code, 1, 2)
       ORDER BY total_masjid DESC`
    );
    return { level: "provinsi" as const, data: rows };
  }

  const { rows } = await query(
    `SELECT substr(l.region_code, 1, 5) AS code,
            MAX(r2.name) AS name,
            count(*)::int AS total_masjid,
            count(*) FILTER (WHERE l.geo_precision = 'exact')::int AS coord_ok,
            count(*) FILTER (WHERE l.has_photo)::int AS with_image,
            count(*)::int AS promoted
     FROM locations l
     LEFT JOIN regions r2 ON r2.code = substr(l.region_code, 1, 5) AND r2.level = 2
     WHERE l.type = 'mosque' AND l.source = 'kemenag_import'
       AND l.region_code LIKE $1
     GROUP BY substr(l.region_code, 1, 5)
     ORDER BY total_masjid DESC`,
    [`${provCode}%`]
  );
  return { level: "kabkota" as const, prov_code: provCode, data: rows };
}

export interface SimasProgressBreakdown {
  code: string;
  name: string;
  total_simas: number;
  promoted: number;
  remaining: number;
  pct: number;
}

export async function getSimasMigrationProgress(regionCode?: string | null) {
  const regionPrefix = regionCode ? `${regionCode}%` : null;

  const locFilterParams: unknown[] = [];
  let locFilter = "type = 'mosque' AND source = 'kemenag_import'";
  if (regionPrefix) {
    locFilterParams.push(regionPrefix);
    locFilter += ` AND region_code LIKE $${locFilterParams.length}`;
  }
  const targetFilterParams: unknown[] = [];
  let targetFilter = "";
  if (regionPrefix) {
    targetFilterParams.push(regionPrefix);
    targetFilter = `WHERE kec_code LIKE $${targetFilterParams.length}`;
  }

  let groupLen = 2;
  let breakdownLevel: "provinsi" | "kabkota" | "kecamatan" = "provinsi";
  if (regionCode) {
    if (regionCode.length <= 2) {
      groupLen = 5;
      breakdownLevel = "kabkota";
    } else {
      groupLen = 8;
      breakdownLevel = "kecamatan";
    }
  }

  const [syncedRes, targetRes, locSummaryRes, globalTargetsRes, pagesRes, retryRes, breakdownRes] =
    await Promise.all([
      query<{ masjid_synced: number; mushalla_synced: number; coord_ok: number }>(
        `SELECT
           count(*) FILTER (WHERE external_ref LIKE '01.%')::int AS masjid_synced,
           count(*) FILTER (WHERE external_ref LIKE '02.%')::int AS mushalla_synced,
           count(*) FILTER (WHERE geo_precision = 'exact')::int AS coord_ok
         FROM locations
         WHERE ${locFilter}`,
        locFilterParams
      ),
      query<{ masjid_target: number; mushalla_target: number }>(
        `SELECT
           COALESCE(SUM(masjid_total), 0)::int AS masjid_target,
           COALESCE(SUM(mushalla_total), 0)::int AS mushalla_target
         FROM simas_region_targets ${targetFilter}`,
        targetFilterParams
      ),
      query<{ total_locations_mosque: number }>(
        `SELECT count(*)::int AS total_locations_mosque
         FROM locations
         WHERE type = 'mosque' ${regionPrefix ? `AND region_code LIKE $1` : ""}`,
        regionPrefix ? [regionPrefix] : []
      ),
      query<{ key: string; total: number }>(
        `SELECT key, total FROM simas_import_targets WHERE key IN ('masjid', 'mushalla', 'mushalla_pages')`
      ),
      query<{ pages_done: number }>(`SELECT count(*)::int AS pages_done FROM simas_mushalla_pages`),
      query<{ retry_pending: number }>(
        `SELECT count(*)::int AS retry_pending FROM simas_mushalla_retry`
      ),
      query<{
        code: string | null;
        name: string | null;
        total_simas: number;
        promoted: number;
      }>(
        `WITH synced AS (
           SELECT substr(region_code, 1, ${groupLen}) AS code,
                  count(*) FILTER (WHERE external_ref LIKE '01.%')::int AS m_sync,
                  count(*) FILTER (WHERE external_ref LIKE '02.%')::int AS mu_sync
           FROM locations
           WHERE ${locFilter}
           GROUP BY substr(region_code, 1, ${groupLen})
         ),
         tgt AS (
           SELECT substr(kec_code, 1, ${groupLen}) AS code,
                  SUM(masjid_total)::int AS m_tgt,
                  SUM(mushalla_total)::int AS mu_tgt,
                  MAX(provinsi_raw) AS nm_prov,
                  MAX(kabupaten_raw) AS nm_kab,
                  MAX(CASE WHEN length(kec_code) = 8 THEN kecamatan_raw END) AS nm_kec
           FROM simas_region_targets
           ${targetFilter}
           GROUP BY substr(kec_code, 1, ${groupLen})
         )
         SELECT COALESCE(t.code, s.code) AS code,
                COALESCE(
                  CASE WHEN ${groupLen} = 2 THEN t.nm_prov
                       WHEN ${groupLen} = 5 THEN t.nm_kab
                       ELSE t.nm_kec END,
                  COALESCE(t.nm_kec, t.nm_kab, t.nm_prov),
                  s.code, '-'
                ) AS name,
                (COALESCE(t.m_tgt, 0) + COALESCE(t.mu_tgt, 0))::int AS total_simas,
                (COALESCE(s.m_sync, 0) + COALESCE(s.mu_sync, 0))::int AS promoted
         FROM tgt t
         FULL OUTER JOIN synced s ON s.code = t.code
         ORDER BY promoted DESC, total_simas DESC
         LIMIT 10`,
        regionPrefix ? [regionPrefix] : []
      ),
    ]);

  const synced = syncedRes.rows[0] ?? { masjid_synced: 0, mushalla_synced: 0, coord_ok: 0 };
  const globalTargets = new Map(globalTargetsRes.rows.map((r) => [r.key, Number(r.total)]));
  const pagesDone = pagesRes.rows[0]?.pages_done ?? 0;
  const pagesTotal = globalTargets.get("mushalla_pages") ?? 0;
  const allPagesDone = pagesTotal > 0 && pagesDone >= pagesTotal;

  // Target masjid memakai angka global (hasil migrasi penuh); target mushalla
  // memakai total resmi SIMAS (396.669). Untuk filter wilayah, target diambil
  // dari akumulasi per kecamatan (simas_region_targets).
  const masjidTarget = regionPrefix
    ? (targetRes.rows[0]?.masjid_target ?? 0)
    : (globalTargets.get("masjid") ?? 0);
  const mushallaTarget = regionPrefix
    ? (targetRes.rows[0]?.mushalla_target ?? 0)
    : (globalTargets.get("mushalla") ?? 0);

  const masjidRemaining = Math.max(0, masjidTarget - synced.masjid_synced);
  const mushallaRemaining = allPagesDone
    ? 0
    : Math.max(0, mushallaTarget - synced.mushalla_synced);

  const totalTarget = masjidTarget + mushallaTarget;
  const totalPromotedRaw = Math.min(
    totalTarget,
    synced.masjid_synced + synced.mushalla_synced
  );
  const totalPromoted =
    allPagesDone && masjidRemaining === 0 ? totalTarget : totalPromotedRaw;
  const remaining = masjidRemaining + mushallaRemaining;
  const progressPct =
    totalTarget > 0
      ? Math.min(100, Number(((totalPromoted / totalTarget) * 100).toFixed(2)))
      : 0;

  return {
    total_simas: totalTarget,
    promoted: totalPromoted,
    remaining,
    progress_pct: progressPct,
    detail_fetched: totalPromoted,
    coord_ok: synced.coord_ok,
    total_locations_mosque: locSummaryRes.rows[0]?.total_locations_mosque ?? 0,
    // Rincian masjid vs mushalla
    masjid_target: masjidTarget,
    masjid_synced: synced.masjid_synced,
    masjid_remaining: masjidRemaining,
    mushalla_target: mushallaTarget,
    mushalla_synced: synced.mushalla_synced,
    mushalla_remaining: mushallaRemaining,
    pages_done: pagesDone,
    pages_total: pagesTotal,
    retry_pending: retryRes.rows[0]?.retry_pending ?? 0,
    breakdown_level: breakdownLevel,
    breakdown: breakdownRes.rows.map((r) => {
      const total = Number(r.total_simas) || 0;
      const promoted = Math.min(total, Number(r.promoted) || 0);
      return {
        code: r.code ?? "-",
        name: r.name ?? r.code ?? "Lainnya",
        total_simas: total,
        promoted,
        remaining: Math.max(0, total - promoted),
        pct: total > 0 ? Math.min(100, Number(((promoted / total) * 100).toFixed(1))) : 0,
      };
    }),
  };
}
