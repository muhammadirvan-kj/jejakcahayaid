-- =============================================================================
-- Migration 0003: Cascading OKR Region Targets (okr_region_targets)
-- Memungkinkan alokasi target berbeda-beda per Provinsi, Kab/Kota, dan Kecamatan
-- =============================================================================

CREATE TABLE IF NOT EXISTS okr_region_targets (
    id             BIGSERIAL PRIMARY KEY,
    key_result_id  BIGINT       NOT NULL REFERENCES okr_key_results(id) ON DELETE CASCADE,
    region_code    VARCHAR(20)  NOT NULL REFERENCES regions(code) ON DELETE RESTRICT,
    target_value   NUMERIC(18,4) NOT NULL CHECK (target_value >= 0),
    note           TEXT,
    updated_by     BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (key_result_id, region_code)
);

CREATE INDEX IF NOT EXISTS idx_okr_region_targets_kr            ON okr_region_targets(key_result_id);
CREATE INDEX IF NOT EXISTS idx_okr_region_targets_region        ON okr_region_targets(region_code);
CREATE INDEX IF NOT EXISTS idx_okr_region_targets_region_prefix ON okr_region_targets(region_code varchar_pattern_ops);

DROP TRIGGER IF EXISTS trg_okr_region_targets_updated_at ON okr_region_targets;
CREATE TRIGGER trg_okr_region_targets_updated_at BEFORE UPDATE ON okr_region_targets
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
