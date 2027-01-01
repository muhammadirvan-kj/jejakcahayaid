import "server-only";
import { query } from "@/lib/db";

export interface RegionRow {
  code: string;
  parent_code: string | null;
  name: string;
  level: number;
  type: string;
  lat: number | null;
  lng: number | null;
  population: number | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export async function listRegions(parentCode: string | null) {
  if (!parentCode) {
    const { rows } = await query(
      `SELECT code, name, level, type, lat, lng
       FROM regions
       WHERE level = 1 AND is_active = true
       ORDER BY name ASC`
    );
    return rows;
  }

  const { rows } = await query(
    `SELECT code, name, level, type, lat, lng
     FROM regions
     WHERE parent_code = $1 AND is_active = true
     ORDER BY name ASC`,
    [parentCode]
  );
  return rows;
}

export async function searchRegionsAdmin(params: {
  q?: string;
  level?: number;
  parentCode?: string;
  includeInactive?: boolean;
  limit?: number;
  offset?: number;
}) {
  const conds: string[] = [];
  const values: unknown[] = [];

  if (!params.includeInactive) {
    conds.push("is_active = true");
  }
  if (params.level && params.level >= 1 && params.level <= 4) {
    values.push(params.level);
    conds.push(`level = $${values.length}`);
  }
  if (params.parentCode) {
    values.push(params.parentCode);
    conds.push(`parent_code = $${values.length}`);
  }
  if (params.q && params.q.trim()) {
    values.push(`%${params.q.trim()}%`);
    conds.push(`(code ILIKE $${values.length} OR name ILIKE $${values.length})`);
  }

  const whereSql = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
  const offset = Math.max(params.offset ?? 0, 0);

  const countRes = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM regions ${whereSql}`,
    values
  );

  const listRes = await query<RegionRow>(
    `SELECT code, parent_code, name, level, type,
            lat::float8 AS lat, lng::float8 AS lng,
            population, is_active, created_at, updated_at
     FROM regions
     ${whereSql}
     ORDER BY level ASC, code ASC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, limit, offset]
  );

  return {
    rows: listRes.rows,
    total: countRes.rows[0]?.total ?? 0,
  };
}

export async function getRegionByCode(code: string): Promise<RegionRow | null> {
  const { rows } = await query<RegionRow>(
    `SELECT code, parent_code, name, level, type,
            lat::float8 AS lat, lng::float8 AS lng,
            population, is_active, created_at, updated_at
     FROM regions
     WHERE code = $1
     LIMIT 1`,
    [code]
  );
  return rows[0] ?? null;
}

export async function createRegion(input: {
  code: string;
  parent_code: string | null;
  name: string;
  level: number;
  type: string;
  lat: number | null;
  lng: number | null;
  population: number | null;
  is_active: boolean;
}): Promise<RegionRow> {
  const { rows } = await query<RegionRow>(
    `INSERT INTO regions (code, parent_code, name, level, type, lat, lng, population, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING code, parent_code, name, level, type,
               lat::float8 AS lat, lng::float8 AS lng,
               population, is_active, created_at, updated_at`,
    [
      input.code,
      input.parent_code,
      input.name,
      input.level,
      input.type,
      input.lat,
      input.lng,
      input.population,
      input.is_active,
    ]
  );
  return rows[0];
}

export async function updateRegion(
  code: string,
  input: {
    parent_code?: string | null;
    name?: string;
    level?: number;
    type?: string;
    lat?: number | null;
    lng?: number | null;
    population?: number | null;
    is_active?: boolean;
  }
): Promise<RegionRow | null> {
  const sets: string[] = [];
  const values: unknown[] = [];

  if (input.parent_code !== undefined) {
    values.push(input.parent_code);
    sets.push(`parent_code = $${values.length}`);
  }
  if (input.name !== undefined) {
    values.push(input.name);
    sets.push(`name = $${values.length}`);
  }
  if (input.level !== undefined) {
    values.push(input.level);
    sets.push(`level = $${values.length}`);
  }
  if (input.type !== undefined) {
    values.push(input.type);
    sets.push(`type = $${values.length}`);
  }
  if (input.lat !== undefined) {
    values.push(input.lat);
    sets.push(`lat = $${values.length}`);
  }
  if (input.lng !== undefined) {
    values.push(input.lng);
    sets.push(`lng = $${values.length}`);
  }
  if (input.population !== undefined) {
    values.push(input.population);
    sets.push(`population = $${values.length}`);
  }
  if (input.is_active !== undefined) {
    values.push(input.is_active);
    sets.push(`is_active = $${values.length}`);
  }

  if (sets.length === 0) {
    return getRegionByCode(code);
  }

  sets.push("updated_at = NOW()");
  values.push(code);

  const { rows } = await query<RegionRow>(
    `UPDATE regions
     SET ${sets.join(", ")}
     WHERE code = $${values.length}
     RETURNING code, parent_code, name, level, type,
               lat::float8 AS lat, lng::float8 AS lng,
               population, is_active, created_at, updated_at`,
    values
  );
  return rows[0] ?? null;
}

export async function deleteRegion(code: string): Promise<{ deleted: boolean; reason?: string }> {
  const childCheck = await query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM regions WHERE parent_code = $1`,
    [code]
  );
  if ((childCheck.rows[0]?.cnt ?? 0) > 0) {
    return {
      deleted: false,
      reason: `Wilayah tidak dapat dihapus karena masih memiliki ${childCheck.rows[0].cnt} sub-wilayah. Nonaktifkan saja jika tidak dipakai.`,
    };
  }

  const locCheck = await query<{ cnt: number }>(
    `SELECT COUNT(*)::int AS cnt FROM locations WHERE region_code = $1`,
    [code]
  );
  if ((locCheck.rows[0]?.cnt ?? 0) > 0) {
    return {
      deleted: false,
      reason: `Wilayah tidak dapat dihapus karena masih digunakan oleh ${locCheck.rows[0].cnt} data lokasi. Nonaktifkan saja jika tidak dipakai.`,
    };
  }

  const res = await query(`DELETE FROM regions WHERE code = $1`, [code]);
  return { deleted: (res.rowCount ?? 0) > 0 };
}
