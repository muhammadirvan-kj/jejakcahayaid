import "server-only";
import { query } from "@/lib/db";

export interface SdmPositionRow {
  id: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

export async function listSdmPositions(activeOnly = false) {
  const where = activeOnly ? "WHERE is_active = true" : "";
  const { rows } = await query<SdmPositionRow>(
    `SELECT id::text AS id, name, description, sort_order, is_active
     FROM sdm_positions
     ${where}
     ORDER BY sort_order ASC, name ASC`
  );
  return rows;
}

export async function createSdmPosition(input: {
  name: string;
  description: string | null;
  sortOrder: number;
}) {
  const { rows } = await query<SdmPositionRow>(
    `INSERT INTO sdm_positions (name, description, sort_order, is_active)
     VALUES ($1, $2, $3, true)
     RETURNING id::text AS id, name, description, sort_order, is_active`,
    [input.name, input.description, input.sortOrder]
  );
  return rows[0];
}

export async function updateSdmPosition(
  id: string,
  input: {
    name?: string;
    description?: string | null;
    sortOrder?: number;
    isActive?: boolean;
  }
) {
  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`name = $${params.length}`);
  }
  if (input.description !== undefined) {
    params.push(input.description);
    sets.push(`description = $${params.length}`);
  }
  if (input.sortOrder !== undefined) {
    params.push(input.sortOrder);
    sets.push(`sort_order = $${params.length}`);
  }
  if (input.isActive !== undefined) {
    params.push(input.isActive);
    sets.push(`is_active = $${params.length}`);
  }

  if (sets.length === 0) return null;

  params.push(id);
  const { rows } = await query<SdmPositionRow>(
    `UPDATE sdm_positions
     SET ${sets.join(", ")}, updated_at = NOW()
     WHERE id = $${params.length}
     RETURNING id::text AS id, name, description, sort_order, is_active`,
    params
  );
  return rows[0] ?? null;
}

export async function deleteSdmPosition(id: string) {
  const { rows } = await query<{ id: string }>(
    `DELETE FROM sdm_positions WHERE id = $1 RETURNING id::text AS id`,
    [id]
  );
  return rows[0] ?? null;
}

export interface ListSdmParams {
  q?: string;
  provCode?: string;
  kabCode?: string;
  positionId?: string;
  gender?: string;
  limit: number;
  offset: number;
}

export async function listRegionalSdm(input: ListSdmParams) {
  const where: string[] = [];
  const params: unknown[] = [];

  if (input.q) {
    params.push(`%${input.q}%`);
    where.push(
      `(s.full_name ILIKE $${params.length} OR COALESCE(s.phone,'') ILIKE $${params.length} OR COALESCE(s.notes,'') ILIKE $${params.length} OR r.name ILIKE $${params.length})`
    );
  }
  if (input.kabCode) {
    params.push(input.kabCode);
    where.push(`s.region_code = $${params.length}`);
  } else if (input.provCode) {
    params.push(input.provCode);
    params.push(`${input.provCode}.%`);
    where.push(
      `(s.region_code = $${params.length - 1} OR s.region_code LIKE $${params.length})`
    );
  }
  if (input.positionId) {
    params.push(input.positionId);
    where.push(`s.position_id = $${params.length}`);
  }
  if (input.gender === "L" || input.gender === "P") {
    params.push(input.gender);
    where.push(`s.gender = $${params.length}`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [rowsRes, countRes, summaryRes] = await Promise.all([
    query(
      `SELECT s.id::text AS id, s.region_code,
              r.name AS region_name,
              rp.name AS prov_name,
              s.full_name, s.gender, s.phone,
              s.position_id::text AS position_id,
              p.name AS position_name,
              s.notes, s.is_active, s.created_at
       FROM regional_sdm s
       JOIN sdm_positions p ON p.id = s.position_id
       LEFT JOIN regions r ON r.code = s.region_code
       LEFT JOIN regions rp ON rp.code = LEFT(s.region_code, 2) AND rp.level = 1
       ${whereSql}
       ORDER BY s.created_at DESC, s.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, input.limit, input.offset]
    ),
    query<{ total: number }>(
      `SELECT count(*)::int AS total
       FROM regional_sdm s
       LEFT JOIN regions r ON r.code = s.region_code
       ${whereSql}`,
      params
    ),
    query<{ total: number; male: number; female: number }>(
      `SELECT
         count(*)::int AS total,
         count(*) FILTER (WHERE gender = 'L')::int AS male,
         count(*) FILTER (WHERE gender = 'P')::int AS female
       FROM regional_sdm`
    ),
  ]);

  return {
    data: rowsRes.rows,
    total: countRes.rows[0]?.total ?? 0,
    summary: summaryRes.rows[0] ?? { total: 0, male: 0, female: 0 },
  };
}

export async function getSdmRegionCode(id: string): Promise<string | null> {
  const { rows } = await query<{ region_code: string }>(
    `SELECT region_code FROM regional_sdm WHERE id = $1`,
    [id]
  );
  return rows[0]?.region_code ?? null;
}

export async function createRegionalSdm(input: {
  regionCode: string;
  fullName: string;
  gender: "L" | "P";
  phone: string | null;
  positionId: string;
  notes: string | null;
}) {
  const { rows } = await query(
    `INSERT INTO regional_sdm (region_code, full_name, gender, phone, position_id, notes, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, true)
     RETURNING id::text AS id, region_code, full_name, gender, phone, position_id::text AS position_id, notes, is_active`,
    [
      input.regionCode,
      input.fullName,
      input.gender,
      input.phone,
      input.positionId,
      input.notes,
    ]
  );
  return rows[0];
}

export async function updateRegionalSdm(
  id: string,
  input: {
    regionCode?: string;
    fullName?: string;
    gender?: "L" | "P";
    phone?: string | null;
    positionId?: string;
    notes?: string | null;
    isActive?: boolean;
  }
) {
  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.regionCode !== undefined) {
    params.push(input.regionCode);
    sets.push(`region_code = $${params.length}`);
  }
  if (input.fullName !== undefined) {
    params.push(input.fullName);
    sets.push(`full_name = $${params.length}`);
  }
  if (input.gender !== undefined) {
    params.push(input.gender);
    sets.push(`gender = $${params.length}`);
  }
  if (input.phone !== undefined) {
    params.push(input.phone);
    sets.push(`phone = $${params.length}`);
  }
  if (input.positionId !== undefined) {
    params.push(input.positionId);
    sets.push(`position_id = $${params.length}`);
  }
  if (input.notes !== undefined) {
    params.push(input.notes);
    sets.push(`notes = $${params.length}`);
  }
  if (input.isActive !== undefined) {
    params.push(input.isActive);
    sets.push(`is_active = $${params.length}`);
  }

  if (sets.length === 0) return null;

  params.push(id);
  const { rows } = await query(
    `UPDATE regional_sdm
     SET ${sets.join(", ")}, updated_at = NOW()
     WHERE id = $${params.length}
     RETURNING id::text AS id, region_code, full_name, gender, phone, position_id::text AS position_id, notes, is_active`,
    params
  );
  return rows[0] ?? null;
}

export async function deleteRegionalSdm(id: string) {
  const { rows } = await query<{ id: string }>(
    `DELETE FROM regional_sdm WHERE id = $1 RETURNING id::text AS id`,
    [id]
  );
  return rows[0] ?? null;
}
