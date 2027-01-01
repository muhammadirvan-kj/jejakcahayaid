# Data Dictionary — Jejak Cahaya (SPSN)

Kamus data untuk `locations` (6 tipe), enum, key `location_attributes` (EAV), pemetaan sumber data (OSM/Kemenag/Kemendikbud/PDDikti), serta aturan provenance & deduplikasi. Skema fisik ada di `docs/erd.md`.

**Konvensi penamaan:** identifier database & enum memakai bahasa Inggris `snake_case`/lowercase; label UI Bahasa Indonesia. Nilai enum disimpan lowercase dan **tidak boleh** diubah tanpa migrasi + update validasi zod + data lama.

---

## 1. Tabel `regions`

| Kolom | Tipe | Null | Keterangan |
|-------|------|------|-----------|
| `code` | VARCHAR(20) | – | **PK** — Kode Kemendagri unik: `34` (prov), `34.04` (kab), `34.04.15` (kec), `34.04.15.2001` (desa/kel) |
| `parent_code` | VARCHAR(20) | ✓ | FK ke `regions(code)`; NULL hanya untuk level 1 |
| `name` | VARCHAR(150) | – | Nama resmi wilayah |
| `level` | SMALLINT | – | 1=Provinsi, 2=Kabupaten/Kota, 3=Kecamatan, 4=Desa/Kelurahan |
| `type` | VARCHAR(30) | – | `provinsi` \| `kabupaten` \| `kota` \| `kecamatan` \| `desa` \| `kelurahan` |
| `lat`, `lng` | NUMERIC(10,7) | ✓ | Centroid (opsional, untuk label peta) |
| `population` | INTEGER | ✓ | Jumlah penduduk (BPS), opsional |
| `is_active` | BOOLEAN | – | Default true |
| `created_at`, `updated_at` | TIMESTAMPTZ | – | |

- Cakupan: **38 provinsi** (termasuk provinsi pemekaran Papua), **514** kab/kota (416 kabupaten + 98 kota), **7.285** kecamatan, **83.762** desa/kelurahan (75.266 desa + 8.496 kelurahan) = **91.599 baris**. Dataset seed: `db/seed/data/regions.csv.gz` (Kepmendagri No. 300.2.2-2430 Tahun 2025, sumber `cahyadsn/wilayah` MIT; lihat `db/seed/data/README.md`).
- `lat`, `lng`, `population` terisi untuk level 1–2; level 3–4 NULL.
- Semua `region_code` pada `locations`, `users`, `location_photos` level 4 (desa/kelurahan) untuk lokasi; user admin boleh level 1–4 sesuai penugasan.
- Scope wilayah user = `region_code` user itu sendiri + seluruh turunannya (prefix `code`).

---

## 2. Enum Global

### 2.1 `locations.type` — Tipe Entitas (6)

| Nilai | Label UI | Sub-jenis / metadata (di EAV) |
|-------|----------|-------------------------------|
| `mosque` | Masjid | `nama_dkm`, `jadwal_jumatan`, `tahun_berdiri`, `status_tanah` |
| `school` | Sekolah | `jenjang`, `sektor`, `akreditasi`, `npsn`, `jumlah_siswa`, `jumlah_guru` |
| `pesantren` | Pesantren | `jumlah_santri_mukim`, `jumlah_santri_kalong`, `nama_pengasuh`, `kitab_unggulan`, `program_unggulan` |
| `university` | Universitas / Kampus | `jenjang` (=`kampus`), `sektor`, `akreditasi`, `kode_pt`, `jumlah_mahasiswa` |
| `business` | Lembaga Bisnis & UMK | `skala_usaha`, `omzet_range`, `omzet_text`, `sektor_usaha` |
| `ngo` | Lembaga NGO / LAZ | `kategori`, `legal_status`, `jangkauan` |

### 2.2 `locations.status`

| Nilai | Label UI | Warna marker | Keterangan |
|-------|----------|--------------|-----------|
| `pending` | Menunggu verifikasi | Kuning | Default saat kontributor submit |
| `verified` | Terverifikasi | Hijau | Tampil di peta publik |
| `needs_revision` | Perlu perbaikan | Oranye | Dikembalikan ke kontributor dengan catatan |
| `rejected` | Ditolak | Merah | Dengan alasan (`rejection_note`) |

### 2.3 `locations.source`

| Nilai | Keterangan |
|-------|-----------|
| `contributor` | Input manual kontributor/admin |
| `osm_import` | Import OpenStreetMap (`osm_id` terisi) |
| `kemenag_import` | Import EMIS Kemenag (pesantren) |
| `kemendikbud_import` | Import Dapodik/PDDikti (sekolah/kampus) |

### 2.4 `location_affiliations.ormas` & `confidence`

| `ormas` | Label |
|---------|-------|
| `NU` | Nahdlatul Ulama |
| `Muhammadiyah` | Muhammadiyah |
| `Salafi` | Salafi |
| `Persis` | Persatuan Islam |
| `Hidayatullah` | Hidayatullah |
| `Tarbiyah` | Tarbiyah / PKS |
| `LDII` | LDII |
| `Lainnya` | Lainnya / Tidak Diketahui |

`confidence`: `confirmed` (terverifikasi sumber resmi/pengurus), `indicative` (indikasi kuat, mis. nama/jaringan), `unverified` (belum diverifikasi).

Contoh `sub_ormas`: `LP Maarif`, `Aisyiyah`, `Lazismu`, `AMM`. Contoh `network_tag`: `JSIT`, `IT Indikasi`, `AMM`, `GPAI`.

### 2.5 Metadata per tipe (nilai enum EAV)

| Konteks | Key | Nilai yang diizinkan |
|---------|-----|----------------------|
| Sekolah/Kampus | `sektor` | `negeri` \| `swasta` |
| Sekolah | `jenjang` | `sd` \| `smp` \| `sma` \| `smk` \| `mi` \| `mts` \| `ma` |
| Kampus | `jenjang` | `kampus` |
| Sekolah/Kampus | `akreditasi` | `A` \| `B` \| `C` \| `Unggul` \| `Baik Sekali` \| `Belum Terakreditasi` |
| Bisnis | `skala_usaha` | `mikro` \| `kecil` \| `menengah` \| `besar` |
| Bisnis | `omzet_range` | `lt_300m` (< Rp300 jt) \| `300m_2_5b` \| `2_5b_50b` \| `gt_50b` (> Rp50 M) |
| Bisnis | `sektor_usaha` | `kuliner` \| `retail` \| `pertanian` \| `jasa` \| `koperasi` \| `manufaktur` \| `digital` |
| NGO | `kategori` | `laz` \| `bmt` \| `kemanusiaan` \| `tanggap_bencana` \| `advokasi` \| `pendidikan` |
| NGO | `jangkauan` | `nasional` \| `provinsi` \| `kabupaten` \| `internasional` |

### 2.6 Lainnya

- `location_affiliations.confidence`: `confirmed` \| `indicative` \| `unverified`.
- `verification_logs.action`: `submitted` \| `approved` \| `rejected` \| `needs_revision` \| `revised` \| `edited`.
- `notifications.type`: `location_submitted` \| `location_verified` \| `location_rejected` \| `needs_revision` \| `user_invited`.
- `users.role`: `superadmin` \| `admin_nasional` \| `admin_provinsi` \| `admin_kabkota` \| `kontributor` \| `viewer`.
- `location_photos.mime_type`: `image/jpeg` \| `image/png` \| `image/webp`.
- `locations.geo_precision`: `exact` (koordinat titik nyata) \| `kecamatan` (hanya centroid kecamatan, tidak dipakai sebagai marker) \| `unknown` (belum ada koordinat; `lat/lng` NULL).
- `simas_masjid.promotion_status`: `unpromoted` \| `promoted` \| `duplicate` \| `excluded`.

### 2.7 Metadata dataset awal masjid SIMAS (`source='kemenag_import'`)

| Key EAV | Nilai | Keterangan |
|---------|-------|-----------|
| `tipologi_simas` | `masjid_jami` \| `masjid_tempat_publik` \| `masjid_besar` \| `masjid_bersejarah` \| `masjid_agung` \| `masjid_raya` \| `masjid_nasional` \| `masjid_negara` | Mapping dari `typologi` SIMAS (lihat `docs/masjid-simas.md` §1) |
| `sumber_data` | `simas` | Penanda asal data; nilai asli disimpan di `simas_masjid.typologi` |
| `card_new` | teks | Nomor registrasi format baru dari API detail SIMAS (`card_new`) |
| `tanah_simas` | teks | `tanah_name` SIMAS (mis. `Girik`, `Wakaf`) |
| `fasilitas_simas` | teks (JSON array) | `fasilitas[]` API detail (mis. `["Sarana Ibadah","Tempat Wudhu",...]`) |
| `kegiatan_simas` | teks (JSON array) | `kegiatan[]` API detail |
| `jumlah_pengurus` / `jumlah_imam` / `jumlah_khatib` / `jumlah_muazin` / `jumlah_remaja` | integer | `pengurus` / `imam` / `khatib` / `muazin` / `remaja` API detail |

`external_ref` untuk masjid SIMAS = `card` (nomor registrasi Kemenag, 320.293 nilai unik). `region_code` = `desa_code` bila terekstrak dari alamat (162.166 baris), selain itu `kec_code` (level 3). Kolom inti `locations` juga diisi dari detail: `year_established` ← `tahun`, `phone`/`email`/`website` ← `phone`/`email`/`web`. Koordinat: `coord_quality='ok'` → `lat/lng` SIMAS + `geo_precision='exact'`; `'duplicate'` → centroid kecamatan + `geo_precision='kecamatan'`; `'missing'/'out_of_bounds'` → `unknown`/geocode. Detail: `docs/masjid-simas.md` §4A.

---

## 3. Kamus `location_attributes` (EAV)

> **Sejak 1 Jan 2027 (ADR-0010):** daftar key baku di bawah ini adalah **metadata sistem/inti** yang boleh diisi lewat form (key tetap, bukan buatan admin). Field tambahan yang diminta pusat kapan saja (wajib/opsional, tipe bebas, direkap) memakai `field_definitions` + `location_field_values` — lihat §8.

Satu baris = satu `(location_id, key)` unik. Nilai selalu TEXT; konversi tipe dilakukan di validasi zod & formatter. Key baku:

| Tipe | Key | Format nilai | Wajib? | Contoh |
|------|-----|--------------|--------|--------|
| mosque | `nama_dkm` | teks | tidak | `DKM Al-Ikhlas Caturtunggal` |
| mosque | `jadwal_jumatan` | teks jam | tidak | `12:00 WIB` |
| mosque | `tahun_berdiri` | tahun 4 digit | tidak | `1773` |
| mosque | `status_tanah` | teks | tidak | `Wakaf Kesultanan` |
| school | `jenjang` | enum §2.5 | **ya** | `sma` |
| school | `sektor` | `negeri`/`swasta` | **ya** | `swasta` |
| school | `akreditasi` | enum §2.5 | tidak | `A` |
| school | `npsn` | 8 digit angka | tidak | `20404123` |
| school | `jumlah_siswa` | integer | tidak | `480` |
| school | `jumlah_guru` | integer | tidak | `32` |
| pesantren | `jumlah_santri_mukim` | integer | tidak | `800` |
| pesantren | `jumlah_santri_kalong` | integer | tidak | `200` |
| pesantren | `nama_pengasuh` | teks | tidak | `KH. Ahmad Warson Munawwir` |
| pesantren | `kitab_unggulan` | teks (pisah koma) | tidak | `Fathul Qorib, Alfiyah Ibnu Malik` |
| pesantren | `program_unggulan` | teks | tidak | `Tahfidz Quran, Bahasa Arab` |
| university | `jenjang` | `kampus` | **ya** | `kampus` |
| university | `sektor` | `negeri`/`swasta` | **ya** | `swasta` |
| university | `akreditasi` | enum §2.5 | tidak | `Unggul` |
| university | `kode_pt` | teks | tidak | `051001` |
| university | `jumlah_mahasiswa` | integer | tidak | `12500` |
| business | `skala_usaha` | enum §2.5 | **ya** | `kecil` |
| business | `omzet_range` | enum §2.5 | tidak | `300m_2_5b` |
| business | `omzet_text` | teks nominal | tidak | `Rp 180 Juta / tahun` |
| business | `sektor_usaha` | enum §2.5 | **ya** | `kuliner` |
| ngo | `kategori` | enum §2.5 | **ya** | `laz` |
| ngo | `legal_status` | teks SK | tidak | `SK Kemenkumham AHU-0012345` |
| ngo | `jangkauan` | enum §2.5 | tidak | `nasional` |

> Kolom umum (berlaku semua tipe): `name`, `address`, `lat`, `lng`, `capacity`, `year_established`, `phone`, `email`, `website`, `description`, `external_ref` (NPSN/NSM/kode PT), `region_code`.

**Validasi akhir (server):** setiap key harus termasuk daftar di atas untuk tipe lokasi terkait; key asing ditolak 400. Nilai enum divalidasi terhadap §2.5.

---

## 4. Pemetaan `LocationItem` Prototype → Skema Produksi

| Field prototype (`src/types/index.ts`) | Produksi |
|----------------------------------------|----------|
| `id`, `regionCode`, `type`, `name`, `address`, `lat`, `lng`, `status`, `source` | kolom `locations` |
| `externalRef`, `phone`, `email`, `capacity`, `yearEstablished`, `description` | kolom `locations` |
| `hasPhoto`, `photoUrl` | `locations.has_photo` + baris `location_photos` (R2) |
| `sector`, `level` | `location_attributes` → `sektor`, `jenjang` |
| `accreditation` | `location_attributes` → `akreditasi` |
| `businessScale`, `businessRevenue`, `businessRevenueText`, `businessSector` | `location_attributes` → `skala_usaha`, `omzet_range`, `omzet_text`, `sektor_usaha` |
| `ngoCategory`, `legalStatus`, `operationalReach` | `location_attributes` → `kategori`, `legal_status`, `jangkauan` |
| `createdBy`, `creatorName` | `locations.created_by` → `users.name` |
| `verifiedBy`, `verifierName`, `verifiedAt`, `rejectionNote` | `locations.verified_by`, `verified_at`, `rejection_note` |
| `affiliations[]` | tabel `location_affiliations` |
| `attributes[]` | tabel `location_attributes` |
| `VerificationLog`, `ActivityLog`, `User`, `Region` | tabel dengan nama sama (`verification_logs`, `activity_logs`, `users`, `regions`) |

---

## 5. Pemetaan Sumber Data & Provenance

### 5.1 OpenStreetMap (OSM)

| Tag OSM | Tipe | Catatan |
|---------|------|---------|
| `amenity=place_of_worship` + `religion=muslim` | `mosque` | `osm_id` = id node/way/relation; key `name` → `locations.name` |
| `building=mosque` | `mosque` | Hindari duplikat dengan tag di atas (dedup `osm_id`) |
| `amenity=school` | `school` | `isced:level` → `jenjang` bila tersedia (`primary`→sd, `secondary`→smp/sma, `lower_secondary`→smp, `upper_secondary`→sma); `school=*` → sekolah Islam/madrasah → `mi/mts/ma` jika terindikasi |
| `amenity=college` / `amenity=university` | `university` | `jenjang=kampus` |
| `amenity=kindergarten` | – | Tidak diimpor (di luar cakupan) |

Aturan: `source='osm_import'`, `status='pending'` (verifikasi bertahap), `external_ref` dari `ref`/`official_name` bila ada, atribut `addr:*` disusun ke `address`. Semua POI OSM wajib punya `region_code` hasil spatial join.

### 5.2 Kemenag (EMIS)

| Sumber | Tipe | Mapping |
|--------|------|---------|
| Data pesantren EMIS | `pesantren` | `NSM` → `external_ref`, nama pengasuh → `nama_pengasuh`, jumlah santri → `jumlah_santri_mukim` |

`source='kemenag_import'`.

### 5.3 Kemendikbud (Dapodik) & PDDikti

| Sumber | Tipe | Mapping |
|--------|------|---------|
| Dapodik | `school` | `NPSN` → `external_ref`; bentuk pendidikan → `jenjang`; status → `sektor`; akreditasi → `akreditasi`; jumlah siswa/guru → EAV |
| PDDikti | `university` | kode PT → `external_ref` & `kode_pt`; status PTN/PTS → `sektor`; akreditasi → `akreditasi` |

`source='kemendikbud_import'`.

### 5.4 Kontributor

Semua tipe; `source='contributor'`, `status='pending'`, `created_by` = user yang submit. Metadata wajib per tipe (lihat §3 kolom "Wajib?").

---

## 6. Aturan Deduplikasi & Kualitas Data

1. **Kunci unik keras:** `locations.osm_id` (partial unique), `locations.external_ref` + `type` (unique parsial `WHERE external_ref IS NOT NULL`).
2. **Kandidat duplikat lunak** (untuk review manual, bukan merge otomatis): nama sama/mirip (trigram/ILIKE) **dan** jarak < 50 m **dan** tipe sama.
3. **Prioritas sumber saat konflik:** data kontributor terverifikasi > data resmi Kemenag/Kemendikbud > OSM. Import tidak menimpa data `verified` (gunakan `ON CONFLICT ... DO NOTHING` atau hanya isi kolom kosong).
4. **Normalisasi:** trim spasi, name title-case sesuai sumber, email lowercase, koordinat `NUMERIC(10,7)`, `lat` ∈ [-11.5, 6.5], `lng` ∈ [94, 142] (wilayah Indonesia).
5. **Afiliasi:** `confidence=confirmed` hanya jika ada bukti (situs resmi, SK, pengurus); `indicative` untuk indikasi nama/jaringan; selain itu `unverified`.
6. **Validasi wilayah:** `region_code` wajib ada di `regions` dan `level=4` untuk lokasi baru; import OSM yang gagal spatial join masuk laporan gagal (tidak disimpan).
7. **Status awal import:** `pending`; verifikasi oleh admin wilayah mengubah ke `verified`/`rejected`/`needs_revision`.
8. **Foto:** file di R2; maks 5 foto/lokasi; 1 foto utama (`is_primary`, unique index); `has_photo` disinkronkan saat insert/delete foto.
9. **Waktu:** semua timestamp `TIMESTAMPTZ` UTC di DB, ditampilkan Asia/Jakarta (WIB) di UI.

---

## 7. Kamus Singkat Tabel Lain

| Tabel | Field kunci | Keterangan |
|-------|-------------|-----------|
| `users` | `email` (lowercase unik), `name`, `role`, `region_code`, `phone`, `is_active`, `last_login_at`, `invited_by` | Invite-only, tanpa password |
| `otp_codes` | `user_id`, `email`, `code_hash`, `expires_at`, `attempts`, `consumed_at`, `invalidated_at`, `request_ip` | Kode OTP di-hash, tidak pernah disimpan plaintext |
| `sessions` | `user_id`, `token_hash` (SHA-256 token cookie), `expires_at` (+8 jam), `revoked_at`, `ip_address`, `user_agent`, `last_seen_at` | Sesi opaque |
| `login_rate_limits` | `identifier`, `window_start`, `counter` | `otp_req:email:...`, `otp_req:ip:...`, `otp_verify:ip:...` |
| `location_photos` | `storage_key`, `url`, `thumbnail_key`, `thumbnail_url`, `mime_type`, `is_primary`, `sort_order`, `file_size_kb`, `width_px`, `height_px` | File di R2, bukan di DB |
| `verification_logs` | `location_id`, `actor_id`, `action`, `old_status`, `new_status`, `note` | Riwayat status |
| `activity_logs` | `user_id`, `action`, `entity_type`, `entity_id`, `ip_address`, `user_agent`, `payload` (JSONB) | Audit trail |
| `notifications` | `user_id`, `type`, `title`, `body`, `link`, `is_read`, `related_entity_type`, `related_entity_id` | In-app notification |
| `ai_bi_sessions` | `user_id`, `question`, `generated_sql`, `answer_text`, `answer_chart`, `execution_ms`, `is_cached`, `error_message` | Audit AI BI |
| `simas_masjid` | `card` (PK), `card_new`, `name`, `typologi`, `address`, `image_url`, `lat`, `lng`, `coord_quality` (`ok\|duplicate\|out_of_bounds\|missing`), `phone`, `email`, `website`, `tahun`, `pengurus`, `imam`, `khatib`, `muazin`, `remaja`, `tanah_name`, `fasilitas TEXT[]`, `kegiatan TEXT[]`, `detail_fetched_at`, `detail_error`, `prov_code`, `kab_code`, `kec_code`, `desa_code`, `provinsi_raw`, `kabupaten_raw`, `kecamatan_raw`, `promotion_status`, `location_id` | Staging dataset awal masjid SIMAS (320.293 baris) + hasil API detail (koordinat & atribut, gratis; ADR-0014); promosi ke `locations` per batch. Lihat `docs/masjid-simas.md` §4A |
| `field_definitions` | `key`, `label`, `description`, `field_type`, `is_required`, `is_active`, `applies_to`, `options`, `validation`, `group_label`, `sort_order` | Definisi field dinamis buatan admin pusat; key stabil, tipe tak bisa diubah bila sudah ada nilai |
| `location_field_values` | `location_id`, `field_id`, `value_text`, `value_number`, `value_boolean`, `value_date`, `value_json` | Nilai field dinamis (EAV bertipe); PK `(location_id, field_id)` |
| `okr_periods` | `year`, `quarter` (NULL = tahunan), `label`, `starts_on`, `ends_on`, `status` | Periode OKR; unik `(year, quarter)` |
| `okr_objectives` | `period_id`, `region_level`, `region_code` (NULL = semua wilayah level), `parent_objective_id`, `title`, `weight`, `status` | Objective; kuartalan dapat menaut ke objective tahunan |
| `okr_key_results` | `objective_id`, `annual_key_result_id`, `title`, `measure_type`, `unit`, `data_source`, `field_id`, `baseline`, `target`, `direction`, `weight` | Key Result; `data_source = dynamic_field` menaut ke `field_definitions` |
| `okr_kr_breakdowns` | `key_result_id`, `quarter`, `target`, `weight`, `note` | Pembagian target KR tahunan per kuartal (dinamis) |
| `okr_progress` | `key_result_id`, `region_code`, `current_value`, `progress_pct`, `status`, `note`, `evidence_url` | Capaian per wilayah; unik `(key_result_id, region_code)` |
| `mv_okr_leaderboard` | `period_id`, `region_level`, `region_code`, `region_name`, `parent_code`, `score`, `objectives_scored`, `rank`, `refreshed_at` | Papan peringkat provinsi & kab/kota |

### 7.2 Aturan seed akun Workspace

`db/seed/data/workspace-accounts.csv` (110 akun: 38 `admin_provinsi`, 65 `admin_kabkota` — 27 Jabar + 38 Jatim, 7 `superadmin`) menjadi seed `users`. Kolom `role` & `region_code` mengikuti daftar; email lowercase unik. Detail & checklist: `docs/akun-workspace.md`.

### 7.1 Aturan pemetaan nama wilayah SIMAS → Kemendagri

Normalisasi (NFKD ASCII, lowercase, buang kata `Kabupaten/Kab./Kota/Kecamatan/Kec./Kelurahan/Desa`, buang tanda baca) lalu cocokkan berjenjang provinsi → kab/kota (pembeda kab vs kota) → kecamatan → desa (hanya di dalam kecamatan yang sama). Alias manual yang terverifikasi ada di `db/seed/data/simas-region-aliases.csv`. Hasil: 38/38 provinsi, 503/503 kab/kota, 6.206/6.206 nama kecamatan SIMAS terpetakan; 162.166 baris (50,6%) mendapat desa/kelurahan dari alamat. Detail & angka: `docs/masjid-simas.md`.

---

## 8. Enum & Kamus Field Dinamis dan OKR

### 8.1 `field_definitions.field_type`

| Nilai | Kolom nilai | Keterangan |
|-------|-------------|------------|
| `text`, `textarea` | `value_text` | teks bebas; `validation.minLength/maxLength/pattern` |
| `number` | `value_number` | desimal, `validation.min/max` |
| `integer` | `value_number` | bilangan bulat |
| `date` | `value_date` | ISO `YYYY-MM-DD` |
| `boolean` | `value_boolean` | ya/tidak |
| `select` | `value_text` | satu dari `options[].value` |
| `multiselect` | `value_json` | array string dari `options[].value` |
| `file` | `value_json` | array `{ key, name, size, mime }`; file di R2 prefix `fields/` |
| `url`, `email`, `phone` | `value_text` | format divalidasi zod |

`is_required` = wajib diisi sebelum verifikasi; `is_active` = tampil di form & dihitung kewajiban; `applies_to` default 6 tipe entitas (`mosque, school, pesantren, university, business, ngo`). Detail: `docs/dynamic-fields.md`.

### 8.2 Enum OKR

| Enum | Nilai |
|------|-------|
| `okr_region_level` | `nasional`, `provinsi`, `kabkota` |
| `okr_period_status` | `draft`, `active`, `closed` |
| `okr_measure_type` | `count`, `sum`, `average`, `percentage`, `currency`, `index`, `boolean` |
| `okr_data_source` | `manual`, `dynamic_field`, `location_stat` |
| `okr_direction` | `increase`, `decrease` |
| `okr_progress_status` | `not_started`, `on_track` (≥70%), `at_risk` (≥40%), `off_track` (<40%), `achieved` (≥100%) |

Detail rumus progress, rollup tahunan, dan leaderboard: `docs/okr.md`.
