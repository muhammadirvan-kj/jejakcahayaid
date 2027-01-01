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
