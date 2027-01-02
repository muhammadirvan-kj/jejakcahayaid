import "server-only";
import { query } from "@/lib/db";

export interface ListUsersParams {
  q?: string;
  role?: string;
  active?: string;
  regionPrefix?: string;
  limit: number;
  offset: number;
}

export async function listUsers(input: ListUsersParams) {
  const where: string[] = [];
  const params: unknown[] = [];

  if (input.q) {
    params.push(`%${input.q}%`);
    where.push(
      `(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR r.name ILIKE $${params.length})`
    );
  }
  if (input.role) {
    params.push(input.role);
    where.push(`u.role = $${params.length}`);
  }
  if (input.active === "true" || input.active === "false") {
    params.push(input.active === "true");
    where.push(`u.is_active = $${params.length}`);
  }
  if (input.regionPrefix) {
    params.push(`${input.regionPrefix}%`);
    where.push(`u.region_code LIKE $${params.length}`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const [rowsRes, countRes, summaryRes] = await Promise.all([
    query(
      `SELECT u.id, u.email, u.name, u.role, u.region_code, r.name AS region_name, u.is_active
       FROM users u
       LEFT JOIN regions r ON r.code = u.region_code
       ${whereSql}
       ORDER BY
         CASE u.role
           WHEN 'superadmin' THEN 1
           WHEN 'admin_provinsi' THEN 2
           WHEN 'admin_kabkota' THEN 3
           ELSE 4
         END,
         u.email ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, input.limit, input.offset]
    ),
    query<{ total: number }>(
      `SELECT count(*)::int AS total
       FROM users u
       LEFT JOIN regions r ON r.code = u.region_code
       ${whereSql}`,
      params
    ),
    input.regionPrefix
      ? query<{ role: string; count: number }>(
          `SELECT role, count(*)::int AS count FROM users WHERE region_code LIKE $1 GROUP BY role`,
          [`${input.regionPrefix}%`]
        )
      : query<{ role: string; count: number }>(
          `SELECT role, count(*)::int AS count FROM users GROUP BY role`
        ),
  ]);

  const counts: Record<string, number> = {};
  for (const r of summaryRes.rows) counts[r.role] = r.count;

  return {
    data: rowsRes.rows,
    total: countRes.rows[0]?.total ?? 0,
    counts,
  };
}

export async function getUserById(id: string) {
  const { rows } = await query<{
    id: string;
    email: string;
    name: string;
    role: string;
    region_code: string | null;
    is_active: boolean;
  }>(
    `SELECT id, email, name, role, region_code, is_active FROM users WHERE id = $1 LIMIT 1`,
    [id]
  );
  return rows[0] ?? null;
}

export async function createUser(input: {
  name: string;
  email: string;
  role: string;
  regionCode: string | null;
}) {
  const { rows } = await query(
    `INSERT INTO users (name, email, role, region_code, is_active)
     VALUES ($1, $2, $3, $4, true)
     RETURNING id, name, email, role, region_code, is_active`,
    [input.name, input.email, input.role, input.regionCode]
  );
  return rows[0];
}

export async function updateUser(
  id: string,
  input: {
    name?: string;
    role?: string;
    regionCode?: string | null;
    isActive?: boolean;
  }
) {
  const sets: string[] = [];
  const params: unknown[] = [];

  if (input.name !== undefined) {
    params.push(input.name);
    sets.push(`name = $${params.length}`);
  }
  if (input.role !== undefined) {
    params.push(input.role);
    sets.push(`role = $${params.length}`);
  }
  if (input.regionCode !== undefined) {
    params.push(input.regionCode);
    sets.push(`region_code = $${params.length}`);
  }
  if (input.isActive !== undefined) {
    params.push(input.isActive);
    sets.push(`is_active = $${params.length}`);
  }

  if (sets.length === 0) return null;

  params.push(id);
  const { rows } = await query(
    `UPDATE users
     SET ${sets.join(", ")}, updated_at = NOW()
     WHERE id = $${params.length}
     RETURNING id, name, email, role, region_code, is_active`,
    params
  );
  return rows[0] ?? null;
}

export async function deleteUser(id: string) {
  const { rows } = await query<{ id: string }>(
    `DELETE FROM users WHERE id = $1 RETURNING id`,
    [id]
  );
  return rows[0] ?? null;
}
