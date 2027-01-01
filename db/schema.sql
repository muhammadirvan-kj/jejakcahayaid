-- =============================================================================
-- Jejak Cahaya (SPSN) — Struktur Database PostgreSQL 18 (Neon Serverless)
-- Referensi DDL lengkap & konsisten dengan docs/erd.md.
--
-- Catatan:
--  * Sumber migrasi resmi di repo adalah db/schema.ts (Drizzle) -> db/migrations/*.sql.
--    File ini adalah DDL kanonik untuk review/manual apply (psql -f db/schema.sql).
--  * Runtime memakai raw SQL di db/queries/*.ts (Drizzle tidak dipakai untuk query).
--  * Seed data (regions 91.599 baris, users 110 akun Workspace) dijalankan oleh
--    `npm run db:seed` (db/seed/*.ts), bukan oleh file ini.
--  * Password role ai_readonly diatur di luar repo (lihat bagian akhir).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Fungsi umum: updated_at otomatis
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Master wilayah (Kemendagri 2025) — 91.599 baris
-- -----------------------------------------------------------------------------
CREATE TABLE regions (
    code         VARCHAR(20)  PRIMARY KEY,       -- kode Kemendagri (kunci alami, tanpa id surrogate)
    parent_code  VARCHAR(20)  REFERENCES regions(code) ON DELETE RESTRICT,
    name         VARCHAR(150) NOT NULL,
    level        SMALLINT     NOT NULL CHECK (level BETWEEN 1 AND 4),
    -- 1=Provinsi, 2=Kabupaten/Kota, 3=Kecamatan, 4=Desa/Kelurahan
    type         VARCHAR(30)  NOT NULL
        CHECK (type IN ('provinsi','kabupaten','kota','kecamatan','desa','kelurahan')),
    lat          NUMERIC(10,7),   -- centroid wilayah (level 1-2 dari dataset; level 3 dapat diisi hasil geocoding)
    lng          NUMERIC(10,7),
    population   INTEGER,
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_regions_parent_code ON regions(parent_code);
CREATE INDEX idx_regions_level       ON regions(level);
CREATE INDEX idx_regions_code_level  ON regions(code, level);
CREATE INDEX idx_regions_code_prefix ON regions(code varchar_pattern_ops);
CREATE INDEX idx_regions_name_fts    ON regions USING gin(to_tsvector('indonesian', name));

CREATE TRIGGER trg_regions_updated_at BEFORE UPDATE ON regions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Pengguna (tanpa password; login OTP; invite-only)
-- -----------------------------------------------------------------------------
CREATE TABLE users (
    id              BIGSERIAL PRIMARY KEY,
    email           VARCHAR(255) NOT NULL UNIQUE,     -- disimpan lowercase
    name            VARCHAR(150) NOT NULL,
    role            VARCHAR(30)  NOT NULL DEFAULT 'kontributor'
        CHECK (role IN ('superadmin','admin_nasional','admin_provinsi','admin_kabkota','kontributor','viewer')),
    region_code     VARCHAR(20)  REFERENCES regions(code) ON DELETE SET NULL,
    -- NULL = akses nasional; diisi = dibatasi ke wilayah ini dan bawahannya
    phone           VARCHAR(20),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    last_login_at   TIMESTAMPTZ,
    invited_by      BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_role         ON users(role);
CREATE INDEX idx_users_region_code  ON users(region_code);
CREATE INDEX idx_users_is_active    ON users(is_active);
CREATE UNIQUE INDEX idx_users_email_lower ON users (lower(email));

CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Autentikasi: OTP via Resend + sesi opaque
-- -----------------------------------------------------------------------------
CREATE TABLE otp_codes (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email           VARCHAR(255) NOT NULL,              -- snapshot email tujuan (lowercase)
    code_hash       VARCHAR(128) NOT NULL,              -- HMAC-SHA256(kode + id, OTP_SECRET)
    expires_at      TIMESTAMPTZ  NOT NULL,              -- created_at + 10 menit
    attempts        SMALLINT     NOT NULL DEFAULT 0,    -- maks 5 percobaan verifikasi
    consumed_at     TIMESTAMPTZ,
    invalidated_at  TIMESTAMPTZ,
    request_ip      INET,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_otp_user_created ON otp_codes(user_id, created_at DESC);
CREATE INDEX idx_otp_active       ON otp_codes(user_id) WHERE consumed_at IS NULL AND invalidated_at IS NULL;

CREATE TABLE sessions (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      CHAR(64)     NOT NULL UNIQUE,       -- SHA-256 token acak 256-bit (cookie)
    expires_at      TIMESTAMPTZ  NOT NULL,              -- created_at + 8 jam
    revoked_at      TIMESTAMPTZ,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_seen_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_user_id    ON sessions(user_id);
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);

CREATE TABLE login_rate_limits (
    identifier   VARCHAR(255) NOT NULL,   -- 'otp_req:email:...', 'otp_req:ip:...', 'otp_verify:ip:...'
    window_start TIMESTAMPTZ  NOT NULL,
    counter      INTEGER      NOT NULL DEFAULT 0,
    PRIMARY KEY (identifier, window_start)
);

CREATE INDEX idx_login_rate_window ON login_rate_limits(window_start);

-- -----------------------------------------------------------------------------
-- 4. Lokasi (6 tipe entitas)
-- -----------------------------------------------------------------------------
CREATE TABLE locations (
    id               BIGSERIAL PRIMARY KEY,
    region_code      VARCHAR(20)  NOT NULL REFERENCES regions(code) ON DELETE RESTRICT,
    -- Level 4 untuk input kontributor/OSM; level 3 diizinkan untuk import SIMAS yang desanya belum diketahui
    type             VARCHAR(20)  NOT NULL
        CHECK (type IN ('mosque','school','pesantren','university','business','ngo')),
    name             VARCHAR(255) NOT NULL,
    address          TEXT,
    lat              NUMERIC(10,7),
    lng              NUMERIC(10,7),
    geo_precision    VARCHAR(12)  NOT NULL DEFAULT 'exact'
        CHECK (geo_precision IN ('exact','kecamatan','unknown')),
    -- exact: titik nyata (SIMAS detail / kontributor / OSM); kecamatan: centroid kecamatan; unknown: belum ada koordinat
    status           VARCHAR(20)  NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','verified','rejected','needs_revision')),
    source           VARCHAR(30)  NOT NULL DEFAULT 'contributor'
        CHECK (source IN ('osm_import','kemenag_import','kemendikbud_import','contributor')),
    osm_id           BIGINT       UNIQUE,
    external_ref     VARCHAR(100),               -- NPSN, NSM, kode PT, card SIMAS, dll
    phone            VARCHAR(30),
    email            VARCHAR(255),
    website          VARCHAR(255),
    capacity         INTEGER,
    year_established SMALLINT,
    description      TEXT,                       -- HTML TipTap yang sudah disanitasi
    has_photo        BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by       BIGINT       NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    verified_by      BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    verified_at      TIMESTAMPTZ,
    rejection_note   TEXT,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_locations_lat_lng             ON locations(lat, lng);
CREATE INDEX idx_locations_type_status_geo     ON locations(type, status, lat, lng);
CREATE INDEX idx_locations_region_code         ON locations(region_code);
CREATE INDEX idx_locations_region_code_prefix  ON locations(region_code varchar_pattern_ops);
CREATE INDEX idx_locations_type                ON locations(type);
CREATE INDEX idx_locations_status              ON locations(status);
CREATE INDEX idx_locations_created_by          ON locations(created_by);
CREATE INDEX idx_locations_verified_by         ON locations(verified_by);
CREATE INDEX idx_locations_verified            ON locations(lat, lng, type) WHERE status = 'verified';
CREATE INDEX idx_locations_name_fts            ON locations USING gin(to_tsvector('indonesian', name));
CREATE INDEX idx_locations_name_prefix         ON locations(name varchar_pattern_ops);
CREATE UNIQUE INDEX idx_locations_type_external_ref ON locations(type, external_ref) WHERE external_ref IS NOT NULL;
CREATE INDEX idx_locations_geocoded            ON locations(type, status) WHERE lat IS NOT NULL AND lng IS NOT NULL;

CREATE TRIGGER trg_locations_updated_at BEFORE UPDATE ON locations
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Afiliasi ormas / jaringan
-- -----------------------------------------------------------------------------
CREATE TABLE location_affiliations (
    id              BIGSERIAL PRIMARY KEY,
    location_id     BIGINT       NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    ormas           VARCHAR(50)  NOT NULL,       -- NU | Muhammadiyah | Salafi | Persis | Hidayatullah | Tarbiyah | LDII | Lainnya
    sub_ormas       VARCHAR(100),
    network_tag     VARCHAR(100),
    confidence      VARCHAR(20)  NOT NULL DEFAULT 'confirmed'
        CHECK (confidence IN ('confirmed','indicative','unverified')),
    source_note     TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_loc_aff_location_id ON location_affiliations(location_id);
CREATE INDEX idx_loc_aff_ormas       ON location_affiliations(ormas);
CREATE INDEX idx_loc_aff_network_tag ON location_affiliations(network_tag);

-- -----------------------------------------------------------------------------
-- 6. Metadata sistem/impor (EAV teks; BUKAN untuk field dinamis admin)
-- -----------------------------------------------------------------------------
CREATE TABLE location_attributes (
    id              BIGSERIAL PRIMARY KEY,
    location_id     BIGINT       NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    key             VARCHAR(80)  NOT NULL,
    value           TEXT         NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_loc_attr_location_id ON location_attributes(location_id);
CREATE INDEX idx_loc_attr_key         ON location_attributes(key);
CREATE UNIQUE INDEX idx_loc_attr_unique ON location_attributes(location_id, key);

CREATE TRIGGER trg_loc_attr_updated_at BEFORE UPDATE ON location_attributes
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. Foto (file di Cloudflare R2)
-- -----------------------------------------------------------------------------
CREATE TABLE location_photos (
    id              BIGSERIAL PRIMARY KEY,
    location_id     BIGINT       NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    storage_key     VARCHAR(500) NOT NULL,
    url             VARCHAR(500) NOT NULL,
    thumbnail_key   VARCHAR(500),
    thumbnail_url   VARCHAR(500),
    caption         VARCHAR(255),
    mime_type       VARCHAR(50)  NOT NULL,        -- image/jpeg | image/png | image/webp
    is_primary      BOOLEAN      NOT NULL DEFAULT FALSE,
    uploaded_by     BIGINT       NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    file_size_kb    INTEGER,
    width_px        SMALLINT,
    height_px       SMALLINT,
    sort_order      SMALLINT     NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_photos_location_id ON location_photos(location_id);
CREATE INDEX idx_photos_is_primary  ON location_photos(location_id, is_primary);
CREATE UNIQUE INDEX idx_photos_one_primary ON location_photos(location_id) WHERE is_primary;

-- -----------------------------------------------------------------------------
-- 8. Log verifikasi
-- -----------------------------------------------------------------------------
CREATE TABLE verification_logs (
    id              BIGSERIAL PRIMARY KEY,
    location_id     BIGINT       NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    actor_id        BIGINT       NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action          VARCHAR(30)  NOT NULL
        CHECK (action IN ('submitted','approved','rejected','needs_revision','revised','edited')),
    old_status      VARCHAR(20),
    new_status      VARCHAR(20)  NOT NULL,
    note            TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_veriflog_location_id ON verification_logs(location_id);
CREATE INDEX idx_veriflog_actor_id    ON verification_logs(actor_id);
CREATE INDEX idx_veriflog_created_at  ON verification_logs(created_at DESC);

-- -----------------------------------------------------------------------------
-- 9. Audit trail
-- -----------------------------------------------------------------------------
CREATE TABLE activity_logs (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    action          VARCHAR(80)  NOT NULL,       -- 'location.create' | 'field.create' | 'okr.progress.update' | ...
    entity_type     VARCHAR(30),                 -- 'location' | 'user' | 'region' | 'field' | 'okr' | ...
    entity_id       BIGINT,
    ip_address      INET,
    user_agent      TEXT,
    payload         JSONB,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_actlog_user_id    ON activity_logs(user_id);
CREATE INDEX idx_actlog_action     ON activity_logs(action);
CREATE INDEX idx_actlog_entity     ON activity_logs(entity_type, entity_id);
CREATE INDEX idx_actlog_created_at ON activity_logs(created_at DESC);

-- -----------------------------------------------------------------------------
-- 10. AI Business Intelligence
-- -----------------------------------------------------------------------------
CREATE TABLE ai_bi_sessions (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question        TEXT         NOT NULL,
    generated_sql   TEXT,
    answer_text     TEXT,
    answer_chart    JSONB,
    execution_ms    INTEGER,
    is_cached       BOOLEAN      NOT NULL DEFAULT FALSE,
    error_message   TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_aibi_user_id    ON ai_bi_sessions(user_id);
CREATE INDEX idx_aibi_created_at ON ai_bi_sessions(created_at DESC);

-- -----------------------------------------------------------------------------
-- 11. Notifikasi in-app
-- -----------------------------------------------------------------------------
CREATE TABLE notifications (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type                VARCHAR(40)  NOT NULL,
    title               VARCHAR(255) NOT NULL,
    body                TEXT,
    link                VARCHAR(500),
    is_read             BOOLEAN      NOT NULL DEFAULT FALSE,
    related_entity_type VARCHAR(30),
    related_entity_id   BIGINT,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notif_user_id    ON notifications(user_id, is_read);
CREATE INDEX idx_notif_created_at ON notifications(created_at DESC);

-- -----------------------------------------------------------------------------
-- 11A. Staging dataset masjid SIMAS (list + detail API, snapshot 30 Des 2026)
-- -----------------------------------------------------------------------------
CREATE TABLE simas_masjid (
    card              VARCHAR(40)  PRIMARY KEY,      -- nomor registrasi SIMAS (unik; 320.293)
    card_new          VARCHAR(40),                   -- 'card_new' dari API detail (format registrasi baru)
    name              VARCHAR(255) NOT NULL,
    typologi          VARCHAR(60)  NOT NULL,
    address           TEXT,
    image_url         VARCHAR(500),
    -- Koordinat dari API detail: GET /api/simas/wilayah/profil/masjid/{card}
    lat               NUMERIC(10,7),
    lng               NUMERIC(10,7),
    coord_quality     VARCHAR(15)  NOT NULL DEFAULT 'missing'
        CHECK (coord_quality IN ('ok','duplicate','out_of_bounds','missing')),
    -- Atribut tambahan dari API detail
    phone             VARCHAR(30),
    email             VARCHAR(255),
    website           VARCHAR(255),
    tahun             SMALLINT,
    pengurus          INTEGER,
    imam              INTEGER,
    khatib            INTEGER,
    muazin            INTEGER,
    remaja            INTEGER,
    tanah_name        VARCHAR(80),
    fasilitas         TEXT[],                        -- daftar fasilitas (API detail)
    kegiatan          TEXT[],                        -- daftar kegiatan (API detail)
    detail_fetched_at TIMESTAMPTZ,                   -- NULL = detail (termasuk koordinat) belum diambil
    detail_error      TEXT,
    -- Hasil pemetaan wilayah Kemendagri
    prov_code         VARCHAR(20)  NOT NULL REFERENCES regions(code),
    kab_code          VARCHAR(20)  NOT NULL REFERENCES regions(code),
    kec_code          VARCHAR(20)  NOT NULL REFERENCES regions(code),
    desa_code         VARCHAR(20)  REFERENCES regions(code),
    provinsi_raw      VARCHAR(150) NOT NULL,
    kabupaten_raw     VARCHAR(150) NOT NULL,
    kecamatan_raw     VARCHAR(150) NOT NULL,
    promotion_status  VARCHAR(20)  NOT NULL DEFAULT 'unpromoted'
        CHECK (promotion_status IN ('unpromoted','promoted','duplicate','excluded')),
    location_id       BIGINT       REFERENCES locations(id) ON DELETE SET NULL,
    matched_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_simas_kec         ON simas_masjid(kec_code);
CREATE INDEX idx_simas_desa        ON simas_masjid(desa_code);
CREATE INDEX idx_simas_status      ON simas_masjid(promotion_status);
CREATE INDEX idx_simas_detail_todo ON simas_masjid(card) WHERE detail_fetched_at IS NULL;

CREATE TRIGGER trg_simas_updated_at BEFORE UPDATE ON simas_masjid
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 11B. Field dinamis per segmen (tanpa ALTER TABLE saat admin menambah field)
-- -----------------------------------------------------------------------------
CREATE TYPE field_type AS ENUM (
    'text', 'textarea', 'number', 'integer', 'date', 'boolean',
    'select', 'multiselect', 'file', 'url', 'email', 'phone'
);

CREATE TABLE field_definitions (
    id              BIGSERIAL PRIMARY KEY,
    key             VARCHAR(80)  NOT NULL UNIQUE,           -- slug stabil, mis. jumlah_santri_mukim
    label           VARCHAR(150) NOT NULL,
    description     TEXT,
    field_type      field_type   NOT NULL,
    is_required     BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    applies_to      VARCHAR(20)[] NOT NULL
        DEFAULT ARRAY['mosque','school','pesantren','university','business','ngo']::VARCHAR(20)[],
    options         JSONB,        -- select/multiselect: [{ "value": "...", "label": "..." }]
    validation      JSONB,        -- { min, max, minLength, maxLength, pattern, maxFiles, allowedMime, maxSizeMb }
    group_label     VARCHAR(80),
    sort_order      INTEGER      NOT NULL DEFAULT 0,
    created_by      BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    updated_by      BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_field_options CHECK (field_type NOT IN ('select','multiselect') OR options IS NOT NULL),
    CONSTRAINT chk_field_key CHECK (key ~ '^[a-z][a-z0-9_]{1,79}$'),
    CONSTRAINT chk_field_applies_to CHECK (
        cardinality(applies_to) > 0
        AND applies_to <@ ARRAY['mosque','school','pesantren','university','business','ngo']::VARCHAR(20)[]
    )
);

CREATE INDEX idx_field_defs_active     ON field_definitions(is_active, sort_order);
CREATE INDEX idx_field_defs_applies_to ON field_definitions USING GIN(applies_to);

CREATE TRIGGER trg_field_defs_updated_at BEFORE UPDATE ON field_definitions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE location_field_values (
    location_id     BIGINT       NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    field_id        BIGINT       NOT NULL REFERENCES field_definitions(id) ON DELETE CASCADE,
    value_text      TEXT,
    value_number    NUMERIC(18,4),
    value_boolean   BOOLEAN,
    value_date      DATE,
    value_json      JSONB,       -- multiselect: ["a","b"]; file: [{ key, name, size, mime }]
    updated_by      BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    PRIMARY KEY (location_id, field_id)
);

CREATE INDEX idx_lfv_field_text   ON location_field_values(field_id, value_text);
CREATE INDEX idx_lfv_field_number ON location_field_values(field_id, value_number);
CREATE INDEX idx_lfv_field_bool   ON location_field_values(field_id, value_boolean);
CREATE INDEX idx_lfv_field_date   ON location_field_values(field_id, value_date);
CREATE INDEX idx_lfv_json_gin     ON location_field_values USING GIN(value_json);

CREATE TRIGGER trg_lfv_updated_at BEFORE UPDATE ON location_field_values
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 11C. OKR wilayah & kota, kuartalan/tahunan, leaderboard
-- -----------------------------------------------------------------------------
CREATE TYPE okr_region_level    AS ENUM ('nasional', 'provinsi', 'kabkota');
CREATE TYPE okr_period_status   AS ENUM ('draft', 'active', 'closed');
CREATE TYPE okr_measure_type    AS ENUM ('count', 'sum', 'average', 'percentage', 'currency', 'index', 'boolean');
CREATE TYPE okr_data_source     AS ENUM ('manual', 'dynamic_field', 'location_stat');
CREATE TYPE okr_direction       AS ENUM ('increase', 'decrease');
CREATE TYPE okr_progress_status AS ENUM ('not_started', 'on_track', 'at_risk', 'off_track', 'achieved');

CREATE TABLE okr_periods (
    id          BIGSERIAL PRIMARY KEY,
    year        SMALLINT NOT NULL CHECK (year BETWEEN 2020 AND 2100),
    quarter     SMALLINT CHECK (quarter BETWEEN 1 AND 4),       -- NULL = periode tahunan
    label       VARCHAR(80) NOT NULL,
    starts_on   DATE NOT NULL,
    ends_on     DATE NOT NULL,
    status      okr_period_status NOT NULL DEFAULT 'draft',
    created_by  BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_okr_period_dates CHECK (ends_on >= starts_on),
    CONSTRAINT uq_okr_period UNIQUE NULLS NOT DISTINCT (year, quarter)
);

CREATE TRIGGER trg_okr_periods_updated_at BEFORE UPDATE ON okr_periods
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE okr_objectives (
    id                  BIGSERIAL PRIMARY KEY,
    period_id           BIGINT NOT NULL REFERENCES okr_periods(id) ON DELETE CASCADE,
    region_level        okr_region_level NOT NULL,
    region_code         VARCHAR(20) REFERENCES regions(code) ON DELETE RESTRICT,  -- NULL = semua wilayah level
    parent_objective_id BIGINT REFERENCES okr_objectives(id) ON DELETE SET NULL,  -- kuartalan -> tahunan
    title               VARCHAR(200) NOT NULL,
    description         TEXT,
    weight              NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK (weight > 0),
    sort_order          INTEGER NOT NULL DEFAULT 0,
    status              okr_period_status NOT NULL DEFAULT 'draft',
    created_by          BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_okr_obj_region CHECK (
        (region_level = 'nasional' AND region_code IS NULL) OR
        (region_level = 'provinsi' AND region_code ~ '^[0-9]{2}$') OR
        (region_level = 'kabkota' AND region_code ~ '^[0-9]{2}\.[0-9]{2}$')
    )
);

CREATE INDEX idx_okr_obj_period ON okr_objectives(period_id, region_level, region_code);
CREATE INDEX idx_okr_obj_parent ON okr_objectives(parent_objective_id);

CREATE TRIGGER trg_okr_objectives_updated_at BEFORE UPDATE ON okr_objectives
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE okr_key_results (
    id                   BIGSERIAL PRIMARY KEY,
    objective_id         BIGINT NOT NULL REFERENCES okr_objectives(id) ON DELETE CASCADE,
    annual_key_result_id BIGINT REFERENCES okr_key_results(id) ON DELETE SET NULL,
    title                VARCHAR(200) NOT NULL,
    description          TEXT,
    measure_type         okr_measure_type NOT NULL,
    unit                 VARCHAR(30),
    data_source          okr_data_source NOT NULL DEFAULT 'manual',
    field_id             BIGINT REFERENCES field_definitions(id) ON DELETE SET NULL,
    baseline             NUMERIC(18,4) NOT NULL DEFAULT 0,
    target               NUMERIC(18,4) NOT NULL,
    direction            okr_direction NOT NULL DEFAULT 'increase',
    weight               NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK (weight > 0),
    sort_order           INTEGER NOT NULL DEFAULT 0,
    created_by           BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_okr_kr_field CHECK (data_source <> 'dynamic_field' OR field_id IS NOT NULL)
);

CREATE INDEX idx_okr_kr_objective ON okr_key_results(objective_id);
CREATE INDEX idx_okr_kr_annual ON okr_key_results(annual_key_result_id);

CREATE TRIGGER trg_okr_key_results_updated_at BEFORE UPDATE ON okr_key_results
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE okr_kr_breakdowns (             -- target kuartalan KR tahunan (dinamis)
    id             BIGSERIAL PRIMARY KEY,
    key_result_id  BIGINT NOT NULL REFERENCES okr_key_results(id) ON DELETE CASCADE,
    quarter        SMALLINT NOT NULL CHECK (quarter BETWEEN 1 AND 4),
    target         NUMERIC(18,4) NOT NULL,
    weight         NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK (weight > 0),
    note           TEXT,
    updated_by     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (key_result_id, quarter)
);

CREATE TRIGGER trg_okr_kr_breakdowns_updated_at BEFORE UPDATE ON okr_kr_breakdowns
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE okr_progress (
    id             BIGSERIAL PRIMARY KEY,
    key_result_id  BIGINT NOT NULL REFERENCES okr_key_results(id) ON DELETE CASCADE,
    region_code    VARCHAR(20) NOT NULL REFERENCES regions(code) ON DELETE RESTRICT,
    current_value  NUMERIC(18,4) NOT NULL,
    progress_pct   NUMERIC(7,2)  NOT NULL DEFAULT 0,     -- dihitung service; bisa > 100, dicap 0..100 untuk skor
    status         okr_progress_status NOT NULL DEFAULT 'not_started',
    note           TEXT,
    evidence_url   TEXT,
    recorded_by    BIGINT REFERENCES users(id) ON DELETE SET NULL,
    recorded_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (key_result_id, region_code)
);

CREATE INDEX idx_okr_progress_region ON okr_progress(region_code);
CREATE INDEX idx_okr_progress_kr     ON okr_progress(key_result_id);

CREATE TRIGGER trg_okr_progress_updated_at BEFORE UPDATE ON okr_progress
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- -----------------------------------------------------------------------------
-- 12. Materialized views
-- -----------------------------------------------------------------------------
CREATE MATERIALIZED VIEW mv_stats_kecamatan AS
SELECT
    r3.code AS kecamatan_code,
    r3.name AS kecamatan_name,
    r2.code AS kabkota_code,
    r2.name AS kabkota_name,
    r1.code AS provinsi_code,
    r1.name AS provinsi_name,
    COUNT(*) FILTER (WHERE l.type = 'mosque'     AND l.status = 'verified') AS masjid_verified,
    COUNT(*) FILTER (WHERE l.type = 'mosque'     AND l.status = 'pending')  AS masjid_pending,
    COUNT(*) FILTER (WHERE l.type = 'school'     AND l.status = 'verified') AS sekolah_verified,
    COUNT(*) FILTER (WHERE l.type = 'school'     AND l.status = 'pending')  AS sekolah_pending,
    COUNT(*) FILTER (WHERE l.type = 'pesantren'  AND l.status = 'verified') AS pesantren_verified,
    COUNT(*) FILTER (WHERE l.type = 'pesantren'  AND l.status = 'pending')  AS pesantren_pending,
    COUNT(*) FILTER (WHERE l.type = 'university' AND l.status = 'verified') AS kampus_verified,
    COUNT(*) FILTER (WHERE l.type = 'university' AND l.status = 'pending')  AS kampus_pending,
    COUNT(*) FILTER (WHERE l.type = 'business'   AND l.status = 'verified') AS bisnis_verified,
    COUNT(*) FILTER (WHERE l.type = 'business'   AND l.status = 'pending')  AS bisnis_pending,
    COUNT(*) FILTER (WHERE l.type = 'ngo'        AND l.status = 'verified') AS ngo_verified,
    COUNT(*) FILTER (WHERE l.type = 'ngo'        AND l.status = 'pending')  AS ngo_pending,
    COUNT(*)                                                                AS total_all,
    MAX(l.updated_at)                                                       AS last_updated
FROM regions r3
JOIN regions r2 ON r2.code = r3.parent_code
JOIN regions r1 ON r1.code = r2.parent_code
LEFT JOIN locations l ON LEFT(l.region_code, 8) = r3.code
WHERE r3.level = 3
GROUP BY r3.code, r3.name, r2.code, r2.name, r1.code, r1.name
WITH DATA;

CREATE UNIQUE INDEX idx_mv_stats_kec ON mv_stats_kecamatan(kecamatan_code);
CREATE INDEX idx_mv_stats_prov       ON mv_stats_kecamatan(provinsi_code);
CREATE INDEX idx_mv_stats_kab        ON mv_stats_kecamatan(kabkota_code);

CREATE MATERIALIZED VIEW mv_okr_leaderboard AS
WITH kr_score AS (
    SELECT o.period_id, o.region_level, o.id AS objective_id, o.weight AS obj_weight,
           p.region_code,
           SUM(kr.weight * LEAST(GREATEST(p.progress_pct, 0), 100))
               / NULLIF(SUM(kr.weight), 0) AS obj_score
    FROM okr_objectives o
    JOIN okr_key_results kr ON kr.objective_id = o.id
    JOIN okr_progress    p  ON p.key_result_id = kr.id
    WHERE o.status = 'active'
      AND o.region_level IN ('provinsi', 'kabkota')
      AND (o.region_code IS NULL OR o.region_code = p.region_code)
      AND p.region_code LIKE CASE o.region_level
              WHEN 'provinsi' THEN '__'
              ELSE '__.__' END
    GROUP BY o.period_id, o.region_level, o.id, o.weight, p.region_code
),
region_score AS (
    SELECT period_id, region_level, region_code,
           SUM(obj_weight * obj_score) / NULLIF(SUM(obj_weight), 0) AS score,
           COUNT(*) AS objectives_scored
    FROM kr_score
    GROUP BY period_id, region_level, region_code
)
SELECT rs.period_id, p.year, p.quarter, rs.region_level, rs.region_code,
       r.name AS region_name, r.parent_code,
       ROUND(rs.score, 2) AS score, rs.objectives_scored,
       RANK() OVER (PARTITION BY rs.period_id, rs.region_level ORDER BY rs.score DESC) AS rank,
       NOW() AS refreshed_at
FROM region_score rs
JOIN okr_periods p ON p.id = rs.period_id
JOIN regions r     ON r.code = rs.region_code;

CREATE UNIQUE INDEX idx_mv_okr_leaderboard_pk ON mv_okr_leaderboard(period_id, region_level, region_code);
CREATE INDEX idx_mv_okr_leaderboard_rank ON mv_okr_leaderboard(period_id, region_level, rank);

-- -----------------------------------------------------------------------------
-- 13. Role read-only AI BI (jalankan terpisah; password dari secret manager)
-- -----------------------------------------------------------------------------
-- CREATE ROLE ai_readonly LOGIN PASSWORD '<dari-secret-manager>';
-- GRANT USAGE ON SCHEMA public TO ai_readonly;
-- GRANT SELECT ON
--     regions, locations, location_affiliations, location_photos, location_attributes,
--     location_field_values, field_definitions,
--     okr_periods, okr_objectives, okr_key_results, okr_kr_breakdowns, okr_progress,
--     verification_logs, mv_stats_kecamatan, mv_okr_leaderboard
-- TO ai_readonly;
-- ALTER ROLE ai_readonly SET statement_timeout = '10s';
-- (tidak ada akses ke users, sessions, otp_codes, login_rate_limits, activity_logs,
--  ai_bi_sessions, notifications, simas_masjid)
