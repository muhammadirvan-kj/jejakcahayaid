# ERD — Jejak Cahaya (Sistem Pemetaan Spasial Nasional / SPSN)
Skema Database PostgreSQL (Neon Serverless, PG 18) | Dioptimasi untuk ratusan ribu hingga jutaan baris
Versi 1.1 (production baseline) — revisi dari ERD prototype: 6 tipe lokasi, autentikasi OTP + sesi, rate limit login, storage R2.

> **Catatan implementasi:** file ini adalah spesifikasi skema. Sumber migrasi di repo adalah `db/schema.ts` (Drizzle) yang di-`generate` menjadi SQL di `db/migrations/`. Drizzle **tidak** dipakai untuk query runtime — semua query aplikasi ditulis raw di `db/queries/*.ts`.

---

## Diagram Relasi Entitas

```
regions (self-ref)
    │
    ├──< locations (6 tipe: mosque/school/pesantren/university/business/ngo)
    │         │
    │         ├──< location_affiliations
    │         ├──< location_photos        (file di Cloudflare R2)
    │         ├──< location_attributes    (EAV metadata per tipe)
    │         └──< verification_logs
    │
    └──< users
              │
              ├──< locations (created_by, verified_by)
              ├──< verification_logs (actor_id)
              ├──< sessions
              ├──< otp_codes
              ├──< notifications
              ├──< ai_bi_sessions
              └──< activity_logs

login_rate_limits (berdiri sendiri, key: identifier)
mv_stats_kecamatan (materialized view)
```

---

## 1. Tabel `regions` — Hierarki Wilayah Indonesia (38 Provinsi)

Satu tabel untuk semua tingkat: Provinsi (level 1), Kabupaten/Kota (2), Kecamatan (3), Desa/Kelurahan (4). Kode mengikuti Kemendagri (`11`, `32`, `32.73`, `32.73.01`, `32.73.01.1001`) sehingga hierarki dapat ditelusuri lewat prefix kode.

```sql
CREATE TABLE regions (
    code         VARCHAR(20)  PRIMARY KEY,       -- kode Kemendagri (kunci alami, tanpa id surrogate)
    parent_code  VARCHAR(20)  REFERENCES regions(code) ON DELETE RESTRICT,
    name         VARCHAR(150) NOT NULL,
    level        SMALLINT     NOT NULL CHECK (level BETWEEN 1 AND 4),
    -- 1=Provinsi, 2=Kabupaten/Kota, 3=Kecamatan, 4=Desa/Kelurahan
    type         VARCHAR(30)  NOT NULL
        CHECK (type IN ('provinsi','kabupaten','kota','kecamatan','desa','kelurahan')),
    lat          NUMERIC(10,7),   -- centroid wilayah (opsional)
    lng          NUMERIC(10,7),
    population   INTEGER,         -- sumber BPS, bisa null
    is_active    BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_regions_parent_code ON regions(parent_code);
CREATE INDEX idx_regions_level       ON regions(level);
CREATE INDEX idx_regions_code_level  ON regions(code, level);
-- Mendukung filter scope RBAC: WHERE region_code LIKE '34.04.%'
CREATE INDEX idx_regions_code_prefix ON regions(code varchar_pattern_ops);
CREATE INDEX idx_regions_name_fts    ON regions USING gin(to_tsvector('indonesian', name));
```

**Seed:** `db/seed/regions.ts` — idempotent `INSERT ... ON CONFLICT (code) DO UPDATE SET name, parent_code, ...`, batch `UNNEST` 5.000 baris. Dataset sudah dibundel di repo: `db/seed/data/regions.csv.gz` (lihat `db/seed/data/README.md`).

| Level | Tipe | Jumlah baris (Kepmendagri 300.2.2-2430/2025) |
|-------|------|----------------------------------------------|
| 1 | provinsi | **38** |
| 2 | kabupaten / kota | **514** (416 kabupaten + 98 kota) |
| 3 | kecamatan | **7.285** |
| 4 | desa / kelurahan | **83.762** (75.266 desa + 8.496 kelurahan) |
| | **Total** | **91.599** |

- Sumber: `cahyadsn/wilayah` (MIT), sesuai Kepmendagri No. 300.2.2-2430 Tahun 2025; `lat/lng/population` tersedia untuk level 1–2 (centroid & penduduk), NULL untuk level 3–4.
- Kode: format Kemendagri bertitik (`34`, `34.04`, `34.04.15`, `34.04.15.2001`) — konsisten dengan seluruh `region_code` di aplikasi dan dengan hasil pemetaan dataset masjid SIMAS (`docs/masjid-simas.md`).

Contoh kode (format):
```sql
INSERT INTO regions (code, parent_code, name, level, type, lat, lng) VALUES
('11', NULL, 'Aceh', 1, 'provinsi', 4.6951, 96.7494),
('32', NULL, 'Jawa Barat', 1, 'provinsi', -7.0907, 107.6685),
('34', NULL, 'Daerah Istimewa Yogyakarta', 1, 'provinsi', -7.7956, 110.3695),
('34.04', '34', 'Kabupaten Sleman', 2, 'kabupaten', -7.7160, 110.3556),
('34.04.15', '34.04', 'Depok', 3, 'kecamatan', NULL, NULL),
('34.04.15.2001', '34.04.15', 'Caturtunggal', 4, 'desa', NULL, NULL);
```

---

## 2. Tabel `users` — Pengguna Sistem

Tidak ada password — login hanya OTP email. Pengguna dibuat oleh admin (invite-only).

```sql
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
```

---

## 3. Tabel Autentikasi (OTP via Resend + Sesi Opaque)

### 3.1 `otp_codes`

```sql
CREATE TABLE otp_codes (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email           VARCHAR(255) NOT NULL,              -- snapshot email tujuan (lowercase)
    code_hash       VARCHAR(128) NOT NULL,              -- HMAC-SHA256(kode + id, OTP_SECRET)
    expires_at      TIMESTAMPTZ  NOT NULL,              -- created_at + 10 menit
    attempts        SMALLINT     NOT NULL DEFAULT 0,    -- maks 5 percobaan verifikasi
    consumed_at     TIMESTAMPTZ,                        -- terisi saat berhasil dipakai
    invalidated_at  TIMESTAMPTZ,                        -- terisi saat kode baru diterbitkan
    request_ip      INET,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_otp_user_created ON otp_codes(user_id, created_at DESC);
CREATE INDEX idx_otp_active       ON otp_codes(user_id) WHERE consumed_at IS NULL AND invalidated_at IS NULL;
```

Aturan: hanya satu kode aktif per user (kode lama di-`invalidated_at` saat kode baru terbit); verifikasi sukses di-set `consumed_at`; kedaluwarsa 10 menit; `attempts` maks 5.

### 3.2 `sessions`

```sql
CREATE TABLE sessions (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      CHAR(64)     NOT NULL UNIQUE,       -- SHA-256 dari token acak 256-bit (cookie)
    expires_at      TIMESTAMPTZ  NOT NULL,              -- created_at + 8 jam
    revoked_at      TIMESTAMPTZ,
    ip_address      INET,
    user_agent      TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    last_seen_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_user_id    ON sessions(user_id);
CREATE INDEX idx_sessions_expires_at ON sessions(expires_at);
```

Token mentah hanya ada di cookie `__Host-jc_session` (HttpOnly, Secure, SameSite=Lax, Path=/). Lookup sesi: `WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW()`.

### 3.3 `login_rate_limits`

Penghitung jendela waktu sederhana di Postgres (tanpa Redis) untuk proteksi endpoint OTP.

```sql
CREATE TABLE login_rate_limits (
    identifier   VARCHAR(255) NOT NULL,   -- 'otp_req:email:user@x', 'otp_req:ip:1.2.3.4', 'otp_verify:ip:...'
    window_start TIMESTAMPTZ  NOT NULL,
    counter      INTEGER      NOT NULL DEFAULT 0,
    PRIMARY KEY (identifier, window_start)
);

CREATE INDEX idx_login_rate_window ON login_rate_limits(window_start);
```

Contoh batas: `otp_req` per email maks 5/jam & jeda 60 detik antar kirim; per IP maks 20/jam; `otp_verify` per IP maks 30/15 menit. Baris lama dibersihkan berkala.

---

## 4. Tabel `locations` — Inti Data (6 Tipe)

```sql
CREATE TABLE locations (
    id              BIGSERIAL PRIMARY KEY,
    region_code     VARCHAR(20)  NOT NULL REFERENCES regions(code) ON DELETE RESTRICT,
    -- Level 3 (kecamatan) atau 4 (desa/kelurahan). Input kontributor/OSM/geocoding wajib level 4;
    -- import SIMAS boleh level 3 selama desa belum diketahui (di-upgrade saat verifikasi/geocoding).
    type            VARCHAR(20)  NOT NULL
        CHECK (type IN ('mosque','school','pesantren','university','business','ngo')),
    name            VARCHAR(255) NOT NULL,
    address         TEXT,
    lat             NUMERIC(10,7),              -- NULL bila belum ada koordinat (mis. import SIMAS)
    lng             NUMERIC(10,7),
    geo_precision   VARCHAR(12)  NOT NULL DEFAULT 'exact'
        CHECK (geo_precision IN ('exact','kecamatan','unknown')),
    -- exact: koordinat titik nyata; kecamatan: hanya centroid kecamatan (tidak ditampilkan sebagai marker presisi);
    -- unknown: belum ada koordinat (lat/lng NULL, tidak tampil di peta sampai di-geocode)
    status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','verified','rejected','needs_revision')),
    source          VARCHAR(30)  NOT NULL DEFAULT 'contributor'
        CHECK (source IN ('osm_import','kemenag_import','kemendikbud_import','contributor')),
    osm_id          BIGINT       UNIQUE,        -- ID OSM jika dari import, NULL jika manual
    external_ref    VARCHAR(100),               -- NPSN, NSM, kode PT, dll
    phone           VARCHAR(30),
    email           VARCHAR(255),
    website         VARCHAR(255),
    capacity        INTEGER,                    -- kapasitas jemaah / siswa / santri
    year_established SMALLINT,
    description     TEXT,                       -- boleh HTML TipTap yang sudah disanitasi
    has_photo       BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by      BIGINT       NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    verified_by     BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    verified_at     TIMESTAMPTZ,
    rejection_note  TEXT,                       -- alasan ditolak / perlu revisi
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 1. Bounding box query (paling sering)
CREATE INDEX idx_locations_lat_lng           ON locations(lat, lng);
-- 2. Composite filter peta: tipe + status + koordinat
CREATE INDEX idx_locations_type_status_geo   ON locations(type, status, lat, lng);
-- 3. Filter per wilayah (deep-dive, RBAC scope, export)
CREATE INDEX idx_locations_region_code       ON locations(region_code);
-- 4. Filter tipe saja (direktori)
CREATE INDEX idx_locations_type              ON locations(type);
-- 5. Antrian verifikasi
CREATE INDEX idx_locations_status            ON locations(status);
-- 6. Lookup creator & verifikator
CREATE INDEX idx_locations_created_by        ON locations(created_by);
CREATE INDEX idx_locations_verified_by       ON locations(verified_by);
-- 7. Partial index data terverifikasi (peta publik)
CREATE INDEX idx_locations_verified          ON locations(lat, lng, type) WHERE status = 'verified';
-- 8. Full-text search nama lokasi
CREATE INDEX idx_locations_name_fts          ON locations USING gin(to_tsvector('indonesian', name));
-- 9. Pencarian prefix nama (direktori)
CREATE INDEX idx_locations_name_prefix       ON locations(name varchar_pattern_ops);
-- 10. Dedup import: NPSN/NSM/kode PT/card SIMAS unik per tipe
CREATE UNIQUE INDEX idx_locations_type_external_ref ON locations(type, external_ref) WHERE external_ref IS NOT NULL;
-- 11. Peta publik hanya butuh titik berkoordinat
CREATE INDEX idx_locations_geocoded         ON locations(type, status) WHERE lat IS NOT NULL AND lng IS NOT NULL;
```

**Aturan `region_code` & koordinat:**
- Input kontributor/admin: `region_code` wajib level 4 dan `lat/lng` wajib (dalam wilayah Indonesia), `geo_precision='exact'`.
- Import SIMAS: `region_code` level 4 bila desa/kelurahan berhasil diekstrak dari alamat (162.166 dari 320.293 baris, 50,6%), sisanya level 3 (kecamatan). Koordinat diambil gratis dari API detail SIMAS (lihat §11A; ADR-0014): `lat/lng` terisi + `geo_precision='exact'` bila koordinat lolos validasi (dalam batas Indonesia & bukan duplikat mencurigakan); duplikat/suspicious → `geo_precision='kecamatan'` dengan centroid kecamatan; tidak ada koordinat → `unknown` (tidak tampil sebagai marker sampai di-geocode).
- Query statistik mengelompokkan berdasarkan `LEFT(l.region_code, 8)` (kode kecamatan) sehingga level 3 maupun 4 terhitung ke kecamatan yang sama.

**Metadata khusus per tipe** (jenjang, akreditasi, sektor, skala usaha, omzet, kategori NGO, legalitas, dll) disimpan di `location_attributes` — lihat §6 — agar tabel `locations` tidak melebar.

---

## 5. Tabel `location_affiliations` — Afiliasi Ormas / Jaringan

```sql
CREATE TABLE location_affiliations (
    id              BIGSERIAL PRIMARY KEY,
    location_id     BIGINT       NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    ormas           VARCHAR(50)  NOT NULL,
    -- 'NU' | 'Muhammadiyah' | 'Salafi' | 'Persis' | 'Hidayatullah' | 'Tarbiyah' | 'LDII' | 'Lainnya'
    sub_ormas       VARCHAR(100),       -- 'LP Maarif' | 'Aisyiyah' | 'Lazismu' | dll
    network_tag     VARCHAR(100),       -- 'JSIT' | 'IT Indikasi' | 'AMM' | 'GPAI' | dll
    confidence      VARCHAR(20)  NOT NULL DEFAULT 'confirmed'
        CHECK (confidence IN ('confirmed','indicative','unverified')),
    source_note     TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_loc_aff_location_id ON location_affiliations(location_id);
CREATE INDEX idx_loc_aff_ormas       ON location_affiliations(ormas);
CREATE INDEX idx_loc_aff_network_tag ON location_affiliations(network_tag);
```

---

## 6. Tabel `location_attributes` — Metadata Fleksibel per Tipe (EAV)

> **Catatan (1 Jan 2027):** tabel ini hanya untuk **metadata sistem/impor** yang key-nya ditentukan kode (mis. `tipologi_simas`, `sumber_data`). Field yang ditambahkan admin pusat kapan saja (wajib/opsional, berbagai tipe, direkap SUM/GROUP BY) memakai **`field_definitions` + `location_field_values`** di §11B — bukan tabel ini. Lihat `docs/dynamic-fields.md`.

```sql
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
```

Contoh key per tipe:

| Tipe | Key contoh |
|------|-----------|
| `mosque` | `nama_dkm`, `jadwal_jumatan`, `tahun_berdiri`, `status_tanah` |
| `school` | `jenjang` (sd/smp/sma/smk/mi/mts/ma), `sektor` (negeri/swasta), `akreditasi`, `npsn`, `jumlah_siswa`, `jumlah_guru` |
| `pesantren` | `jumlah_santri_mukim`, `jumlah_santri_kalong`, `nama_pengasuh`, `kitab_unggulan`, `program_unggulan` |
| `university` | `jenjang` (kampus), `sektor`, `akreditasi` (A/B/C/Unggul/Baik Sekali), `kode_pt`, `jumlah_mahasiswa` |
| `business` | `skala_usaha` (mikro/kecil/menengah/besar), `omzet_range` (lt_300m/300m_2_5b/2_5b_50b/gt_50b), `omzet_text`, `sektor_usaha` (kuliner/retail/pertanian/jasa/koperasi/manufaktur/digital) |
| `ngo` | `kategori` (laz/bmt/kemanusiaan/tanggap_bencana/advokasi/pendidikan), `legal_status` (SK), `jangkauan` (nasional/provinsi/kabupaten/internasional) |

---

## 7. Tabel `location_photos` — Dokumentasi Foto (Cloudflare R2)

```sql
CREATE TABLE location_photos (
    id              BIGSERIAL PRIMARY KEY,
    location_id     BIGINT       NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    storage_key     VARCHAR(500) NOT NULL,        -- object key di bucket R2, mis. locations/123/abc.jpg
    url             VARCHAR(500) NOT NULL,        -- URL publik/CDN atau endpoint signed
    thumbnail_key   VARCHAR(500),                 -- object key versi kecil 300x200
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
-- hanya boleh satu foto utama per lokasi
CREATE UNIQUE INDEX idx_photos_one_primary ON location_photos(location_id) WHERE is_primary;
```

File fisik tidak disimpan di Postgres. Upload memakai presigned URL ke Cloudflare R2 (lihat `docs/trd.md` §9).

---

## 8. Tabel `verification_logs` — Log Verifikasi & Riwayat Status

```sql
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
```

---

## 9. Tabel `activity_logs` — Audit Trail Seluruh Sistem

```sql
CREATE TABLE activity_logs (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    action          VARCHAR(80)  NOT NULL,
    -- 'location.create' | 'location.edit' | 'location.delete' | 'location.verify'
    -- 'user.invite' | 'user.login' | 'user.logout' | 'photo.upload' | 'ai_bi.query' | dll
    entity_type     VARCHAR(30),  -- 'location' | 'user' | 'region' | 'photo' | 'session'
    entity_id       BIGINT,
    ip_address      INET,
    user_agent      TEXT,
    payload         JSONB,        -- data sebelum/sesudah perubahan (diff)
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_actlog_user_id    ON activity_logs(user_id);
CREATE INDEX idx_actlog_action     ON activity_logs(action);
CREATE INDEX idx_actlog_entity     ON activity_logs(entity_type, entity_id);
CREATE INDEX idx_actlog_created_at ON activity_logs(created_at DESC);
```

---

## 10. Tabel `ai_bi_sessions` — Riwayat Percakapan AI BI

```sql
CREATE TABLE ai_bi_sessions (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    question        TEXT         NOT NULL,
    generated_sql   TEXT,                        -- query hasil AI (audit)
    answer_text     TEXT,
    answer_chart    JSONB,                       -- config chart recharts jika ada
    execution_ms    INTEGER,
    is_cached       BOOLEAN      NOT NULL DEFAULT FALSE,
    error_message   TEXT,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_aibi_user_id    ON ai_bi_sessions(user_id);
CREATE INDEX idx_aibi_created_at ON ai_bi_sessions(created_at DESC);
```

---

## 11. Tabel `notifications` — Notifikasi In-App

```sql
CREATE TABLE notifications (
    id                  BIGSERIAL PRIMARY KEY,
    user_id             BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type                VARCHAR(40)  NOT NULL,
    -- 'location_verified' | 'location_rejected' | 'location_submitted'
    -- 'user_invited' | 'needs_revision'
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
```

---

## 11A. Tabel Staging `simas_masjid` — Dataset Awal Masjid (SIMAS Kemenag)

Dataset awal masjid dari SIMAS (snapshot 30 Des 2026, 320.293 `card` unik — lihat `docs/masjid-simas.md`) **tidak langsung** dimasukkan ke antrian verifikasi. Data mentah + hasil pemetaan wilayah disimpan di tabel staging terpisah, lalu dipromosikan ke `locations` per batch/wilayah setelah deduplikasi & geocoding.

```sql
CREATE TABLE simas_masjid (
    card              VARCHAR(40)  PRIMARY KEY,      -- nomor registrasi SIMAS (unik, 320.293)
    card_new          VARCHAR(40),                   -- 'card_new' dari API detail
    name              VARCHAR(255) NOT NULL,
    typologi          VARCHAR(60)  NOT NULL,          -- 8 nilai SIMAS (lihat data-dictionary §2.7)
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
    fasilitas         TEXT[],
    kegiatan          TEXT[],
    detail_fetched_at TIMESTAMPTZ,                   -- NULL = detail (termasuk koordinat) belum diambil
    detail_error      TEXT,
    prov_code         VARCHAR(20)  NOT NULL REFERENCES regions(code),  -- level 1 hasil mapping
    kab_code          VARCHAR(20)  NOT NULL REFERENCES regions(code),  -- level 2
    kec_code          VARCHAR(20)  NOT NULL REFERENCES regions(code),  -- level 3
    desa_code         VARCHAR(20)  REFERENCES regions(code),           -- level 4 bila terekstrak dari alamat
    provinsi_raw      VARCHAR(150) NOT NULL,         -- teks asli SIMAS (audit)
    kabupaten_raw     VARCHAR(150) NOT NULL,
    kecamatan_raw     VARCHAR(150) NOT NULL,
    promotion_status  VARCHAR(20)  NOT NULL DEFAULT 'unpromoted'
        CHECK (promotion_status IN ('unpromoted','promoted','duplicate','excluded')),
    location_id       BIGINT       REFERENCES locations(id) ON DELETE SET NULL, -- hasil promosi
    matched_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_simas_kec         ON simas_masjid(kec_code);
CREATE INDEX idx_simas_desa        ON simas_masjid(desa_code);
CREATE INDEX idx_simas_status      ON simas_masjid(promotion_status);
CREATE INDEX idx_simas_detail_todo ON simas_masjid(card) WHERE detail_fetched_at IS NULL;
```

> **Pembaruan 1 Jan 2027 (ADR-0014):** koordinat & atribut tambahan ternyata tersedia **gratis** dari API detail SIMAS `GET https://simas.kemenag.go.id/api/simas/wilayah/profil/masjid/{card}` — `lat`, `lng`, `card_new`, `phone`, `email`, `web`, `tahun`, `pengurus`, `imam`, `khatib`, `muazin`, `remaja`, `tanah_name`, `fasilitas[]`, `kegiatan[]`. Sampel 216 kartu acak: 216/216 (100%) punya `lat`/`lng` valid. Kolom staging di atas menampung hasilnya; detail: `docs/masjid-simas.md` §3A.

**Alur konsistensi data (penting):**
1. `db/seed/regions` → 91.599 wilayah Kemendagri.
2. `simas_masjid` di-upsert dengan `prov_code/kab_code/kec_code` hasil mapping nama SIMAS → kode Kemendagri (100% 6.206 nama kecamatan terpetakan; alias di `db/seed/data/simas-region-aliases.csv`).
3. Promosi `simas_masjid` → `locations`: `type='mosque'`, `source='kemenag_import'`, `external_ref = card`, `region_code = COALESCE(desa_code, kec_code)`, `status='pending'`, attributes `tipologi_simas` & `status_registrasi='simas'`. Koordinat: bila `coord_quality='ok'` → `lat/lng` dari detail API, `geo_precision='exact'`; bila `'duplicate'` → `geo_precision='kecamatan'` dengan centroid kecamatan (titik SIMAS dipakai hanya referensi/kandidat); bila `'missing'/'out_of_bounds'` → `lat/lng NULL`, `geo_precision='unknown'` (lalu fallback centroid kecamatan/geocoding). Dedup terhadap `external_ref`, `osm_id`, dan kandidat nama+jarak sebelum insert.
4. Verifikasi/geocoding (kontributor/admin/OSM): koreksi koordinat bila perlu, `geo_precision='exact'`, desa di-upgrade ke level 4 bila diketahui, baru tampil di peta marker.
5. Antrian verifikasi default **tidak** menampilkan `source='kemenag_import'` (320 ribu item akan membanjiri); verifikasi massal per kecamatan tersedia sebagai aksi khusus admin wilayah.

---

## 11B. Field Dinamis per Segmen — `field_definitions` & `location_field_values`

Konsep lengkap, pemetaan tipe → kolom, contoh query rekap, dan API: **`docs/dynamic-fields.md`** (ADR-0010). Tanpa `ALTER TABLE` saat pusat meminta field baru.

```sql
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
    is_required     BOOLEAN      NOT NULL DEFAULT FALSE,    -- wajib diisi
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,     -- tampil di form & dihitung kewajiban
    applies_to      VARCHAR(20)[] NOT NULL DEFAULT ARRAY['mosque','school','pesantren','university','business','ngo']::VARCHAR(20)[],
    options         JSONB,        -- select/multiselect: [{ "value": "...", "label": "..." }]
    validation      JSONB,        -- { min, max, minLength, maxLength, pattern, maxFiles, allowedMime, maxSizeMb }
    group_label     VARCHAR(80),  -- pengelompokan tampilan (mis. 12 kelompok data brief pimpinan)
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
CREATE INDEX idx_field_defs_active ON field_definitions(is_active, sort_order);
CREATE INDEX idx_field_defs_applies_to ON field_definitions USING GIN(applies_to);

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
```

- Field `file` disimpan di R2 dengan prefix `fields/{fieldId}/{locationId}/...` (presigned URL).
- Kewajiban (`is_required`) divalidasi server saat simpan/verifikasi; tipe field tidak dapat diubah bila sudah ada nilai.
- Definisi aktif di-cache tag `field-definitions` → `revalidateTag` saat mutasi.

---

## 11C. OKR Wilayah/Kota & Leaderboard

Konsep, rumus skor, rollup tahunan, dan API: **`docs/okr.md`** (ADR-0011).

```sql
CREATE TYPE okr_region_level AS ENUM ('nasional', 'provinsi', 'kabkota');
CREATE TYPE okr_period_status AS ENUM ('draft', 'active', 'closed');
CREATE TYPE okr_measure_type  AS ENUM ('count', 'sum', 'average', 'percentage', 'currency', 'index', 'boolean');
CREATE TYPE okr_data_source   AS ENUM ('manual', 'dynamic_field', 'location_stat');
CREATE TYPE okr_direction     AS ENUM ('increase', 'decrease');
CREATE TYPE okr_progress_status AS ENUM ('not_started', 'on_track', 'at_risk', 'off_track', 'achieved');

CREATE TABLE okr_periods (
    id          BIGSERIAL PRIMARY KEY,
    year        SMALLINT NOT NULL CHECK (year BETWEEN 2020 AND 2100),
    quarter     SMALLINT CHECK (quarter BETWEEN 1 AND 4),       -- NULL = tahunan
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

CREATE TABLE okr_objectives (
    id                  BIGSERIAL PRIMARY KEY,
    period_id           BIGINT NOT NULL REFERENCES okr_periods(id) ON DELETE CASCADE,
    region_level        okr_region_level NOT NULL,
    region_code         VARCHAR(20) REFERENCES regions(code) ON DELETE RESTRICT,  -- NULL = semua wilayah level
    parent_objective_id BIGINT REFERENCES okr_objectives(id) ON DELETE SET NULL,  -- kuartalan → tahunan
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

CREATE TABLE okr_progress (
    id             BIGSERIAL PRIMARY KEY,
    key_result_id  BIGINT NOT NULL REFERENCES okr_key_results(id) ON DELETE CASCADE,
    region_code    VARCHAR(20) NOT NULL REFERENCES regions(code) ON DELETE RESTRICT,
    current_value  NUMERIC(18,4) NOT NULL,
    progress_pct   NUMERIC(7,2)  NOT NULL DEFAULT 0,
    status         okr_progress_status NOT NULL DEFAULT 'not_started',
    note           TEXT,
    evidence_url   TEXT,
    recorded_by    BIGINT REFERENCES users(id) ON DELETE SET NULL,
    recorded_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (key_result_id, region_code)
);
CREATE INDEX idx_okr_progress_region ON okr_progress(region_code);
CREATE INDEX idx_okr_progress_kr ON okr_progress(key_result_id);
```

- **MV `mv_okr_leaderboard`** `(period_id, year, quarter, region_level, region_code, region_name, parent_code, score, objectives_scored, rank, refreshed_at)` dengan unique index `(period_id, region_level, region_code)`; di-refresh bersama `mv_stats_kecamatan` (pasca-mutasi/tombol admin/cron opsional). DDL lengkap di `docs/okr.md` §5.
- **`users`**: tidak ada perubahan skema. 110 akun Workspace menjadi seed baris `users` (38 `admin_provinsi`, 65 `admin_kabkota`, 7 `superadmin`) — `docs/akun-workspace.md`.

---

## 12. Materialized View `mv_stats_kecamatan`

Agregat per kecamatan (level 3) untuk dashboard, deep-dive, dan AI BI. **Cron bukan keharusan:** refresh dilakukan (a) setelah batch verifikasi/edit lokasi (debounce, mis. maksimal sekali per 15 menit per instance) atau (b) lewat aksi admin "Segarkan Statistik" / `POST /api/cron/refresh-stats` yang diproteksi `CRON_SECRET` bila nanti dijadwalkan (Vercel Cron / pg_cron opsional). Sebelum MV pertama kali ter-refresh, query statistik boleh fallback langsung ke `locations` (di-cache).

```sql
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
JOIN regions r1 ON r2.code = r1.parent_code
LEFT JOIN locations l ON LEFT(l.region_code, 8) = r3.code   -- level 3 maupun level 4 masuk ke kecamatan yang sama
WHERE r3.level = 3
GROUP BY r3.code, r3.name, r2.code, r2.name, r1.code, r1.name
WITH DATA;

CREATE UNIQUE INDEX idx_mv_stats_kec ON mv_stats_kecamatan(kecamatan_code);
CREATE INDEX idx_mv_stats_prov       ON mv_stats_kecamatan(provinsi_code);
CREATE INDEX idx_mv_stats_kab        ON mv_stats_kecamatan(kabkota_code);
```

Agregat level provinsi/kabupaten dihitung dengan `GROUP BY provinsi_code` / `kabkota_code` di atas MV. `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_stats_kecamatan` membutuhkan unique index di atas (sudah ada) dan boleh dipanggil kapan pun; tanpa cron pun statistik tetap benar setelah refresh manual/otomatis pasca-mutasi.

---

## 13. Role Database & Isolasi AI BI

```sql
-- Role read-only untuk AI BI (dibuat via migrasi, password diatur di luar repo)
CREATE ROLE ai_readonly LOGIN PASSWORD '<dari-secret-manager>';
GRANT USAGE ON SCHEMA public TO ai_readonly;
GRANT SELECT ON locations, regions, location_affiliations, location_photos,
                location_attributes, location_field_values, field_definitions,
                okr_periods, okr_objectives, okr_key_results, okr_kr_breakdowns,
                okr_progress, mv_okr_leaderboard,
                verification_logs, mv_stats_kecamatan TO ai_readonly;
-- tidak ada akses ke users, sessions, otp_codes, login_rate_limits, activity_logs, ai_bi_sessions, notifications
-- statement timeout khusus role
ALTER ROLE ai_readonly SET statement_timeout = '10s';
```

---

## 14. Ringkasan Semua Tabel & FK

```
┌──────────────────────┬──────────────┬─────────────────────────────────────────┐
│ TABEL                │ PK           │ FK UTAMA                                │
├──────────────────────┼──────────────┼─────────────────────────────────────────┤
│ regions              │ code VARCHAR │ parent_code → regions(code)             │
│ users                │ id BIGSERIAL │ region_code → regions(code)             │
│                      │              │ invited_by  → users(id)                 │
│ otp_codes            │ id BIGSERIAL │ user_id → users(id)                     │
│ sessions             │ id BIGSERIAL │ user_id → users(id)                     │
│ login_rate_limits    │ (identifier, │ —                                       │
│                      │ window_start)│                                         │
│ locations            │ id BIGSERIAL │ region_code → regions(code)             │
│                      │              │ created_by / verified_by → users(id)    │
│ location_affiliations│ id BIGSERIAL │ location_id → locations(id)             │
│ location_photos      │ id BIGSERIAL │ location_id → locations(id)             │
│                      │              │ uploaded_by → users(id)                 │
│ location_attributes  │ id BIGSERIAL │ location_id → locations(id)             │
│ verification_logs    │ id BIGSERIAL │ location_id → locations(id)             │
│                      │              │ actor_id → users(id)                    │
│ activity_logs        │ id BIGSERIAL │ user_id → users(id)                     │
│ ai_bi_sessions       │ id BIGSERIAL │ user_id → users(id)                     │
│ notifications        │ id BIGSERIAL │ user_id → users(id)                     │
│ field_definitions    │ id BIGSERIAL │ created_by/updated_by → users(id)       │
│ location_field_values│ (location_id,│ location_id → locations(id)             │
│                      │  field_id)   │ field_id → field_definitions(id)        │
│                      │              │ updated_by → users(id)                  │
│ okr_periods          │ id BIGSERIAL │ created_by → users(id)                  │
│ okr_objectives       │ id BIGSERIAL │ period_id → okr_periods(id)             │
│                      │              │ region_code → regions(code)             │
│                      │              │ parent_objective_id → okr_objectives(id)│
│ okr_key_results      │ id BIGSERIAL │ objective_id → okr_objectives(id)       │
│                      │              │ annual_key_result_id → okr_key_results  │
│                      │              │ field_id → field_definitions(id)        │
│ okr_kr_breakdowns    │ id BIGSERIAL │ key_result_id → okr_key_results(id)     │
│ okr_progress         │ id BIGSERIAL │ key_result_id → okr_key_results(id)     │
│                      │              │ region_code → regions(code)             │
│ simas_masjid         │ card (varchar│ prov/kab/kec/desa_code → regions(code)  │
│ (staging)            │  PK)         │ location_id → locations(id)             │
│ mv_stats_kecamatan   │ (view)       │ —                                       │
│ mv_okr_leaderboard   │ (view)       │ —                                       │
└──────────────────────┴──────────────┴─────────────────────────────────────────┘
```

> `regions` memakai `code` (Kemendagri) sebagai PRIMARY KEY (lihat §1); diagram di atas hanya meringkas.

---

## 15. Catatan Optimasi

- **Bounding box**: `WHERE lat BETWEEN $1 AND $2 AND lng BETWEEN $3 AND $4 AND status = 'verified' AND type = $5` harus memakai `idx_locations_type_status_geo` atau `idx_locations_verified` (verifikasi dengan `EXPLAIN`). PostgreSQL otomatis mengecualikan baris dengan `lat/lng IS NULL` (data SIMAS yang belum di-geocode).
- **Volume SIMAS**: 320.293 masjid berada di `simas_masjid` (staging) sampai dipromosikan; `locations` tidak dibanjiri data mentah.
- **Scope wilayah**: `region_code LIKE $scope || '.%'` atau `region_code = $scope` untuk desa; index `varchar_pattern_ops` pada `locations.region_code` bila query wilayah sering.
- **Partisi** (> 5 juta baris): partisi `locations` per provinsi dapat dipertimbangkan kemudian; jangan dilakukan prematur.
- **Koneksi**: runtime memakai driver HTTP `@neondatabase/serverless`; migrasi memakai `DATABASE_URL_UNPOOLED`.
- **Trigger**: `updated_at` diperbarui di query `UPDATE` (mis. `updated_at = NOW()`) atau trigger `set_updated_at()`; pilih salah satu dan konsisten.
- **Field dinamis**: index per kolom nilai (`field_id, value_*`) melayani `SUM`/`GROUP BY`; jangan pivot di DB untuk form (ambil baris per lokasi lalu susun di service). Kolom `value_json` hanya untuk multiselect/file — jangan dipakai agregasi angka.
- **OKR**: leaderboard selalu dari `mv_okr_leaderboard` (kecuali MV belum pernah di-refresh → query fallback); progress per lokasi selalu di-scope `region_code = user.region_code` untuk admin wilayah.
