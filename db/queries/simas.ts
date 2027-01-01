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

export async function listSimasMasjid(input: ListSimasParams) {
  const where: string[] = [];
  const params: unknown[] = [];

  if (input.q) {
    params.push(`%${input.q}%`);
    where.push(`(name ILIKE $${params.length} OR card ILIKE $${params.length})`);
  }
  if (input.provCode) {
    params.push(input.provCode);
    where.push(`prov_code = $${params.length}`);
  }
  if (input.kabCode) {
    params.push(input.kabCode);
    where.push(`kab_code = $${params.length}`);
  }
  if (input.kecCode) {
    params.push(input.kecCode);
    where.push(`kec_code = $${params.length}`);
  }
  if (input.coordQuality) {
    params.push(input.coordQuality);
    where.push(`coord_quality = $${params.length}`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const [dataRes, countRes] = await Promise.all([
    query(
      `SELECT card, name, typologi, address, image_url, lat, lng, coord_quality,
              prov_code, kab_code, kec_code, desa_code,
              provinsi_raw, kabupaten_raw, kecamatan_raw,
              detail_fetched_at, promotion_status
       FROM simas_masjid
       ${whereSql}
       ORDER BY name ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, input.limit, input.offset]
    ),
    query<{ total: number }>(
      `SELECT count(*)::int AS total FROM simas_masjid ${whereSql}`,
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
      `SELECT prov_code AS code,
              MAX(provinsi_raw) AS name,
              count(*)::int AS total_masjid,
              count(*) FILTER (WHERE coord_quality = 'ok')::int AS coord_ok,
              count(*) FILTER (WHERE image_url IS NOT NULL)::int AS with_image,
              count(*) FILTER (WHERE promotion_status = 'promoted')::int AS promoted
       FROM simas_masjid
       GROUP BY prov_code
       ORDER BY total_masjid DESC`
    );
    return { level: "provinsi" as const, data: rows };
  }

  const { rows } = await query(
    `SELECT kab_code AS code,
            MAX(kabupaten_raw) AS name,
            count(*)::int AS total_masjid,
            count(*) FILTER (WHERE coord_quality = 'ok')::int AS coord_ok,
            count(*) FILTER (WHERE image_url IS NOT NULL)::int AS with_image,
            count(*) FILTER (WHERE promotion_status = 'promoted')::int AS promoted
     FROM simas_masjid
     WHERE prov_code = $1
     GROUP BY kab_code
     ORDER BY total_masjid DESC`,
    [provCode]
  );
  return { level: "kabkota" as const, prov_code: provCode, data: rows };
}

export async function getSimasMigrationProgress(regionCode?: string | null) {
  const simasWhere: string[] = [];
  const simasParams: unknown[] = [];
  const locWhere: string[] = [`type = 'mosque'`];
  const locParams: unknown[] = [];

  let groupCol = "prov_code";
  let nameCol = "MAX(provinsi_raw)";
  let breakdownLevel: "provinsi" | "kabkota" | "kecamatan" = "provinsi";

  if (regionCode) {
    locParams.push(`${regionCode}%`);
    locWhere.push(`region_code LIKE $${locParams.length}`);

    if (regionCode.length <= 2) {
      simasParams.push(regionCode);
      simasWhere.push(`prov_code = $${simasParams.length}`);
      groupCol = "kab_code";
      nameCol = "MAX(kabupaten_raw)";
      breakdownLevel = "kabkota";
    } else if (regionCode.length <= 5) {
      simasParams.push(regionCode);
      simasWhere.push(`kab_code = $${simasParams.length}`);
      groupCol = "kec_code";
      nameCol = "MAX(kecamatan_raw)";
      breakdownLevel = "kecamatan";
    } else {
      simasParams.push(regionCode);
      simasWhere.push(`kec_code = $${simasParams.length}`);
      groupCol = "kec_code";
      nameCol = "MAX(kecamatan_raw)";
      breakdownLevel = "kecamatan";
    }
  }

  const simasWhereSql =
    simasWhere.length > 0 ? `WHERE ${simasWhere.join(" AND ")}` : "";
  const locWhereSql = `WHERE ${locWhere.join(" AND ")}`;

  const [simasSummaryRes, locSummaryRes, breakdownRes] = await Promise.all([
    query<{
      total_simas: number;
      promoted: number;
      detail_fetched: number;
      coord_ok: number;
    }>(
      `SELECT
         COUNT(*)::int AS total_simas,
         COUNT(*) FILTER (WHERE promotion_status = 'promoted' OR location_id IS NOT NULL)::int AS promoted,
         COUNT(*) FILTER (WHERE detail_fetched_at IS NOT NULL)::int AS detail_fetched,
         COUNT(*) FILTER (WHERE coord_quality = 'ok')::int AS coord_ok
       FROM simas_masjid
       ${simasWhereSql}`,
      simasParams
    ),
    query<{ total_locations_mosque: number }>(
      `SELECT COUNT(*)::int AS total_locations_mosque
       FROM locations
       ${locWhereSql}`,
      locParams
    ),
    query<{
      code: string | null;
      name: string | null;
      total_simas: number;
      promoted: number;
    }>(
      `SELECT
         ${groupCol} AS code,
         ${nameCol} AS name,
         COUNT(*)::int AS total_simas,
         COUNT(*) FILTER (WHERE promotion_status = 'promoted' OR location_id IS NOT NULL)::int AS promoted
       FROM simas_masjid
       ${simasWhereSql}
       GROUP BY ${groupCol}
       ORDER BY promoted DESC, total_simas DESC
       LIMIT 10`,
      simasParams
    ),
  ]);

  const s = simasSummaryRes.rows[0] ?? {
    total_simas: 0,
    promoted: 0,
    detail_fetched: 0,
    coord_ok: 0,
  };
  const totalLocationsMosque =
    locSummaryRes.rows[0]?.total_locations_mosque ?? 0;
  const remaining = Math.max(0, s.total_simas - s.promoted);
  const progressPct =
    s.total_simas > 0
      ? Number(((s.promoted / s.total_simas) * 100).toFixed(2))
      : 0;

  return {
    total_simas: s.total_simas,
    promoted: s.promoted,
    remaining,
    progress_pct: progressPct,
    detail_fetched: s.detail_fetched,
    coord_ok: s.coord_ok,
    total_locations_mosque: totalLocationsMosque,
    breakdown_level: breakdownLevel,
    breakdown: breakdownRes.rows.map((r) => ({
      code: r.code ?? "-",
      name: r.name ?? r.code ?? "Lainnya",
      total_simas: r.total_simas,
      promoted: r.promoted,
      remaining: Math.max(0, r.total_simas - r.promoted),
      pct:
        r.total_simas > 0
          ? Number(((r.promoted / r.total_simas) * 100).toFixed(1))
          : 0,
    })),
  };
}
