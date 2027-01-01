# OKR Wilayah & Kota — Konsep, Skema, dan Leaderboard

Status: konsep disetujui untuk diimplementasikan (ADR-0011). OKR ditetapkan pusat per kuartal untuk tiap wilayah (provinsi) dan kota/kabupaten, dapat berbeda antar kuartal, dan OKR tahunan di-break ke kuartal secara dinamis.

## 1. Prinsip

- **Ditetapkan pusat, dikerjakan wilayah.** `superadmin` / `admin_nasional` membuat periode, objective, key result, target, dan pembagian target kuartalan. `admin_provinsi` / `admin_kabkota` hanya mengisi capaian untuk wilayahnya sendiri.
- **Objective = "apa", Key Result = "seberapa banyak/dimana terukur".** Setiap KR punya tipe ukur, satuan, baseline, target, arah (naik/turun), bobot.
- **Satu sumber angka.** KR dapat diisi manual atau ditarik otomatis dari field dinamis (`field_definitions`, mis. `jumlah_santri_mukim`) / statistik lokasi (jumlah masjid terverifikasi, coverage desa) — lihat `docs/dynamic-fields.md`.
- **Tahunan → kuartalan dinamis.** OKR tahunan punya target tahunan; pembagian per kuartal disimpan di `okr_kr_breakdowns` dan dapat diubah pusat selama tahun berjalan (dengan audit). Kuartal dapat berdiri sendiri (OKR khusus kuartal) atau ditautkan ke OKR tahunan untuk rollup.
- **Leaderboard dihitung dari progress berbobot**, dibagi dua papan: **wilayah (provinsi)** dan **kota/kabupaten**. Papan kuartalan & tahunan berjalan (year-to-date) tersedia.
- **Tanpa cron wajib:** leaderboard memakai materialized view yang di-refresh pasca-mutasi (debounce) atau tombol "Segarkan Leaderboard" (pola ADR-0008).

## 2. Istilah & Hierarki

```
okr_periods (tahunan: quarter NULL) ──┬── okr_objectives (level provinsi/kabkota, region_code NULL = semua wilayah level itu)
                                       │        └── okr_key_results (target, bobot, sumber data)
                                       │                 ├── okr_kr_breakdowns (target per kuartal; khusus KR tahunan)
                                       │                 └── okr_progress (nilai capaian per region_code)
                                       └── okr_periods (kuartalan: quarter 1..4)
                                                └── okr_objectives (parent_objective_id → objective tahunan; opsional)
```

- **Objective level `provinsi`**: `region_code` boleh `NULL` (berlaku untuk 38 provinsi) atau kode provinsi tertentu (mis. OKR khusus DKI). Progress disimpan per provinsi.
- **Objective level `kabkota`**: `region_code` `NULL` (semua 514 kab/kota) atau kode kab/kota tertentu. Progress per kab/kota.
- **Level `nasional`** tidak masuk leaderboard; dipakai untuk OKR agregat nasional bila perlu.
- Kuartal dengan OKR berbeda: cukup buat objective/KR baru di periode kuartal tersebut — tidak ada constraint "harus sama dengan kuartal sebelumnya".

## 3. Skema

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
    quarter     SMALLINT CHECK (quarter BETWEEN 1 AND 4),       -- NULL = periode tahunan
    label       VARCHAR(80) NOT NULL,                            -- mis. "Q1 2027", "Tahunan 2027"
    starts_on   DATE NOT NULL,
    ends_on     DATE NOT NULL,
    status      okr_period_status NOT NULL DEFAULT 'draft',
    created_by  BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_okr_period_dates CHECK (ends_on >= starts_on),
    CONSTRAINT uq_okr_period UNIQUE NULLS NOT DISTINCT (year, quarter)   -- PostgreSQL 15+
);

CREATE TABLE okr_objectives (
    id                  BIGSERIAL PRIMARY KEY,
    period_id           BIGINT NOT NULL REFERENCES okr_periods(id) ON DELETE CASCADE,
    region_level        okr_region_level NOT NULL,
    region_code         VARCHAR(20) REFERENCES regions(code) ON DELETE RESTRICT,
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
    id                  BIGSERIAL PRIMARY KEY,
    objective_id        BIGINT NOT NULL REFERENCES okr_objectives(id) ON DELETE CASCADE,
    annual_key_result_id BIGINT REFERENCES okr_key_results(id) ON DELETE SET NULL, -- KR kuartalan → KR tahunan
    title               VARCHAR(200) NOT NULL,
    description         TEXT,
    measure_type        okr_measure_type NOT NULL,
    unit                VARCHAR(30),                    -- mis. "masjid", "%", "orang", "Rp"
    data_source         okr_data_source NOT NULL DEFAULT 'manual',
    field_id            BIGINT REFERENCES field_definitions(id) ON DELETE SET NULL, -- wajib bila data_source = 'dynamic_field'
    baseline            NUMERIC(18,4) NOT NULL DEFAULT 0,
    target              NUMERIC(18,4) NOT NULL,         -- target periode KR ini (kuartalan atau tahunan)
    direction           okr_direction NOT NULL DEFAULT 'increase',
    weight              NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK (weight > 0),
    sort_order          INTEGER NOT NULL DEFAULT 0,
    created_by          BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_okr_kr_field CHECK (data_source <> 'dynamic_field' OR field_id IS NOT NULL)
);

CREATE INDEX idx_okr_kr_objective ON okr_key_results(objective_id);
CREATE INDEX idx_okr_kr_annual ON okr_key_results(annual_key_result_id);

-- Pembagian target KR tahunan ke kuartal (dinamis; diedit pusat)
CREATE TABLE okr_kr_breakdowns (
    id             BIGSERIAL PRIMARY KEY,
    key_result_id  BIGINT NOT NULL REFERENCES okr_key_results(id) ON DELETE CASCADE,
    quarter        SMALLINT NOT NULL CHECK (quarter BETWEEN 1 AND 4),
    target         NUMERIC(18,4) NOT NULL,
    weight         NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK (weight > 0),  -- bobot kuartal thd tahunan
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
    progress_pct   NUMERIC(7,2)  NOT NULL DEFAULT 0,     -- dihitung service saat upsert; 0..100 (dicap untuk leaderboard)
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

> `progress_pct` disimpan agar leaderboard & sorting murah; rumus ada di `db/services/okr.ts` (satu sumber, dipakai ulang saat test). `period_id` tidak disimpan di `okr_progress` — periode diturunkan dari `key_result → objective → period` untuk menghindari data tidak konsisten.

## 4. Rumus Progress, Status, dan Rollup

**Progress KR (%)** — `baseline` = `b`, `target` = `t`, capaian = `c`:

```
increase: pct = (c - b) / NULLIF(t - b, 0) * 100
decrease: pct = (b - c) / NULLIF(b - t, 0) * 100
```

- `progress_pct` disimpan tanpa batas atas (bisa > 100 untuk capaian berlebih), tetapi **skor leaderboard memakai `LEAST(GREATEST(progress_pct, 0), 100)`** agar satu KR tidak mendominasi.
- Bila `t = b` (target sama dengan baseline): `pct = 100` bila `c` mencapai/melampaui `t` (arah diperhatikan), selain itu `0`.
- **Status:** `achieved` bila `pct >= 100`; `on_track` bila `pct >= 70`; `at_risk` bila `pct >= 40`; `off_track` bila `< 40`; `not_started` bila belum ada baris progress. Ambang ini konstanta di service (mudah diubah; bisa dibuat configurable kemudian).
- Nilai negatif diizinkan hanya untuk KR bertipe `index`/`average`; untuk `count`/`sum`/`currency`/`percentage` divalidasi `>= 0`.

**Skor objective per wilayah:**

```
skor_objective = Σ (bobot_KR × LEAST(GREATEST(pct_KR,0),100)) / Σ bobot_KR
```

**Skor wilayah (leaderboard):** hanya objective dengan `region_level` sesuai papan dan `(region_code IS NULL OR region_code = wilayah)` serta `status = 'active'`:

```
skor_wilayah = Σ (bobot_objective × skor_objective) / Σ bobot_objective
```

Wilayah tanpa satu pun progress (belum diisi) **tidak diberi peringkat** (ditampilkan terpisah sebagai "belum ada data").

**Rollup OKR tahunan (dinamis):**

- Pembagian target tahunan per kuartal = `okr_kr_breakdowns` (target kuartal, bobot). Pusat bebas mengubah pembagian; total target kuartal disarankan sama dengan target tahunan (UI menampilkan selisih; tidak memblokir, karena kuartal bisa saja di-over/under-target).
- Objective kuartalan menunjuk `parent_objective_id` → objective tahunan; KR kuartalan menunjuk `annual_key_result_id` → KR tahunan. Target KR kuartalan disalin dari breakdown saat dibuat (bisa disesuaikan).
- **Capaian tahunan berjalan (YTD):** jumlah capaian KR kuartalan tertaut (atau nilai `okr_progress` KR tahunan bila diisi langsung) dibandingkan target tahunan → `pct_tahunan`. Leaderboard tahunan memakai skor objective tahunan dengan `current_value` = rollup ini.
- Bila kuartal belum punya objective tertaut, target tahunan tetap bisa dipantau lewat breakdown (target vs realisasi kuartalan per KR tahunan).

Contoh: KR tahunan "Jumlah masjid terverifikasi di wilayah" target 1.200 (baseline 0). Breakdown: Q1 200, Q2 300, Q3 350, Q4 350. Objective Q1–Q4 masing-masing menaut ke objective tahunan; capaian Q1 180 → 90% (on_track, skor 90); YTD 180/1.200 = 15%. Bila pusat merevisi Q3 jadi 400 & Q4 300, leaderboard kuartalan berikutnya otomatis memakai target baru.

## 5. Leaderboard

Materialized view `mv_okr_leaderboard` (satu baris per periode × level × wilayah yang punya progress):

```sql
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
              ELSE '__.__' END                              -- progress harus di level yang sama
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
```

- **Refresh:** setelah upsert progress / perubahan objective (debounce ±15 menit via `pg` advisory lock atau penanda `okr_mv_dirty` di memori/DB), tombol admin "Segarkan Leaderboard", atau `POST /api/cron/refresh-stats` (opsional) yang kini juga me-`REFRESH MATERIALIZED VIEW CONCURRENTLY mv_okr_leaderboard`. Halaman leaderboard menampilkan `refreshed_at`. Bila MV belum pernah di-refresh, query fallback langsung (tanpa MV) untuk periode aktif.
- **Tampilan papan:** `level=provinsi` → 38 provinsi; `level=kabkota` → 514 kab/kota dengan filter provinsi (`?region=32`). Kolom: peringkat, wilayah, skor, jumlah objective terisi, tren vs kuartal sebelumnya (opsional). Admin provinsi melihat papan kab/kota provinsinya secara default.
- **Leaderboard tahunan:** `period_id` = periode tahunan; skor memakai objective tahunan dengan `current_value` hasil rollup (§4) — dihitung di query yang sama dengan menggabungkan `okr_progress` KR kuartalan yang tertaut.
- **Privasi:** leaderboard hanya skor agregat; nilai detail KR tetap mengikuti scope (admin kab/kota hanya melihat progress wilayahnya sendiri di halaman detail OKR).

## 6. Evaluasi Keterukuran Variabel

Sebelum periode diaktifkan, pusat meninjau tiap KR dengan rubrik ringan (ditampilkan di UI sebagai badge + checklist):

| Status | Kriteria | Contoh |
|--------|----------|--------|
| **Terukur otomatis** | `data_source` = `dynamic_field` (field aktif ada di `field_definitions`) atau `location_stat` | "Jumlah masjid terverifikasi", "Jumlah santri mukim (field `jumlah_santri_mukim`)" |
| **Terukur manual** | `manual`, ada satuan & target jelas, bukti bisa diunggah | "Persentase pengurus mengikuti pelatihan" |
| **Perlu perbaikan** | `manual` tanpa satuan, target ≤ baseline untuk arah naik, atau `dynamic_field` yang field-nya nonaktif | ditolak saat aktivasi sampai diperbaiki |

- Validasi aktivasi periode (`POST /api/okr/periods/{id}/activate`): setiap KR wajib punya `measure_type`, `unit` (kecuali `boolean`/`percentage`), `target` valid terhadap `baseline` & `direction`, dan `field_id` aktif bila `dynamic_field`. Mengembalikan `{ data: { ready: boolean, issues: [...] } }`.
- **Penarikan otomatis** (opsional, fase lanjut): nilai KR `dynamic_field` / `location_stat` dihitung dari query statistik (SUM/COUNT field dinamis dengan scope wilayah) saat halaman detail dibuka; admin wilayah cukup klik "Tarik Nilai" untuk mengisi `okr_progress` (tetap tersimpan sebagai snapshot dengan `evidence_url = null`, `note = "otomatis: field <key>"`). Sampai fitur itu aktif, nilai diisi manual dengan rujukan angka dari rekap field dinamis.

## 7. API

| Method & Path | Auth | Keterangan |
|---|---|---|
| `GET /api/okr/periods` | sesi (admin wilayah+) | Daftar periode + status. `?year=2027`. |
| `POST /api/okr/periods` | admin_nasional+ | Buat periode tahunan/kuartalan. Body `{ year, quarter?, label, startsOn, endsOn }`. |
| `PATCH /api/okr/periods/{id}` | admin_nasional+ | Ubah label/tanggal atau transisi status `draft → active → closed`. `closed` mengunci progress. |
| `GET /api/okr/objectives` | sesi (admin wilayah+) | Query `periodId`, `level`, `region` (scope divalidasi). Mengembalikan objective + KR + progress wilayah sesuai scope. |
| `POST /api/okr/objectives` | admin_nasional+ | Buat objective (body: `periodId, regionLevel, regionCode?, parentObjectiveId?, title, description?, weight?, sortOrder?`). |
| `PATCH /api/okr/objectives/{id}` / `DELETE` | admin_nasional+ | Ubah/hapus; hanya periode `draft`/`active` (hapus ditolak bila sudah ada progress, kecuali superadmin). |
| `POST /api/okr/objectives/{id}/key-results` | admin_nasional+ | Tambah KR (body: `title, measureType, unit?, dataSource, fieldId?, annualKeyResultId?, baseline, target, direction, weight`). |
| `PATCH /api/okr/key-results/{id}` / `DELETE` | admin_nasional+ | Ubah/hapus KR. |
| `PUT /api/okr/key-results/{id}/breakdown` | admin_nasional+ | Atur target kuartalan KR tahunan. Body `{ "quarters": [{ "quarter": 1, "target": 200, "weight": 1, "note": "..." }, ...] }` → ganti seluruh breakdown. Respons menyertakan `sumTarget` vs `annualTarget`. |
| `PUT /api/okr/progress` | admin wilayah (scope) / admin nasional+ | Upsert capaian. Body `{ keyResultId, regionCode, currentValue, note?, evidenceUrl? }`. Server menghitung `progressPct` & `status`. Periode `closed` → `409 PERIOD_CLOSED`; region di luar scope → `403 OUT_OF_SCOPE`; region tidak sesuai level objective → `400`. |
| `GET /api/okr/progress` | admin wilayah+ | Riwayat/daftar progress sesuai scope. Query `keyResultId` atau `periodId&region`. |
| `GET /api/okr/leaderboard` | admin wilayah+ | Query `periodId`, `level=provinsi\|kabkota`, `region?` (filter provinsi untuk papan kabkota), `limit?`. Respons `{ data: { period, level, refreshedAt, rows: [{ rank, regionCode, regionName, score, objectivesScored }] } }`. |
| `POST /api/okr/leaderboard/refresh` | superadmin / admin_nasional | `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_okr_leaderboard`. |

Contoh `PUT /api/okr/progress`:

```json
{ "keyResultId": 42, "regionCode": "32.04", "currentValue": 180, "note": "Data per 31 Maret", "evidenceUrl": "https://.../bukti.pdf" }
```

Respons: `{ "data": { "keyResultId": 42, "regionCode": "32.04", "currentValue": 180, "target": 200, "progressPct": 90, "status": "on_track", "updatedAt": "..." } }`.

## 8. Hak Akses

| Aksi | superadmin | admin_nasional | admin_provinsi | admin_kabkota | kontributor | viewer |
|------|:---------:|:--------------:|:--------------:|:-------------:|:-----------:|:------:|
| Lihat periode, objective, KR (scope) | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Buat/ubah periode, objective, KR, target, breakdown | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Isi progress | ✅ (semua) | ✅ (semua) | ✅ (hanya `region_code` = provinsinya, level provinsi) | ✅ (hanya `region_code` = kab/kotanya, level kabkota) | ❌ | ❌ |
| Lihat leaderboard | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Refresh leaderboard | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Export OKR | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |

Role baru tidak diperlukan — memakai 6 role yang ada. Pemetaan akun Workspace → role & `region_code` ada di `docs/akun-workspace.md`.

## 9. Halaman (UI)

| Rute | Isi | Akses |
|---|---|---|
| `/okr` | Ringkasan periode aktif, progress wilayah sendiri, tautan papan | admin wilayah+ |
| `/okr/kelola` | CRUD periode, objective, KR, breakdown kuartalan, aktivasi periode | superadmin, admin_nasional |
| `/okr/progress` | Form isi capaian per KR (scope wilayah sendiri) + riwayat | admin wilayah+ |
| `/okr/leaderboard` | Tab **Wilayah** & **Kota/Kabupaten**, filter provinsi, periode kuartal/tahunan, `refreshedAt` | admin wilayah+ |
| `/okr/export` | Export xlsx/pdf (memakai `exceljs`/`@react-pdf/renderer`) | admin wilayah+ |

## 10. Test Wajib

- Unit: rumus `progress_pct` (naik/turun, baseline = target, capaian negatif, capaian > target), status threshold, skor berbobot, rollup YTD.
- Integrasi: buat periode tahunan + breakdown 4 kuartal; buat objective kuartalan tertaut; isi progress Q1 → leaderboard Q1 berisi skor & rank benar; ubah breakdown Q3 → target KR Q3 berubah; periode `closed` menolak progress; MV refresh menghasilkan rank sesuai urutan skor.
- RBAC/scope: admin provinsi tidak bisa mengisi progress kab/kota atau provinsi lain; admin kab/kota hanya wilayahnya; admin wilayah tidak bisa membuat objective; kontributor/viewer ditolak.
- Performa: `EXPLAIN` leaderboard dari MV memakai index `(period_id, region_level, rank)`; papan 514 kab/kota < 100 ms.
