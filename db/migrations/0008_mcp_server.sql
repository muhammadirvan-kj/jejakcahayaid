-- Migration: Remote MCP Server API Keys & Audit Logs

CREATE TABLE IF NOT EXISTS mcp_api_keys (
  id             BIGSERIAL PRIMARY KEY,
  partner_name   TEXT NOT NULL UNIQUE,
  description    TEXT,
  key_prefix     VARCHAR(24) NOT NULL,
  key_hash       VARCHAR(64) NOT NULL UNIQUE,
  scopes         TEXT[] NOT NULL DEFAULT ARRAY['locations:read', 'stats:read', 'collaborations:read', 'okr:read'],
  region_scope   TEXT,
  include_pii    BOOLEAN NOT NULL DEFAULT false,
  is_active      BOOLEAN NOT NULL DEFAULT true,
  last_used_at   TIMESTAMPTZ,
  expires_at     TIMESTAMPTZ,
  created_by     BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS mcp_audit_logs (
  id             BIGSERIAL PRIMARY KEY,
  api_key_id     BIGINT REFERENCES mcp_api_keys(id) ON DELETE SET NULL,
  partner_name   TEXT NOT NULL,
  method         TEXT NOT NULL,
  tool_name      TEXT,
  args_summary   JSONB,
  status         VARCHAR(20) NOT NULL DEFAULT 'ok',
  duration_ms    INT,
  ip_address     TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mcp_api_keys_hash ON mcp_api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_mcp_audit_logs_partner ON mcp_audit_logs(partner_name, created_at DESC);
