import { query } from "@/lib/db";

export type CollaborationCategory = "KO" | "WA" | "MA";
export type CollaborationLevel = "nasional" | "provinsi" | "kabkota";

export interface CollaborationRow {
  id: string;
  institution_name: string;
  category: CollaborationCategory;
  level: CollaborationLevel;
  region_code: string | null;
  prov_code: string | null;
  prov_name: string | null;
  kab_name: string | null;
  contact_name: string;
  contact_phone: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ListCollaborationsFilter {
  q?: string;
  category?: string;
  level?: string;
  provCode?: string;
  kabCode?: string;
  /** Role-based isolation */
  scopeRole: "national" | "provinsi" | "kabkota";
  scopeRegionCode?: string | null;
  limit?: number;
  offset?: number;
}

function buildWhereClause(filter: ListCollaborationsFilter): {
  whereSql: string;
  params: unknown[];
} {
  const conds: string[] = [];
  const params: unknown[] = [];

  // Strict hierarchical isolation
  if (filter.scopeRole === "provinsi" && filter.scopeRegionCode) {
    params.push(`${filter.scopeRegionCode}%`);
    conds.push(`c.level IN ('provinsi', 'kabkota')`);
    conds.push(`c.region_code LIKE $${params.length}`);
  } else if (filter.scopeRole === "kabkota" && filter.scopeRegionCode) {
    params.push(filter.scopeRegionCode);
    conds.push(`c.level = 'kabkota'`);
    conds.push(`c.region_code = $${params.length}`);
  }

  if (filter.category && ["KO", "WA", "MA"].includes(filter.category)) {
    params.push(filter.category);
    conds.push(`c.category = $${params.length}`);
  }

  if (
    filter.level &&
    ["nasional", "provinsi", "kabkota"].includes(filter.level)
  ) {
    params.push(filter.level);
    conds.push(`c.level = $${params.length}`);
  }

  if (filter.kabCode) {
    params.push(filter.kabCode);
    conds.push(`c.region_code = $${params.length}`);
  } else if (filter.provCode) {
    params.push(`${filter.provCode}%`);
    conds.push(`c.region_code LIKE $${params.length}`);
  }

  if (filter.q) {
    params.push(`%${filter.q}%`);
    conds.push(
      `(c.institution_name ILIKE $${params.length} OR c.contact_name ILIKE $${params.length} OR COALESCE(c.contact_phone, '') ILIKE $${params.length} OR COALESCE(c.notes, '') ILIKE $${params.length})`
    );
  }

  return {
    whereSql: conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "",
    params,
  };
}

export async function listCollaborations(filter: ListCollaborationsFilter) {
  const { whereSql, params } = buildWhereClause(filter);
  const limit = filter.limit ?? 20;
  const offset = filter.offset ?? 0;

  const [countRes, summaryRes, dataRes] = await Promise.all([
    query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM collaborations c ${whereSql}`,
      params
    ),
    query<{
      total: number;
      nasional: number;
      provinsi: number;
      kabkota: number;
      ko: number;
      wa: number;
      ma: number;
    }>(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE c.level = 'nasional')::int AS nasional,
         COUNT(*) FILTER (WHERE c.level = 'provinsi')::int AS provinsi,
         COUNT(*) FILTER (WHERE c.level = 'kabkota')::int AS kabkota,
         COUNT(*) FILTER (WHERE c.category = 'KO')::int AS ko,
         COUNT(*) FILTER (WHERE c.category = 'WA')::int AS wa,
         COUNT(*) FILTER (WHERE c.category = 'MA')::int AS ma
       FROM collaborations c
       ${whereSql}`,
      params
    ),
    query<CollaborationRow>(
      `SELECT
         c.id::text AS id,
         c.institution_name,
         c.category,
         c.level,
         c.region_code,
         CASE WHEN c.region_code IS NOT NULL THEN LEFT(c.region_code, 2) ELSE NULL END AS prov_code,
         rp.name AS prov_name,
         rk.name AS kab_name,
         c.contact_name,
         c.contact_phone,
         c.notes,
         c.created_at::text AS created_at,
         c.updated_at::text AS updated_at
       FROM collaborations c
       LEFT JOIN regions rp ON rp.code = LEFT(c.region_code, 2) AND rp.level = 1
       LEFT JOIN regions rk ON rk.code = LEFT(c.region_code, 5) AND rk.level = 2
       ${whereSql}
       ORDER BY c.updated_at DESC, c.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  return {
    data: dataRes.rows,
    total: countRes.rows[0]?.total ?? 0,
    summary: summaryRes.rows[0] ?? {
      total: 0,
      nasional: 0,
      provinsi: 0,
      kabkota: 0,
      ko: 0,
      wa: 0,
      ma: 0,
    },
  };
}

export async function exportCollaborations(
  filter: Omit<ListCollaborationsFilter, "limit" | "offset">
) {
  const { whereSql, params } = buildWhereClause(filter);
  const { rows } = await query<CollaborationRow>(
    `SELECT
       c.id::text AS id,
       c.institution_name,
       c.category,
       c.level,
       c.region_code,
       CASE WHEN c.region_code IS NOT NULL THEN LEFT(c.region_code, 2) ELSE NULL END AS prov_code,
       rp.name AS prov_name,
       rk.name AS kab_name,
       c.contact_name,
       c.contact_phone,
       c.notes,
       c.created_at::text AS created_at,
       c.updated_at::text AS updated_at
     FROM collaborations c
     LEFT JOIN regions rp ON rp.code = LEFT(c.region_code, 2) AND rp.level = 1
     LEFT JOIN regions rk ON rk.code = LEFT(c.region_code, 5) AND rk.level = 2
     ${whereSql}
     ORDER BY
       CASE c.level WHEN 'nasional' THEN 1 WHEN 'provinsi' THEN 2 ELSE 3 END,
       c.region_code ASC NULLS FIRST,
       c.institution_name ASC`,
    params
  );
  return rows;
}

export async function getCollaborationById(id: string) {
  if (!/^\d+$/.test(id)) return null;
  const { rows } = await query<CollaborationRow>(
    `SELECT
       c.id::text AS id,
       c.institution_name,
       c.category,
       c.level,
       c.region_code,
       CASE WHEN c.region_code IS NOT NULL THEN LEFT(c.region_code, 2) ELSE NULL END AS prov_code,
       rp.name AS prov_name,
       rk.name AS kab_name,
       c.contact_name,
       c.contact_phone,
       c.notes,
       c.created_at::text AS created_at,
       c.updated_at::text AS updated_at
     FROM collaborations c
     LEFT JOIN regions rp ON rp.code = LEFT(c.region_code, 2) AND rp.level = 1
     LEFT JOIN regions rk ON rk.code = LEFT(c.region_code, 5) AND rk.level = 2
     WHERE c.id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

export async function createCollaboration(input: {
  institutionName: string;
  category: CollaborationCategory;
  level: CollaborationLevel;
  regionCode: string | null;
  contactName: string;
  contactPhone: string | null;
  notes: string | null;
  userEmail?: string | null;
}) {
  let createdBy: string | null = null;
  if (input.userEmail) {
    const uRes = await query<{ id: string }>(
      `SELECT id::text AS id FROM users WHERE email = $1 LIMIT 1`,
      [input.userEmail]
    );
    createdBy = uRes.rows[0]?.id ?? null;
  }

  const { rows } = await query<{ id: string }>(
    `INSERT INTO collaborations
       (institution_name, category, level, region_code, contact_name, contact_phone, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id::text AS id`,
    [
      input.institutionName,
      input.category,
      input.level,
      input.regionCode,
      input.contactName,
      input.contactPhone,
      input.notes,
      createdBy,
    ]
  );
  return getCollaborationById(rows[0].id);
}

export async function updateCollaboration(
  id: string,
  input: {
    institutionName: string;
    category: CollaborationCategory;
    level: CollaborationLevel;
    regionCode: string | null;
    contactName: string;
    contactPhone: string | null;
    notes: string | null;
  }
) {
  const { rows } = await query<{ id: string }>(
    `UPDATE collaborations
     SET institution_name = $1,
         category = $2,
         level = $3,
         region_code = $4,
         contact_name = $5,
         contact_phone = $6,
         notes = $7,
         updated_at = NOW()
     WHERE id = $8
     RETURNING id::text AS id`,
    [
      input.institutionName,
      input.category,
      input.level,
      input.regionCode,
      input.contactName,
      input.contactPhone,
      input.notes,
      id,
    ]
  );
  if (!rows[0]) return null;
  return getCollaborationById(rows[0].id);
}

export async function deleteCollaboration(id: string) {
  const { rows } = await query<{ id: string }>(
    `DELETE FROM collaborations WHERE id = $1 RETURNING id::text AS id`,
    [id]
  );
  return rows[0] ?? null;
}
