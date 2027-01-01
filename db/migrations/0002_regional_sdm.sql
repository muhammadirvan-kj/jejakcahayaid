-- Migration: Master Jabatan SDM (sdm_positions) & Data SDM Wilayah (regional_sdm)
-- Standalone from users table, linked to regions(code)

CREATE TABLE IF NOT EXISTS sdm_positions (
  id          BIGSERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order  INT NOT NULL DEFAULT 100,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS regional_sdm (
  id          BIGSERIAL PRIMARY KEY,
  region_code TEXT NOT NULL REFERENCES regions(code) ON UPDATE CASCADE,
  full_name   TEXT NOT NULL,
  gender      CHAR(1) NOT NULL CHECK (gender IN ('L', 'P')),
  phone       TEXT,
  position_id BIGINT NOT NULL REFERENCES sdm_positions(id) ON DELETE RESTRICT,
  notes       TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_regional_sdm_region ON regional_sdm(region_code);
CREATE INDEX IF NOT EXISTS idx_regional_sdm_position ON regional_sdm(position_id);
CREATE INDEX IF NOT EXISTS idx_regional_sdm_gender ON regional_sdm(gender);

-- Seed default uniform positions (idempotent)
INSERT INTO sdm_positions (name, description, sort_order) VALUES
  ('Ketua', 'Pimpinan utama tingkat provinsi atau kabupaten/kota', 10),
  ('Wakil Ketua', 'Wakil pimpinan tingkat provinsi atau kabupaten/kota', 20),
  ('Sekretaris', 'Penanggung jawab administrasi dan kesekretariatan', 30),
  ('Bendahara', 'Penanggung jawab keuangan dan pelaporan dana', 40),
  ('Koordinator Bidang', 'Koordinator program atau bidang kerja', 50),
  ('Staf / Relawan', 'Anggota pelaksana atau relawan lapangan', 60)
ON CONFLICT (name) DO NOTHING;
