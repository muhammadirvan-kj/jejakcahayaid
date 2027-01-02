import "server-only";
import { query } from "@/lib/db";

let tableEnsured = false;

async function ensureAppSettingsTable() {
  if (tableEnsured) return;
  await query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value_json JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_by TEXT
    )
  `);
  tableEnsured = true;
}

export async function getSystemSetting<T>(key: string, fallback: T): Promise<T> {
  await ensureAppSettingsTable();
  const { rows } = await query<{ value_json: T }>(
    `SELECT value_json FROM app_settings WHERE key = $1 LIMIT 1`,
    [key]
  );
  if (rows.length === 0 || rows[0].value_json === undefined || rows[0].value_json === null) {
    return fallback;
  }
  return rows[0].value_json;
}

export async function setSystemSetting<T>(
  key: string,
  value: T,
  updatedBy?: string
): Promise<void> {
  await ensureAppSettingsTable();
  await query(
    `INSERT INTO app_settings (key, value_json, updated_at, updated_by)
     VALUES ($1, $2::jsonb, now(), $3)
     ON CONFLICT (key) DO UPDATE
       SET value_json = EXCLUDED.value_json,
           updated_at = now(),
           updated_by = EXCLUDED.updated_by`,
    [key, JSON.stringify(value), updatedBy ?? null]
  );
}

export async function getAutoVerifyNewLocations(): Promise<boolean> {
  const val = await getSystemSetting<boolean>("auto_verify_new_locations", true);
  return Boolean(val);
}
