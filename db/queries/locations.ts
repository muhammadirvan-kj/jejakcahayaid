import "server-only";
import { query } from "@/lib/db";
import { validateCoordinate } from "@/lib/geo";
import { IPMI_DIMENSIONS } from "@/lib/ipmi";

const DIR_SUMMARY_CACHE = new Map<
  string,
  { expiresAt: number; value: { total: number; marked: number; unmarked: number } }
>();

function buildIpmiChecklistConditions(
  dimKey: string,
  indicatorIds: string[],
  params: unknown[]
): string[] | null {
  const dim = IPMI_DIMENSIONS.find((d) => d.key === dimKey);
  if (!dim) return null;
  const conds: string[] = [];
  for (const indId of indicatorIds) {
    const ind = dim.indicators.find((i) => i.id === indId);
    if (!ind) continue;
    params.push(ind.id);
    const indIdx = params.length;
    if (ind.syncFieldKey) {
      params.push(ind.syncFieldKey);
      const syncIdx = params.length;
      conds.push(
        `(EXISTS (
          SELECT 1 FROM location_field_values lfv
          JOIN field_definitions fd ON fd.id = lfv.field_id
          WHERE lfv.location_id = l.id AND fd.key = 'ipmi_checklist'
            AND (lfv.value_json ->> $${indIdx}) = 'true'
        ) OR EXISTS (
          SELECT 1 FROM location_field_values lfv
          JOIN field_definitions fd ON fd.id = lfv.field_id
          WHERE lfv.location_id = l.id AND fd.key = $${syncIdx}
            AND lfv.value_boolean = true
        ))`
      );
    } else {
      conds.push(
        `EXISTS (
          SELECT 1 FROM location_field_values lfv
          JOIN field_definitions fd ON fd.id = lfv.field_id
          WHERE lfv.location_id = l.id AND fd.key = 'ipmi_checklist'
            AND (lfv.value_json ->> $${indIdx}) = 'true'
        )`
      );
    }
  }
  return conds;
}

export type DynamicFieldFilterValue =
  | string
  | string[]
  | { min?: number; max?: number };

const MARKED_SQL_EXPR = `EXISTS (
  SELECT 1 FROM location_field_values lfv_m
  JOIN field_definitions fd_m ON fd_m.id = lfv_m.field_id
  WHERE lfv_m.location_id = l.id
    AND (
      (l.type = 'mosque' AND fd_m.key IN ('level_masjid', 'skor_ipmi_total', 'ipmi_checklist')
        AND (lfv_m.value_text IS NOT NULL OR lfv_m.value_number IS NOT NULL OR lfv_m.value_json IS NOT NULL))
      OR (l.type <> 'mosque'
        AND (lfv_m.value_text IS NOT NULL OR lfv_m.value_number IS NOT NULL OR lfv_m.value_boolean IS NOT NULL OR lfv_m.value_json IS NOT NULL OR lfv_m.value_date IS NOT NULL))
    )
)`;

export interface ListLocationsParams {
  type?: string;
  status?: string;
  marked?: string;
  hasPhoto?: boolean;
  hasContact?: boolean;
  q?: string;
  region?: string;
  dynamicFilters?: Record<string, DynamicFieldFilterValue>;
  limit: number;
  offset: number;
}

export async function listLocations(input: ListLocationsParams) {
  const where: string[] = [];
  const params: unknown[] = [];

  if (input.type) {
    params.push(input.type);
    where.push(`l.type = $${params.length}`);
  }
  if (input.status) {
    const list = input.status
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length === 1) {
      params.push(list[0]);
      where.push(`l.status = $${params.length}`);
    } else if (list.length > 1) {
      params.push(list);
      where.push(`l.status = ANY($${params.length})`);
    }
  }
  if (input.q) {
    params.push(`%${input.q}%`);
    where.push(`l.name ILIKE $${params.length}`);
  }
  if (input.region) {
    params.push(`${input.region}%`);
    where.push(`l.region_code LIKE $${params.length}`);
  }
  if (input.hasPhoto === true) {
    where.push(`l.has_photo = true`);
  } else if (input.hasPhoto === false) {
    where.push(`COALESCE(l.has_photo, false) = false`);
  }
  if (input.hasContact === true) {
    where.push(
      `(NULLIF(TRIM(l.phone), '') IS NOT NULL OR EXISTS (
        SELECT 1 FROM location_field_values lfv_c
        JOIN field_definitions fd_c ON fd_c.id = lfv_c.field_id
        WHERE lfv_c.location_id = l.id
          AND fd_c.key IN ('nama_kontak_dkm', 'nomor_kontak_dkm')
          AND NULLIF(TRIM(lfv_c.value_text), '') IS NOT NULL
      ))`
    );
  } else if (input.hasContact === false) {
    where.push(
      `(NULLIF(TRIM(l.phone), '') IS NULL AND NOT EXISTS (
        SELECT 1 FROM location_field_values lfv_c
        JOIN field_definitions fd_c ON fd_c.id = lfv_c.field_id
        WHERE lfv_c.location_id = l.id
          AND fd_c.key IN ('nama_kontak_dkm', 'nomor_kontak_dkm')
          AND NULLIF(TRIM(lfv_c.value_text), '') IS NOT NULL
      ))`
    );
  }
  if (input.dynamicFilters) {
    for (const [key, val] of Object.entries(input.dynamicFilters)) {
      if (!/^[a-z][a-z0-9_]{1,79}$/.test(key)) continue;
      if (typeof val === "string") {
        const trimmed = val.trim();
        if (!trimmed) continue;
        params.push(key);
        const keyIdx = params.length;
        if (trimmed === "true" || trimmed === "false") {
          params.push(trimmed === "true");
          const boolIdx = params.length;
          params.push(`%${trimmed}%`);
          const likeIdx = params.length;
          where.push(
            `EXISTS (
              SELECT 1 FROM location_field_values lfv
              JOIN field_definitions fd ON fd.id = lfv.field_id
              WHERE lfv.location_id = l.id AND fd.key = $${keyIdx}
                AND (
                  (fd.field_type = 'boolean' AND lfv.value_boolean = $${boolIdx})
                  OR (fd.field_type <> 'boolean' AND lfv.value_text ILIKE $${likeIdx})
                )
            )`
          );
        } else {
          params.push(`%${trimmed}%`);
          const likeIdx = params.length;
          params.push(trimmed);
          const exactIdx = params.length;
          where.push(
            `EXISTS (
              SELECT 1 FROM location_field_values lfv
              JOIN field_definitions fd ON fd.id = lfv.field_id
              WHERE lfv.location_id = l.id AND fd.key = $${keyIdx}
                AND (
                  lfv.value_text ILIKE $${likeIdx}
                  OR lfv.value_date::text = $${exactIdx}
                  OR lfv.value_json::text ILIKE $${likeIdx}
                )
            )`
          );
        }
      } else if (Array.isArray(val)) {
        const cleaned = val
          .map((v) => String(v).trim())
          .filter(Boolean);
        if (cleaned.length === 0) continue;
        const ipmiConds = buildIpmiChecklistConditions(key, cleaned, params);
        if (ipmiConds !== null) {
          for (const c of ipmiConds) where.push(c);
          continue;
        }
        params.push(key);
        const keyIdx = params.length;
        params.push(cleaned);
        const arrIdx = params.length;
        where.push(
          `EXISTS (
            SELECT 1 FROM location_field_values lfv
            JOIN field_definitions fd ON fd.id = lfv.field_id
            WHERE lfv.location_id = l.id AND fd.key = $${keyIdx}
              AND (
                lfv.value_text = ANY($${arrIdx}::text[])
                OR (lfv.value_json IS NOT NULL AND lfv.value_json ?| $${arrIdx}::text[])
              )
          )`
        );
      } else if (val && typeof val === "object") {
        const hasMin = typeof val.min === "number" && Number.isFinite(val.min);
        const hasMax = typeof val.max === "number" && Number.isFinite(val.max);
        if (!hasMin && !hasMax) continue;
        params.push(key);
        const keyIdx = params.length;
        const conds: string[] = [];
        if (hasMin) {
          params.push(val.min);
          conds.push(`lfv.value_number >= $${params.length}`);
        }
        if (hasMax) {
          params.push(val.max);
          conds.push(`lfv.value_number <= $${params.length}`);
        }
        where.push(
          `EXISTS (
            SELECT 1 FROM location_field_values lfv
            JOIN field_definitions fd ON fd.id = lfv.field_id
            WHERE lfv.location_id = l.id AND fd.key = $${keyIdx}
              AND ${conds.join(" AND ")}
          )`
        );
      }
    }
  }

  const baseWhereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const dataWhere = [...where];
  if (input.marked === "marked") {
    dataWhere.push(MARKED_SQL_EXPR);
  } else if (input.marked === "unmarked") {
    dataWhere.push(`NOT (${MARKED_SQL_EXPR})`);
  }
  const whereSql = dataWhere.length > 0 ? `WHERE ${dataWhere.join(" AND ")}` : "";

  const hasDynamic = Boolean(
    input.dynamicFilters && Object.keys(input.dynamicFilters).length > 0
  );
  const canCacheSummary = !input.q && !hasDynamic;
  const summaryCacheKey = canCacheSummary
    ? `dir:${input.type ?? ""}|${input.status ?? ""}|${input.region ?? ""}|${input.hasPhoto ?? ""}`
    : "";

  const cachedSummary = canCacheSummary
    ? DIR_SUMMARY_CACHE.get(summaryCacheKey)
    : undefined;
  const summaryPromise =
    cachedSummary && cachedSummary.expiresAt > Date.now()
      ? Promise.resolve(cachedSummary.value)
      : query<{ total: number; marked: number; unmarked: number }>(
          `WITH ${MARKED_CTE_SQL}
           SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE ml.location_id IS NOT NULL)::int AS marked,
             COUNT(*) FILTER (WHERE ml.location_id IS NULL)::int AS unmarked
           FROM locations l
           LEFT JOIN marked_locs ml ON ml.location_id = l.id
           ${baseWhereSql}`,
          params
        ).then((r) => {
          const val = r.rows[0] ?? { total: 0, marked: 0, unmarked: 0 };
          if (canCacheSummary) {
            DIR_SUMMARY_CACHE.set(summaryCacheKey, {
              expiresAt: Date.now() + 60_000,
              value: val,
            });
          }
          return val;
        });

  const [dataRes, summary] = await Promise.all([
    query(
      `SELECT l.id, l.region_code, r.name AS region_name,
              rp.name AS prov_name,
              rk.name AS kab_name,
              rc.name AS kec_name,
              l.type, l.name,
              l.address, l.lat, l.lng, l.geo_precision, l.status, l.source,
              l.phone, l.has_photo, l.created_at,
              (${MARKED_SQL_EXPR}) AS is_marked,
              (SELECT lfv.value_text FROM location_field_values lfv JOIN field_definitions fd ON fd.id = lfv.field_id WHERE lfv.location_id = l.id AND fd.key = 'level_masjid' LIMIT 1) AS level_masjid,
              (SELECT lfv.value_number::float8 FROM location_field_values lfv JOIN field_definitions fd ON fd.id = lfv.field_id WHERE lfv.location_id = l.id AND fd.key = 'skor_ipmi_total' LIMIT 1) AS skor_ipmi_total,
              (SELECT lfv.value_text FROM location_field_values lfv JOIN field_definitions fd ON fd.id = lfv.field_id WHERE lfv.location_id = l.id AND fd.key = 'nama_kontak_dkm' LIMIT 1) AS nama_kontak_dkm,
              (SELECT lfv.value_text FROM location_field_values lfv JOIN field_definitions fd ON fd.id = lfv.field_id WHERE lfv.location_id = l.id AND fd.key = 'nomor_kontak_dkm' LIMIT 1) AS nomor_kontak_dkm
       FROM locations l
       LEFT JOIN regions r ON r.code = l.region_code
       LEFT JOIN regions rp ON rp.code = LEFT(l.region_code, 2) AND rp.level = 1
       LEFT JOIN regions rk ON rk.code = LEFT(l.region_code, 5) AND rk.level = 2
       LEFT JOIN regions rc ON rc.code = LEFT(l.region_code, 8) AND rc.level = 3
       ${whereSql}
       ORDER BY l.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, input.limit, input.offset]
    ),
    summaryPromise,
  ]);

  const total =
    input.marked === "marked"
      ? summary.marked
      : input.marked === "unmarked"
        ? summary.unmarked
        : summary.total;

  return {
    data: dataRes.rows,
    total,
    summary,
  };
}

export async function getLocationRegionCode(id: string): Promise<string | null> {
  const { rows } = await query<{ region_code: string }>(
    `SELECT region_code FROM locations WHERE id = $1`,
    [id]
  );
  return rows[0]?.region_code ?? null;
}

export interface CreateLocationInput {
  regionCode: string;
  type: string;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  description: string | null;
  userEmail: string;
  autoVerify?: boolean;
  dynamicValues: Record<string, unknown>;
}

export async function createLocation(input: CreateLocationInput): Promise<string> {
  const geoPrecision =
    input.lat !== null &&
    input.lng !== null &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lng)
      ? "exact"
      : "unknown";

  const uRes = await query<{ id: string }>(
    `SELECT id FROM users WHERE email = $1 OR role = 'superadmin' ORDER BY (email = $1) DESC, id ASC LIMIT 1`,
    [input.userEmail]
  );
  const createdBy = uRes.rows[0]?.id ?? null;

  const initialStatus = input.autoVerify ? "verified" : "pending";
  const verifiedAt = input.autoVerify ? new Date().toISOString() : null;
  const locRes = await query<{ id: string }>(
    `INSERT INTO locations
       (region_code, type, name, address, lat, lng, geo_precision, status, verified_at, source, phone, description, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::timestamptz,'contributor',$10,$11,$12)
     RETURNING id`,
    [
      input.regionCode,
      input.type,
      input.name,
      input.address,
      input.lat,
      input.lng,
      geoPrecision,
      initialStatus,
      verifiedAt,
      input.phone,
      input.description,
      createdBy,
    ]
  );
  const locationId = locRes.rows[0].id;

  const entries = Object.entries(input.dynamicValues).filter(
    ([, v]) => v !== "" && v !== null && v !== undefined
  );
  if (entries.length > 0) {
    const fdRes = await query<{ id: string; key: string; field_type: string }>(
      `SELECT id, key, field_type FROM field_definitions WHERE key = ANY($1)`,
      [entries.map(([k]) => k)]
    );
    const fdMap = new Map(fdRes.rows.map((r) => [r.key, r]));
    for (const [key, val] of entries) {
      const fd = fdMap.get(key);
      if (!fd) continue;
      if (fd.field_type === "number" || fd.field_type === "integer") {
        const num = Number(val);
        if (!Number.isFinite(num)) continue;
        await query(
          `INSERT INTO location_field_values (location_id, field_id, value_number)
           VALUES ($1,$2,$3)
           ON CONFLICT (location_id, field_id) DO UPDATE SET value_number = EXCLUDED.value_number`,
          [locationId, fd.id, num]
        );
      } else if (fd.field_type === "boolean") {
        await query(
          `INSERT INTO location_field_values (location_id, field_id, value_boolean)
           VALUES ($1,$2,$3)
           ON CONFLICT (location_id, field_id) DO UPDATE SET value_boolean = EXCLUDED.value_boolean`,
          [locationId, fd.id, val === true || val === "true"]
        );
      } else if (fd.field_type === "date") {
        await query(
          `INSERT INTO location_field_values (location_id, field_id, value_date)
           VALUES ($1,$2,$3)
           ON CONFLICT (location_id, field_id) DO UPDATE SET value_date = EXCLUDED.value_date`,
          [locationId, fd.id, String(val)]
        );
      } else {
        await query(
          `INSERT INTO location_field_values (location_id, field_id, value_text)
           VALUES ($1,$2,$3)
           ON CONFLICT (location_id, field_id) DO UPDATE SET value_text = EXCLUDED.value_text`,
          [locationId, fd.id, String(val)]
        );
      }
    }
  }

  return locationId;
}

export interface UpdateLocationInput {
  name?: string;
  address?: string | null;
  status?: string;
  lat?: number | null;
  lng?: number | null;
}

export async function updateLocation(id: string, input: UpdateLocationInput) {
  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`name = $${params.length}`);
  }
  if (input.address !== undefined) {
    params.push(input.address);
    sets.push(`address = $${params.length}`);
  }
  if (input.status !== undefined) {
    params.push(input.status);
    sets.push(`status = $${params.length}`);
  }
  if (input.lat !== undefined) {
    params.push(input.lat);
    sets.push(`lat = $${params.length}`);
  }
  if (input.lng !== undefined) {
    params.push(input.lng);
    sets.push(`lng = $${params.length}`);
  }

  if (sets.length === 0) return null;

  params.push(id);
  const { rows } = await query(
    `UPDATE locations
     SET ${sets.join(", ")}, updated_at = NOW()
     WHERE id = $${params.length}
     RETURNING id, name, address, status, lat, lng`,
    params
  );
  return rows[0] ?? null;
}

export async function deleteLocation(id: string) {
  const { rows } = await query<{ id: string }>(
    `DELETE FROM locations WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows[0] ?? null;
}

export async function verifyLocation(
  id: string,
  status: "verified" | "rejected" | "needs_revision",
  note: string | null
) {
  const { rows } = await query(
    `UPDATE locations
     SET status = $1::text,
         rejection_note = CASE WHEN $1::text IN ('rejected','needs_revision') THEN $2::text ELSE NULL END,
         verified_at = CASE WHEN $1::text = 'verified' THEN NOW() ELSE verified_at END,
         updated_at = NOW()
     WHERE id = $3::bigint
     RETURNING id, name, status`,
    [status, note, id]
  );
  return rows[0] ?? null;
}

export async function bulkVerifyLocations(
  ids: string[],
  status: "verified" | "rejected" | "needs_revision",
  note: string | null
) {
  if (ids.length === 0) return { updated: 0 };
  const { rowCount } = await query(
    `UPDATE locations
     SET status = $1::text,
         rejection_note = CASE WHEN $1::text IN ('rejected','needs_revision') THEN $2::text ELSE NULL END,
         verified_at = CASE WHEN $1::text = 'verified' THEN NOW() ELSE verified_at END,
         updated_at = NOW()
     WHERE id = ANY($3::bigint[])`,
    [status, note, ids]
  );
  return { updated: rowCount ?? 0 };
}

export interface MapClusterItem {
  code: string;
  name: string;
  level: 1 | 2 | 3 | 4;
  lat: number;
  lng: number;
  total: number;
  marked: number;
  unmarked: number;
}

// Canonical geographic centroids for all 38 Indonesian provinces (Kemendagri 2-digit codes)
// Prevents outlier coordinates in SIMAS from pulling province bubbles into the sea.
const PROVINCE_CENTROIDS: Record<string, [number, number]> = {
  "11": [4.6951, 96.7494],   // Aceh
  "12": [2.1154, 99.5451],   // Sumatera Utara
  "13": [-0.7399, 100.8000], // Sumatera Barat
  "14": [0.2933, 101.7068],  // Riau
  "15": [-1.6101, 103.6131], // Jambi
  "16": [-3.3194, 103.9144], // Sumatera Selatan
  "17": [-3.5778, 102.3464], // Bengkulu
  "18": [-4.5586, 105.4068], // Lampung
  "19": [-2.7411, 106.4406], // Kep. Bangka Belitung
  "21": [0.9167, 104.4500],  // Kepulauan Riau
  "31": [-6.2088, 106.8456], // DKI Jakarta
  "32": [-6.9175, 107.6191], // Jawa Barat
  "33": [-7.1510, 110.1403], // Jawa Tengah
  "34": [-7.7956, 110.3695], // DI Yogyakarta
  "35": [-7.5361, 112.2384], // Jawa Timur
  "36": [-6.4058, 106.0640], // Banten
  "51": [-8.4095, 115.1889], // Bali
  "52": [-8.6529, 117.3616], // Nusa Tenggara Barat
  "53": [-8.6574, 121.0794], // Nusa Tenggara Timur
  "61": [-0.2788, 111.4753], // Kalimantan Barat
  "62": [-1.6815, 113.3824], // Kalimantan Tengah
  "63": [-3.0926, 115.2838], // Kalimantan Selatan
  "64": [0.5387, 116.4194],  // Kalimantan Timur
  "65": [3.0731, 116.0414],  // Kalimantan Utara
  "71": [0.6247, 123.9750],  // Sulawesi Utara
  "72": [-1.4300, 121.4456], // Sulawesi Tengah
  "73": [-3.6688, 119.9741], // Sulawesi Selatan
  "74": [-4.1449, 122.1746], // Sulawesi Tenggara
  "75": [0.6999, 122.4467],  // Gorontalo
  "76": [-2.8441, 119.2321], // Sulawesi Barat
  "81": [-3.2385, 130.1453], // Maluku
  "82": [1.5709, 127.8088],  // Maluku Utara
  "91": [-4.2699, 138.0804], // Papua
  "92": [-1.3361, 133.1747], // Papua Barat
  "93": [-7.4900, 139.6300], // Papua Selatan
  "94": [-3.6700, 136.5000], // Papua Tengah
  "95": [-4.0800, 139.0800], // Papua Pegunungan
  "96": [-0.8800, 131.2600], // Papua Barat Daya
};

const MAP_CLUSTER_CACHE = new Map<
  string,
  {
    expiresAt: number;
    result: {
      renderMode: "cluster";
      rows: never[];
      clusters: MapClusterItem[];
      summary: {
        total: number;
        exact: number;
        kecamatan: number;
        unknown: number;
        marked: number;
        unmarked: number;
      };
      truncated: false;
    };
  }
>();

const MARKED_CTE_SQL = `marked_locs AS (
  SELECT DISTINCT lfv_m.location_id
  FROM location_field_values lfv_m
  JOIN field_definitions fd_m ON fd_m.id = lfv_m.field_id
  WHERE (
    ($1 = 'mosque' AND fd_m.key IN ('level_masjid', 'skor_ipmi_total', 'ipmi_checklist')
      AND (lfv_m.value_text IS NOT NULL OR lfv_m.value_number IS NOT NULL OR lfv_m.value_json IS NOT NULL))
    OR ($1 <> 'mosque' AND fd_m.key IN ('skor_kesiapan', 'level_kesiapan', 'status_binaan')
      AND (lfv_m.value_text IS NOT NULL OR lfv_m.value_number IS NOT NULL))
  )
)`;

export async function listMapPoints(input: {
  type: string;
  region?: string;
  q?: string;
  status?: string;
  marked?: string;
  mode?: "auto" | "cluster" | "points";
  dynamicFilters?: Record<
    string,
    string | string[] | { min?: number; max?: number }
  >;
}) {
  const baseWhere: string[] = [`l.type = $1`];
  const params: unknown[] = [input.type];

  if (input.region) {
    params.push(`${input.region}%`);
    baseWhere.push(`l.region_code LIKE $${params.length}`);
  }
  if (input.status) {
    params.push(input.status);
    baseWhere.push(`l.status = $${params.length}`);
  }
  if (input.q) {
    params.push(`%${input.q}%`);
    baseWhere.push(
      `(l.name ILIKE $${params.length} OR l.address ILIKE $${params.length})`
    );
  }

  if (input.dynamicFilters) {
    for (const [key, val] of Object.entries(input.dynamicFilters)) {
      if (!/^[a-z][a-z0-9_]{1,79}$/.test(key)) continue;

      if (typeof val === "string") {
        const trimmed = val.trim();
        if (!trimmed) continue;
        params.push(key);
        const keyIdx = params.length;
        if (trimmed === "true" || trimmed === "false") {
          params.push(trimmed === "true");
          const boolIdx = params.length;
          params.push(`%${trimmed}%`);
          const likeIdx = params.length;
          baseWhere.push(
            `EXISTS (
              SELECT 1 FROM location_field_values lfv
              JOIN field_definitions fd ON fd.id = lfv.field_id
              WHERE lfv.location_id = l.id AND fd.key = $${keyIdx}
                AND (
                  (fd.field_type = 'boolean' AND lfv.value_boolean = $${boolIdx})
                  OR (fd.field_type <> 'boolean' AND lfv.value_text ILIKE $${likeIdx})
                )
            )`
          );
        } else {
          params.push(`%${trimmed}%`);
          const likeIdx = params.length;
          params.push(trimmed);
          const exactIdx = params.length;
          baseWhere.push(
            `EXISTS (
              SELECT 1 FROM location_field_values lfv
              JOIN field_definitions fd ON fd.id = lfv.field_id
              WHERE lfv.location_id = l.id AND fd.key = $${keyIdx}
                AND (
                  lfv.value_text ILIKE $${likeIdx}
                  OR lfv.value_date::text = $${exactIdx}
                  OR lfv.value_json::text ILIKE $${likeIdx}
                )
            )`
          );
        }
      } else if (Array.isArray(val)) {
        const cleaned = val.map((v) => String(v).trim()).filter(Boolean);
        if (cleaned.length === 0) continue;
        const ipmiConds = buildIpmiChecklistConditions(key, cleaned, params);
        if (ipmiConds !== null) {
          for (const c of ipmiConds) baseWhere.push(c);
          continue;
        }
        params.push(key);
        const keyIdx = params.length;
        params.push(cleaned);
        const arrIdx = params.length;
        baseWhere.push(
          `EXISTS (
            SELECT 1 FROM location_field_values lfv
            JOIN field_definitions fd ON fd.id = lfv.field_id
            WHERE lfv.location_id = l.id AND fd.key = $${keyIdx}
              AND (
                lfv.value_text = ANY($${arrIdx}::text[])
                OR (lfv.value_json IS NOT NULL AND lfv.value_json ?| $${arrIdx}::text[])
              )
          )`
        );
      } else if (val && typeof val === "object") {
        const hasMin = typeof val.min === "number" && Number.isFinite(val.min);
        const hasMax = typeof val.max === "number" && Number.isFinite(val.max);
        if (!hasMin && !hasMax) continue;
        params.push(key);
        const keyIdx = params.length;
        const conds: string[] = [];
        if (hasMin) {
          params.push(val.min);
          conds.push(`lfv.value_number >= $${params.length}`);
        }
        if (hasMax) {
          params.push(val.max);
          conds.push(`lfv.value_number <= $${params.length}`);
        }
        baseWhere.push(
          `EXISTS (
            SELECT 1 FROM location_field_values lfv
            JOIN field_definitions fd ON fd.id = lfv.field_id
            WHERE lfv.location_id = l.id AND fd.key = $${keyIdx}
              AND ${conds.join(" AND ")}
          )`
        );
      }
    }
  }

  const hasDynamic = Boolean(
    input.dynamicFilters && Object.keys(input.dynamicFilters).length > 0
  );
  const requestedMode = input.mode ?? "auto";
  const isUnfilteredNational =
    !input.region &&
    !input.q &&
    !input.status &&
    (!input.marked || input.marked === "all") &&
    !hasDynamic;

  const cacheKey = `${input.type}:${requestedMode}`;
  if (isUnfilteredNational && (requestedMode === "auto" || requestedMode === "cluster")) {
    const cached = MAP_CLUSTER_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
  }

  const baseWhereSql = baseWhere.join(" AND ");
  const pointsWhere = [...baseWhere];
  if (input.marked === "marked") {
    pointsWhere.push(`ml.location_id IS NOT NULL`);
  } else if (input.marked === "unmarked") {
    pointsWhere.push(`ml.location_id IS NULL`);
  }
  const pointsWhereSql = pointsWhere.join(" AND ");

  const summaryRes = await query<{
    total: number;
    exact: number;
    kecamatan: number;
    unknown: number;
    marked: number;
    unmarked: number;
  }>(
    `WITH ${MARKED_CTE_SQL}
     SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE l.geo_precision = 'exact' AND l.lat IS NOT NULL AND l.lng IS NOT NULL)::int AS exact,
       COUNT(*) FILTER (WHERE l.geo_precision = 'kecamatan' AND l.lat IS NOT NULL AND l.lng IS NOT NULL)::int AS kecamatan,
       COUNT(*) FILTER (WHERE l.geo_precision = 'unknown' OR l.lat IS NULL OR l.lng IS NULL)::int AS unknown,
       COUNT(*) FILTER (WHERE ml.location_id IS NOT NULL)::int AS marked,
       COUNT(*) FILTER (WHERE ml.location_id IS NULL)::int AS unmarked
     FROM locations l
     LEFT JOIN marked_locs ml ON ml.location_id = l.id
     WHERE ${baseWhereSql}`,
    params
  );

  const summary = summaryRes.rows[0] ?? {
    total: 0,
    exact: 0,
    kecamatan: 0,
    unknown: 0,
    marked: 0,
    unmarked: 0,
  };

  const regionLen = input.region?.length ?? 0;
  const shouldCluster =
    requestedMode === "cluster" ||
    (requestedMode === "auto" &&
      !input.q &&
      !hasDynamic &&
      regionLen <= 8 &&
      summary.total > 50);

  if (shouldCluster) {
    const clusterLevel: 1 | 2 | 3 | 4 =
      regionLen === 0 ? 1 : regionLen <= 2 ? 2 : regionLen <= 5 ? 3 : 4;
    const prefixLen =
      clusterLevel === 1 ? 2 : clusterLevel === 2 ? 5 : clusterLevel === 3 ? 8 : 13;

    const validCoordFilter = `l.lat IS NOT NULL AND l.lng IS NOT NULL AND l.lat BETWEEN -12 AND 7 AND l.lng BETWEEN 94 AND 142 AND NOT (ABS(l.lat + 1.8015) < 0.03 AND ABS(l.lng - 116.1475) < 0.03)`;

    const clusterRes = await query<{
      code: string;
      name: string | null;
      lat: number | null;
      lng: number | null;
      total: number;
      marked: number;
      unmarked: number;
    }>(
      `WITH ${MARKED_CTE_SQL}
       SELECT
         LEFT(l.region_code, ${prefixLen}) AS code,
         COALESCE(r.name, LEFT(l.region_code, ${prefixLen})) AS name,
         PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY l.lat) FILTER (WHERE ${validCoordFilter})::float8 AS lat,
         PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY l.lng) FILTER (WHERE ${validCoordFilter})::float8 AS lng,
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE ml.location_id IS NOT NULL)::int AS marked,
         COUNT(*) FILTER (WHERE ml.location_id IS NULL)::int AS unmarked
       FROM locations l
       LEFT JOIN marked_locs ml ON ml.location_id = l.id
       LEFT JOIN regions r
         ON r.code = LEFT(l.region_code, ${prefixLen}) AND r.level = ${clusterLevel}
       WHERE ${pointsWhereSql}
         AND l.region_code IS NOT NULL AND LENGTH(l.region_code) >= ${prefixLen}
       GROUP BY LEFT(l.region_code, ${prefixLen}), r.name
       HAVING COUNT(*) > 0
       ORDER BY COUNT(*) DESC`,
      params
    );

    const clusters: MapClusterItem[] = clusterRes.rows
      .map((c) => {
        const canonical =
          clusterLevel === 1 ? PROVINCE_CENTROIDS[c.code] : undefined;
        const provFallback = PROVINCE_CENTROIDS[c.code.slice(0, 2)];
        const lat = canonical
          ? canonical[0]
          : c.lat !== null && Number.isFinite(c.lat)
            ? c.lat
            : provFallback?.[0] ?? NaN;
        const lng = canonical
          ? canonical[1]
          : c.lng !== null && Number.isFinite(c.lng)
            ? c.lng
            : provFallback?.[1] ?? NaN;
        return {
          code: c.code,
          name: c.name || c.code,
          level: clusterLevel,
          lat,
          lng,
          total: c.total,
          marked: c.marked,
          unmarked: c.unmarked,
        };
      })
      .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng));

    const result = {
      renderMode: "cluster" as const,
      rows: [] as never[],
      clusters,
      summary,
      truncated: false as const,
    };

    if (isUnfilteredNational) {
      MAP_CLUSTER_CACHE.set(cacheKey, {
        expiresAt: Date.now() + 60_000,
        result,
      });
    }

    return result;
  }

  const MAX_POINTS = 12000;
  const isNationalUnfiltered =
    !input.region && !input.q && !hasDynamic && summary.total > MAX_POINTS;
  const sampleStep = isNationalUnfiltered
    ? Math.max(2, Math.ceil(summary.total / MAX_POINTS))
    : 1;

  // For national view (>12k rows), sample evenly across all provinces (plus always include marked points)
  // so Sumatra/Java/etc. are never blank, and avoid full-table sort on 320k+ rows.
  const samplingClause =
    sampleStep > 1
      ? `AND ((l.id % ${sampleStep} = 0) OR (ml.location_id IS NOT NULL))`
      : "";

  const pointsRes = await query<{
    id: string;
    name: string;
    lat: number;
    lng: number;
    region_code: string;
    is_marked: boolean;
  }>(
    `WITH ${MARKED_CTE_SQL}
     SELECT l.id::text AS id, l.name, l.lat::float8 AS lat, l.lng::float8 AS lng,
            l.region_code,
            (ml.location_id IS NOT NULL) AS is_marked
     FROM locations l
     LEFT JOIN marked_locs ml ON ml.location_id = l.id
     WHERE ${pointsWhereSql}
       AND l.lat IS NOT NULL AND l.lng IS NOT NULL
       ${samplingClause}
     LIMIT ${MAX_POINTS}`,
    params
  );

  const validRows = pointsRes.rows.filter(
    (p) => validateCoordinate(p.region_code, p.lat, p.lng).valid
  );

  return {
    renderMode: "points" as const,
    rows: validRows,
    clusters: [] as MapClusterItem[],
    summary,
    truncated: isNationalUnfiltered || pointsRes.rows.length >= MAX_POINTS,
  };
}

export async function getLocationDetail(id: string) {
  if (!/^\d+$/.test(id)) return null;

  const [locRes, fieldsRes, photosRes] = await Promise.all([
    query<{
      id: string;
      region_code: string;
      prov_name: string | null;
      kab_name: string | null;
      kec_name: string | null;
      type: string;
      name: string;
      address: string | null;
      lat: number | null;
      lng: number | null;
      geo_precision: string;
      status: string;
      source: string;
      phone: string | null;
      description: string | null;
      simas_card: string | null;
      simas_image_url: string | null;
      created_at: string;
      updated_at: string;
    }>(
      `SELECT l.id::text AS id, l.region_code,
              rp.name AS prov_name,
              rk.name AS kab_name,
              rc.name AS kec_name,
              l.type, l.name, l.address,
              l.lat::float8 AS lat, l.lng::float8 AS lng,
              l.geo_precision, l.status, l.source,
              l.has_photo,
              l.phone, l.description,
              l.external_ref AS simas_card,
              NULL::text AS simas_image_url,
              l.created_at::text AS created_at,
              l.updated_at::text AS updated_at
       FROM locations l
       LEFT JOIN regions rp ON rp.code = LEFT(l.region_code, 2) AND rp.level = 1
       LEFT JOIN regions rk ON rk.code = LEFT(l.region_code, 5) AND rk.level = 2
       LEFT JOIN regions rc ON rc.code = l.region_code
       WHERE l.id = $1`,
      [id]
    ),
    query<{
      key: string;
      label: string;
      group_label: string;
      field_type: string;
      value_text: string | null;
      value_number: string | null;
      value_boolean: boolean | null;
      value_date: string | null;
    }>(
      `SELECT fd.key, fd.label, COALESCE(fd.group_label, 'Umum') AS group_label,
              fd.field_type::text AS field_type,
              lfv.value_text, lfv.value_number::text AS value_number,
              lfv.value_boolean, lfv.value_date::text AS value_date
       FROM location_field_values lfv
       JOIN field_definitions fd ON fd.id = lfv.field_id
       WHERE lfv.location_id = $1
       ORDER BY fd.sort_order ASC, fd.id ASC`,
      [id]
    ),
    query<{
      id: string;
      url: string;
      caption: string | null;
    }>(
      `SELECT id::text AS id, url, caption
       FROM location_photos
       WHERE location_id = $1
       ORDER BY sort_order ASC, id ASC`,
      [id]
    ).catch(() => ({ rows: [] as { id: string; url: string; caption: string | null }[] })),
  ]);

  const location = locRes.rows[0] ?? null;
  if (!location) return null;

  let photos = photosRes.rows;

  // On-demand fetch & cache SIMAS photo URL when location has_photo=true and location_photos is empty
  if (
    photos.length === 0 &&
    location.source === "kemenag_import" &&
    (location as { has_photo?: boolean }).has_photo &&
    location.simas_card
  ) {
    try {
      const endpoint = location.simas_card.startsWith("02.") ? "mushalla" : "masjid";
      const fetchSimasMatch = async (qTerm: string, perPage: number) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        try {
          const res = await fetch(
            `https://simas.kemenag.go.id/api/simas/wilayah/profil/${endpoint}?q=${encodeURIComponent(qTerm)}&perPage=${perPage}`,
            { signal: controller.signal, cache: "no-store" }
          );
          if (!res.ok) return undefined;
          const json = (await res.json()) as {
            data?: Array<{ card?: string; image?: string | null }>;
          };
          return json.data?.find((item) => item.card === location.simas_card);
        } finally {
          clearTimeout(timer);
        }
      };

      // Utamakan pencarian dengan ID unik simas_card agar tidak kalah dengan nama masjid umum
      let match = await fetchSimasMatch(location.simas_card, 5);
      if (!match) {
        match = await fetchSimasMatch(location.name, 20);
      }

      if (match?.image) {
        location.simas_image_url = match.image;
        const ins = await query<{ id: string; url: string; caption: string | null }>(
          `INSERT INTO location_photos (location_id, url, caption, sort_order)
           VALUES ($1, $2, $3, 0)
           RETURNING id::text AS id, url, caption`,
          [id, match.image, "Foto utama (SIMAS Kemenag)"]
        ).catch(() => null);
        if (ins?.rows?.[0]) {
          photos = [ins.rows[0]];
          location.simas_image_url = null;
        }
      } else if (match && !match.image) {
        // Self-healing: data ditemukan di SIMAS tapi ternyata tidak punya foto
        void query(`UPDATE locations SET has_photo = false WHERE id = $1`, [id]).catch(
          () => {}
        );
      }
    } catch {
      // Ignore SIMAS timeout/network errors
    }
  }

  return {
    location,
    fields: fieldsRes.rows,
    photos,
  };
}
