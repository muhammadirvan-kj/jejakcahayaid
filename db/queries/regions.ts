import "server-only";
import { query } from "@/lib/db";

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
