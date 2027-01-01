-- Migration: Data Kolaborasi (Berjenjang & Terisolasi: Nasional, Provinsi, Kota/Kabupaten)

CREATE TABLE IF NOT EXISTS collaborations (
  id               BIGSERIAL PRIMARY KEY,
  institution_name TEXT NOT NULL,
  category         VARCHAR(10) NOT NULL CHECK (category IN ('KO', 'WA', 'MA')),
  level            VARCHAR(20) NOT NULL CHECK (level IN ('nasional', 'provinsi', 'kabkota')),
  region_code      TEXT REFERENCES regions(code) ON UPDATE CASCADE,
  contact_name     TEXT NOT NULL,
  contact_phone    TEXT,
  notes            TEXT,
  created_by       BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_collab_level_region CHECK (
    (level = 'nasional' AND region_code IS NULL)
    OR (level = 'provinsi' AND region_code IS NOT NULL AND LENGTH(region_code) = 2)
    OR (level = 'kabkota' AND region_code IS NOT NULL AND LENGTH(region_code) >= 5)
  )
);

CREATE INDEX IF NOT EXISTS idx_collaborations_level ON collaborations(level);
CREATE INDEX IF NOT EXISTS idx_collaborations_category ON collaborations(category);
CREATE INDEX IF NOT EXISTS idx_collaborations_region ON collaborations(region_code);
