import "server-only";
import { query } from "@/lib/db";
import { IPMI_DIMENSIONS } from "@/lib/ipmi";

export interface AnalyticsFilter {
  type?: string; // 'all' | 'mosque' | 'school' | 'pesantren' | 'university' | 'business' | 'ngo'
  prov?: string;
  kab?: string;
  kec?: string;
  status?: string;
  q?: string;
  level?: string;
  ipmiMin?: number;
  ipmiMax?: number;
}

const VALID_TYPES = new Set([
  "mosque",
  "school",
  "pesantren",
  "university",
  "business",
  "ngo",
]);

function buildWhereClause(filter: AnalyticsFilter) {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filter.type && filter.type !== "all" && VALID_TYPES.has(filter.type)) {
    params.push(filter.type);
    where.push(`l.type = $${params.length}`);
  }

  const regionPrefix = filter.kec || filter.kab || filter.prov || "";
  if (regionPrefix) {
    params.push(`${regionPrefix}%`);
    where.push(`l.region_code LIKE $${params.length}`);
  }

  if (filter.status) {
    params.push(filter.status);
    where.push(`l.status = $${params.length}`);
  }

  if (filter.q && filter.q.trim()) {
    params.push(`%${filter.q.trim()}%`);
    where.push(
      `(l.name ILIKE $${params.length} OR l.address ILIKE $${params.length} OR r.name ILIKE $${params.length})`
    );
  }

  if (filter.level) {
    if (filter.level === "unmarked") {
      where.push(`lvl.value_text IS NULL`);
    } else {
      params.push(filter.level);
      where.push(`lvl.value_text = $${params.length}`);
    }
  }

  if (filter.ipmiMin !== undefined && Number.isFinite(filter.ipmiMin)) {
    params.push(filter.ipmiMin);
    where.push(`ipmi.value_number >= $${params.length}`);
  }

  if (filter.ipmiMax !== undefined && Number.isFinite(filter.ipmiMax)) {
    params.push(filter.ipmiMax);
    where.push(`ipmi.value_number <= $${params.length}`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  return { whereSql, params, regionPrefix };
}

const BASE_JOIN = `
  FROM locations l
  LEFT JOIN regions r ON r.code = l.region_code
  LEFT JOIN field_definitions fd_lvl ON fd_lvl.key = 'level_masjid'
  LEFT JOIN location_field_values lvl ON lvl.location_id = l.id AND lvl.field_id = fd_lvl.id
  LEFT JOIN field_definitions fd_ipmi ON fd_ipmi.key = 'skor_ipmi_total'
  LEFT JOIN location_field_values ipmi ON ipmi.location_id = l.id AND ipmi.field_id = fd_ipmi.id
`;

const ANALYTICS_CACHE = new Map<
  string,
  { expiresAt: number; data: Awaited<ReturnType<typeof computeAnalyticsData>> }
>();

export async function getAnalyticsData(filter: AnalyticsFilter) {
  const cacheKey = JSON.stringify([
    filter.type || "all",
    filter.prov || "",
    filter.kab || "",
    filter.kec || "",
    filter.status || "",
    filter.q?.trim() || "",
    filter.level || "",
    filter.ipmiMin ?? "",
    filter.ipmiMax ?? "",
  ]);

  const cached = ANALYTICS_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const data = await computeAnalyticsData(filter);
  if (ANALYTICS_CACHE.size > 200) {
    ANALYTICS_CACHE.clear();
  }
  ANALYTICS_CACHE.set(cacheKey, {
    expiresAt: Date.now() + 60_000,
    data,
  });
  return data;
}

async function computeAnalyticsData(filter: AnalyticsFilter) {
  const { whereSql, params, regionPrefix } = buildWhereClause(filter);
  const needsRegionsJoin = Boolean(filter.q && filter.q.trim());
  const needsLvlJoin = Boolean(filter.level);
  const needsIpmiJoin =
    (filter.ipmiMin !== undefined && Number.isFinite(filter.ipmiMin)) ||
    (filter.ipmiMax !== undefined && Number.isFinite(filter.ipmiMax));

  const lightFrom = `
    FROM locations l
    ${needsRegionsJoin ? "LEFT JOIN regions r ON r.code = l.region_code" : ""}
    ${needsLvlJoin ? "LEFT JOIN lvl_cte lvl ON lvl.location_id = l.id" : ""}
    ${needsIpmiJoin ? "LEFT JOIN ipmi_cte ipmi ON ipmi.location_id = l.id" : ""}
  `;

  const fieldCtes = `
    lvl_cte AS (
      SELECT lfv.location_id, lfv.value_text
      FROM location_field_values lfv
      JOIN field_definitions fd ON fd.id = lfv.field_id
      WHERE fd.key = 'level_masjid'
    ),
    ipmi_cte AS (
      SELECT lfv.location_id, lfv.value_number
      FROM location_field_values lfv
      JOIN field_definitions fd ON fd.id = lfv.field_id
      WHERE fd.key = 'skor_ipmi_total'
    )
  `;

  const gapCtes = `
    ${fieldCtes},
    gap_flags AS (
      SELECT
        lfv.location_id,
        BOOL_OR(fd.key = 'memiliki_sk_dkm' AND lfv.value_boolean = true) AS has_sk,
        BOOL_OR(fd.key = 'butuh_renovasi' AND lfv.value_boolean = true) AS butuh_ren,
        BOOL_OR(fd.key = 'laporan_keuangan_rutin' AND lfv.value_boolean = true) AS has_keu,
        BOOL_OR(fd.key = 'punya_unit_ekonomi' AND lfv.value_boolean = true) AS has_eko
      FROM location_field_values lfv
      JOIN field_definitions fd ON fd.id = lfv.field_id
      WHERE fd.key IN ('memiliki_sk_dkm', 'butuh_renovasi', 'laporan_keuangan_rutin', 'punya_unit_ekonomi')
      GROUP BY lfv.location_id
    )
  `;

  // Tentukan level drill-down sub-wilayah:
  // belum pilih prov -> level 1 (len 2)
  // pilih prov -> level 2 (len 5, mis. 32.73)
  // pilih kab -> level 3 (len 8, mis. 32.73.01)
  let subLevel = 1;
  let subCodeExpr = `LEFT(l.region_code, 2)`;
  if (filter.kab) {
    subLevel = 3;
    subCodeExpr = `LEFT(l.region_code, 8)`;
  } else if (filter.prov) {
    subLevel = 2;
    subCodeExpr = `LEFT(l.region_code, 5)`;
  }

  const sdmParams: unknown[] = [];
  let sdmWhere = "";
  if (regionPrefix) {
    sdmParams.push(`${regionPrefix}%`);
    sdmWhere = `WHERE region_code LIKE $1`;
  }

  const dimKeys = IPMI_DIMENSIONS.map((d) => d.key);

  const [
    scorecardAndGapRes,
    sdmRes,
    segmentRes,
    levelRes,
    ipmiDimRes,
    subRegionRes,
  ] = await Promise.all([
    query<{
      total_locations: number;
      verified_count: number;
      coord_ok_count: number;
      marked_ipmi_count: number;
      avg_ipmi: number | null;
      belum_marking: number;
      tanpa_koordinat: number;
      belum_sk_dkm: number;
      butuh_renovasi: number;
      belum_laporan_keuangan: number;
      belum_unit_ekonomi: number;
    }>(
      `WITH ${gapCtes}
       SELECT
         count(*)::int AS total_locations,
         count(*) FILTER (WHERE l.status = 'verified')::int AS verified_count,
         count(*) FILTER (WHERE l.lat IS NOT NULL AND l.lng IS NOT NULL)::int AS coord_ok_count,
         count(*) FILTER (WHERE ipmi.value_number IS NOT NULL)::int AS marked_ipmi_count,
         ROUND(AVG(ipmi.value_number)::numeric, 1)::float8 AS avg_ipmi,
         count(*) FILTER (WHERE lvl.value_text IS NULL AND ipmi.value_number IS NULL)::int AS belum_marking,
         count(*) FILTER (WHERE l.lat IS NULL OR l.lng IS NULL)::int AS tanpa_koordinat,
         count(*) FILTER (WHERE COALESCE(gf.has_sk, false) = false)::int AS belum_sk_dkm,
         count(*) FILTER (WHERE COALESCE(gf.butuh_ren, false) = true)::int AS butuh_renovasi,
         count(*) FILTER (WHERE COALESCE(gf.has_keu, false) = false)::int AS belum_laporan_keuangan,
         count(*) FILTER (WHERE COALESCE(gf.has_eko, false) = false)::int AS belum_unit_ekonomi
       FROM locations l
       ${needsRegionsJoin ? "LEFT JOIN regions r ON r.code = l.region_code" : ""}
       LEFT JOIN lvl_cte lvl ON lvl.location_id = l.id
       LEFT JOIN ipmi_cte ipmi ON ipmi.location_id = l.id
       LEFT JOIN gap_flags gf ON gf.location_id = l.id
       ${whereSql}`,
      params
    ),
    query<{ total_sdm: number }>(
      `SELECT count(*)::int AS total_sdm FROM regional_sdm ${sdmWhere}`,
      sdmParams
    ),
    query<{ type: string; total: number }>(
      `${needsLvlJoin || needsIpmiJoin ? `WITH ${fieldCtes}` : ""}
       SELECT l.type, count(*)::int AS total
       ${lightFrom}
       ${whereSql}
       GROUP BY l.type
       ORDER BY total DESC`,
      params
    ),
    query<{ level_name: string; total: number }>(
      `WITH ${fieldCtes}
       SELECT COALESCE(lvl.value_text, 'Belum Di-marking') AS level_name, count(*)::int AS total
       FROM locations l
       ${needsRegionsJoin ? "LEFT JOIN regions r ON r.code = l.region_code" : ""}
       LEFT JOIN lvl_cte lvl ON lvl.location_id = l.id
       ${needsIpmiJoin ? "LEFT JOIN ipmi_cte ipmi ON ipmi.location_id = l.id" : ""}
       ${whereSql}
       GROUP BY COALESCE(lvl.value_text, 'Belum Di-marking')
       ORDER BY level_name ASC`,
      params
    ),
    query<{ key: string; avg_score: number | null; count_filled: number }>(
      `WITH ${fieldCtes}
       SELECT
         fd.key,
         ROUND(AVG(lfv.value_number)::numeric, 1)::float8 AS avg_score,
         count(lfv.value_number)::int AS count_filled
       FROM field_definitions fd
       LEFT JOIN location_field_values lfv ON lfv.field_id = fd.id
       ${
         whereSql
           ? `AND EXISTS (
                SELECT 1
                ${lightFrom}
                ${whereSql} AND l.id = lfv.location_id
              )`
           : ""
       }
       WHERE fd.key = ANY($${params.length + 1})
       GROUP BY fd.key`,
      [...params, dimKeys]
    ),
    query<{
      code: string;
      name: string;
      total: number;
      verified_count: number;
      coord_ok_count: number;
      marked_count: number;
      avg_ipmi: number | null;
    }>(
      `WITH ${fieldCtes}
       SELECT
         ${subCodeExpr} AS code,
         COALESCE(sr.name, ${subCodeExpr}) AS name,
         count(*)::int AS total,
         count(*) FILTER (WHERE l.status = 'verified')::int AS verified_count,
         count(*) FILTER (WHERE l.lat IS NOT NULL AND l.lng IS NOT NULL)::int AS coord_ok_count,
         count(*) FILTER (WHERE lvl.value_text IS NOT NULL OR ipmi.value_number IS NOT NULL)::int AS marked_count,
         ROUND(AVG(ipmi.value_number)::numeric, 1)::float8 AS avg_ipmi
       FROM locations l
       ${needsRegionsJoin ? "LEFT JOIN regions r ON r.code = l.region_code" : ""}
       LEFT JOIN lvl_cte lvl ON lvl.location_id = l.id
       LEFT JOIN ipmi_cte ipmi ON ipmi.location_id = l.id
       LEFT JOIN regions sr ON sr.code = ${subCodeExpr} AND sr.level = ${subLevel}
       ${whereSql}
       GROUP BY ${subCodeExpr}, sr.name
       ORDER BY total DESC
       LIMIT 50`,
      params
    ),
  ]);

  const sc = scorecardAndGapRes.rows[0] ?? {
    total_locations: 0,
    verified_count: 0,
    coord_ok_count: 0,
    marked_ipmi_count: 0,
    avg_ipmi: null,
    belum_marking: 0,
    tanpa_koordinat: 0,
    belum_sk_dkm: 0,
    butuh_renovasi: 0,
    belum_laporan_keuangan: 0,
    belum_unit_ekonomi: 0,
  };
  const gapRes = {
    rows: [
      {
        total_mosque: sc.total_locations,
        belum_marking: sc.belum_marking,
        tanpa_koordinat: sc.tanpa_koordinat,
        belum_sk_dkm: sc.belum_sk_dkm,
        butuh_renovasi: sc.butuh_renovasi,
        belum_laporan_keuangan: sc.belum_laporan_keuangan,
        belum_unit_ekonomi: sc.belum_unit_ekonomi,
      },
    ],
  };

  const totalLoc = sc.total_locations || 0;
  const scorecard = {
    total_locations: totalLoc,
    verified_count: sc.verified_count || 0,
    verified_pct:
      totalLoc > 0 ? Math.round((sc.verified_count / totalLoc) * 1000) / 10 : 0,
    coord_ok_count: sc.coord_ok_count || 0,
    coord_ok_pct:
      totalLoc > 0 ? Math.round((sc.coord_ok_count / totalLoc) * 1000) / 10 : 0,
    marked_ipmi_count: sc.marked_ipmi_count || 0,
    avg_ipmi: sc.avg_ipmi,
    total_sdm: sdmRes.rows[0]?.total_sdm ?? 0,
  };

  const dimMap = new Map(ipmiDimRes.rows.map((r) => [r.key, r]));
  const ipmiDimensions = IPMI_DIMENSIONS.map((d) => {
    const row = dimMap.get(d.key);
    return {
      key: d.key,
      label: d.label,
      weight: d.weight,
      avg_score: row?.avg_score ?? 0,
      count_filled: row?.count_filled ?? 0,
    };
  });

  return {
    scorecard,
    bySegment: segmentRes.rows,
    levelDistribution: levelRes.rows,
    ipmiDimensions,
    gapAnalysis: gapRes.rows[0] ?? {
      total_mosque: 0,
      belum_marking: 0,
      tanpa_koordinat: 0,
      belum_sk_dkm: 0,
      butuh_renovasi: 0,
      belum_laporan_keuangan: 0,
      belum_unit_ekonomi: 0,
    },
    subRegions: subRegionRes.rows,
    subRegionLevel: subLevel,
  };
}

export async function getAnalyticsExportRows(
  filter: AnalyticsFilter,
  limit = 10000
) {
  const { whereSql, params } = buildWhereClause(filter);

  const { rows } = await query<{
    id: string;
    name: string;
    type: string;
    status: string;
    prov_name: string | null;
    region_name: string | null;
    region_code: string;
    address: string | null;
    phone: string | null;
    nama_kontak_dkm: string | null;
    nomor_kontak_dkm: string | null;
    lat: number | null;
    lng: number | null;
    level_masjid: string | null;
    skor_ipmi_total: number | null;
    ipmi_kelembagaan: number | null;
    ipmi_sdm: number | null;
    ipmi_dakwah: number | null;
    ipmi_jamaah: number | null;
    ipmi_sosial: number | null;
    ipmi_ekonomi: number | null;
    ipmi_aset: number | null;
    ipmi_digitalisasi: number | null;
  }>(
    `SELECT
       l.id, l.name, l.type, l.status,
       prov_r.name AS prov_name,
       r.name AS region_name,
       l.region_code,
       l.address,
       l.phone,
       dkm_nama.value_text AS nama_kontak_dkm,
       dkm_hp.value_text AS nomor_kontak_dkm,
       l.lat::float8 AS lat,
       l.lng::float8 AS lng,
       lvl.value_text AS level_masjid,
       ipmi.value_number::float8 AS skor_ipmi_total,
       d1.value_number::float8 AS ipmi_kelembagaan,
       d2.value_number::float8 AS ipmi_sdm,
       d3.value_number::float8 AS ipmi_dakwah,
       d4.value_number::float8 AS ipmi_jamaah,
       d5.value_number::float8 AS ipmi_sosial,
       d6.value_number::float8 AS ipmi_ekonomi,
       d7.value_number::float8 AS ipmi_aset,
       d8.value_number::float8 AS ipmi_digitalisasi
     ${BASE_JOIN}
     LEFT JOIN regions prov_r ON prov_r.code = LEFT(l.region_code, 2) AND prov_r.level = 1
     LEFT JOIN field_definitions fd_dkm_nama ON fd_dkm_nama.key = 'nama_kontak_dkm'
     LEFT JOIN location_field_values dkm_nama ON dkm_nama.location_id = l.id AND dkm_nama.field_id = fd_dkm_nama.id
     LEFT JOIN field_definitions fd_dkm_hp ON fd_dkm_hp.key = 'nomor_kontak_dkm'
     LEFT JOIN location_field_values dkm_hp ON dkm_hp.location_id = l.id AND dkm_hp.field_id = fd_dkm_hp.id
     LEFT JOIN field_definitions fd1 ON fd1.key = 'ipmi_kelembagaan'
     LEFT JOIN location_field_values d1 ON d1.location_id = l.id AND d1.field_id = fd1.id
     LEFT JOIN field_definitions fd2 ON fd2.key = 'ipmi_sdm'
     LEFT JOIN location_field_values d2 ON d2.location_id = l.id AND d2.field_id = fd2.id
     LEFT JOIN field_definitions fd3 ON fd3.key = 'ipmi_dakwah'
     LEFT JOIN location_field_values d3 ON d3.location_id = l.id AND d3.field_id = fd3.id
     LEFT JOIN field_definitions fd4 ON fd4.key = 'ipmi_jamaah'
     LEFT JOIN location_field_values d4 ON d4.location_id = l.id AND d4.field_id = fd4.id
     LEFT JOIN field_definitions fd5 ON fd5.key = 'ipmi_sosial'
     LEFT JOIN location_field_values d5 ON d5.location_id = l.id AND d5.field_id = fd5.id
     LEFT JOIN field_definitions fd6 ON fd6.key = 'ipmi_ekonomi'
     LEFT JOIN location_field_values d6 ON d6.location_id = l.id AND d6.field_id = fd6.id
     LEFT JOIN field_definitions fd7 ON fd7.key = 'ipmi_aset'
     LEFT JOIN location_field_values d7 ON d7.location_id = l.id AND d7.field_id = fd7.id
     LEFT JOIN field_definitions fd8 ON fd8.key = 'ipmi_digitalisasi'
     LEFT JOIN location_field_values d8 ON d8.location_id = l.id AND d8.field_id = fd8.id
     ${whereSql}
     ORDER BY l.id ASC
     LIMIT $${params.length + 1}`,
    [...params, limit]
  );

  return rows;
}
