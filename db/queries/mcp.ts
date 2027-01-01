import crypto from "crypto";
import { query } from "@/lib/db";

export interface McpApiKeyRecord {
  id: string;
  partner_name: string;
  description: string | null;
  key_prefix: string;
  scopes: string[];
  region_scope: string | null;
  include_pii: boolean;
  is_active: boolean;
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export function hashMcpKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function generateMcpKey(): { rawKey: string; prefix: string; hash: string } {
  const token = crypto.randomBytes(24).toString("base64url");
  const rawKey = `jc_mcp_${token}`;
  const prefix = rawKey.slice(0, 14);
  const hash = hashMcpKey(rawKey);
  return { rawKey, prefix, hash };
}

export async function verifyMcpApiKey(rawKey: string): Promise<McpApiKeyRecord | null> {
  if (!rawKey || !rawKey.startsWith("jc_mcp_")) return null;
  const hash = hashMcpKey(rawKey);
  const { rows } = await query<McpApiKeyRecord>(
    `SELECT id::text AS id, partner_name, description, key_prefix, scopes,
            region_scope, include_pii, is_active,
            last_used_at::text AS last_used_at,
            expires_at::text AS expires_at,
            created_at::text AS created_at
     FROM mcp_api_keys
     WHERE key_hash = $1
       AND is_active = true
       AND (expires_at IS NULL OR expires_at > NOW())
     LIMIT 1`,
    [hash]
  );
  const rec = rows[0] ?? null;
  if (rec) {
    // Fire-and-forget update last_used_at
    query(`UPDATE mcp_api_keys SET last_used_at = NOW() WHERE id = $1`, [rec.id]).catch(
      () => {}
    );
  }
  return rec;
}

export async function logMcpAudit(input: {
  apiKeyId: string | null;
  partnerName: string;
  method: string;
  toolName?: string | null;
  argsSummary?: Record<string, unknown> | null;
  status: "ok" | "error" | "denied";
  durationMs: number;
  ipAddress?: string | null;
}) {
  await query(
    `INSERT INTO mcp_audit_logs
       (api_key_id, partner_name, method, tool_name, args_summary, status, duration_ms, ip_address)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)`,
    [
      input.apiKeyId,
      input.partnerName,
      input.method,
      input.toolName ?? null,
      input.argsSummary ? JSON.stringify(input.argsSummary) : null,
      input.status,
      input.durationMs,
      input.ipAddress ?? null,
    ]
  ).catch(() => {});
}

export async function listMcpApiKeys() {
  const { rows } = await query<McpApiKeyRecord>(
    `SELECT id::text AS id, partner_name, description, key_prefix, scopes,
            region_scope, include_pii, is_active,
            last_used_at::text AS last_used_at,
            expires_at::text AS expires_at,
            created_at::text AS created_at
     FROM mcp_api_keys
     ORDER BY created_at DESC`
  );
  return rows;
}

export async function listRecentMcpAuditLogs(limit = 50) {
  const { rows } = await query<{
    id: string;
    partner_name: string;
    method: string;
    tool_name: string | null;
    status: string;
    duration_ms: number | null;
    created_at: string;
  }>(
    `SELECT id::text AS id, partner_name, method, tool_name, status, duration_ms,
            created_at::text AS created_at
     FROM mcp_audit_logs
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit]
  );
  return rows;
}

export async function createMcpApiKey(input: {
  partnerName: string;
  description: string | null;
  scopes: string[];
  regionScope: string | null;
  includePii: boolean;
  userEmail?: string | null;
}) {
  const { rawKey, prefix, hash } = generateMcpKey();
  let createdBy: string | null = null;
  if (input.userEmail) {
    const uRes = await query<{ id: string }>(
      `SELECT id::text AS id FROM users WHERE email = $1 LIMIT 1`,
      [input.userEmail]
    );
    createdBy = uRes.rows[0]?.id ?? null;
  }

  const { rows } = await query<McpApiKeyRecord>(
    `INSERT INTO mcp_api_keys
       (partner_name, description, key_prefix, key_hash, scopes, region_scope, include_pii, created_by)
     VALUES ($1, $2, $3, $4, $5::text[], $6, $7, $8)
     RETURNING id::text AS id, partner_name, description, key_prefix, scopes,
               region_scope, include_pii, is_active,
               last_used_at::text AS last_used_at,
               expires_at::text AS expires_at,
               created_at::text AS created_at`,
    [
      input.partnerName,
      input.description,
      prefix,
      hash,
      input.scopes,
      input.regionScope,
      input.includePii,
      createdBy,
    ]
  );

  return { record: rows[0], rawKey };
}

export async function toggleMcpApiKey(id: string, isActive: boolean) {
  const { rows } = await query<McpApiKeyRecord>(
    `UPDATE mcp_api_keys
     SET is_active = $1, updated_at = NOW()
     WHERE id = $2
     RETURNING id::text AS id, partner_name, description, key_prefix, scopes,
               region_scope, include_pii, is_active,
               last_used_at::text AS last_used_at,
               expires_at::text AS expires_at,
               created_at::text AS created_at`,
    [isActive, id]
  );
  return rows[0] ?? null;
}

export async function deleteMcpApiKey(id: string) {
  const { rows } = await query<{ id: string }>(
    `DELETE FROM mcp_api_keys WHERE id = $1 RETURNING id::text AS id`,
    [id]
  );
  return rows[0] ?? null;
}
