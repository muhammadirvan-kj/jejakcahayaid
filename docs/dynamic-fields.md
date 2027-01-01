# Field Dinamis per Segmen — Konsep & Rancangan

Status: konsep disetujui untuk diimplementasikan (ADR-0010). Tidak ada `ALTER TABLE` saat pusat meminta field baru — admin cukup menambah definisi field lewat aplikasi.

## 1. Kebutuhan

- Pusat dapat kapan saja meminta data tambahan (mis. "luas tanah", "jumlah santri mukim", "nomor SK DKM", "dokumen legalitas").
- Admin pusat menentukan **tipe field** (teks, angka, tanggal, pilihan, unggah file, dll.) dan **status wajib/opsional**.
- Field berlaku ke **semua segmen** (6 tipe entitas: masjid, sekolah, pesantren, kampus, bisnis/UMK, NGO/LAZ). Opsional dibatasi ke subset tipe bila suatu saat perlu.
- Data yang sudah terkumpul tidak boleh hilang/rusak; field baru langsung dipakai tanpa deploy.
- Data field dinamis harus bisa **direkap dan dianalisis**: `SUM`, `AVG`, `COUNT`, `GROUP BY`, filter, dan export — per wilayah maupun per tipe entitas.

## 2. Keputusan Desain

1. **Definisi field terpisah dari nilai.** `field_definitions` = metadata (key, label, tipe, wajib, opsi, validasi, urutan, aktif). `location_field_values` = nilai per lokasi per field.
2. **EAV bertipe, bukan satu kolom teks.** Nilai disimpan di kolom bertipe sesuai jenisnya (`value_text`, `value_number`, `value_boolean`, `value_date`, `value_json`) sehingga bisa di-`SUM`/`GROUP BY`/index tanpa casting. `value_json` (JSONB, GIN) hanya untuk multiselect & file (array).
3. **Bukan JSONB tunggal per lokasi.** JSONB satu kolom memang fleksibel, tetapi statistik lintas field (`SUM` field X per kab/kota) jadi mahal dan sulit di-index. EAV bertipe lebih murah untuk rekap.
4. **Field dinamis TIDAK memakai `location_attributes`.** Tabel lama itu tetap ada untuk metadata sistem/impor (mis. `tipologi_simas`, `sumber_data`) yang key-nya ditentukan kode, bukan admin.
5. **Key stabil, label bebas berubah.** `field_definitions.key` (slug unik, lowercase `[a-z0-9_]+`) dipakai di query/ekspor; `label` hanya untuk tampilan. Tipe field tidak boleh diubah setelah ada nilai (buat field baru + nonaktifkan yang lama).
6. **Nonaktif, bukan hapus.** Field yang dinonaktifkan hilang dari form dan kewajiban wajib, tetapi definisi & nilainya tetap ada untuk historis/rekap. Hapus permanen definisi hanya jika belum punya nilai (atau superadmin dengan konfirmasi).
7. **Wajib dicek di server saat simpan/verifikasi**, bukan constraint DB (karena kewajiban bisa berubah kapan saja). Lokasi lama yang belum punya nilai field wajib yang baru ditambahkan akan ditandai "belum lengkap" dan muncul di antrian kelengkapan data, bukan otomatis ditolak.

## 3. Skema

```sql
CREATE TYPE field_type AS ENUM (
  'text', 'textarea', 'number', 'integer', 'date', 'boolean',
  'select', 'multiselect', 'file', 'url', 'email', 'phone'
);

CREATE TABLE field_definitions (
    id              BIGSERIAL PRIMARY KEY,
    key             VARCHAR(80)  NOT NULL UNIQUE,           -- slug stabil, mis. jumlah_santri_mukim
    label           VARCHAR(150) NOT NULL,                  -- tampilan, mis. "Jumlah Santri Mukim"
    description     TEXT,                                   -- teks bantuan di form
    field_type      field_type   NOT NULL,
    is_required     BOOLEAN      NOT NULL DEFAULT FALSE,    -- wajib diisi
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,     -- tampil di form & dihitung kewajiban
    applies_to      VARCHAR(20)[] NOT NULL                   -- nilai valid = enum locations.type (6 tipe)
                    DEFAULT ARRAY['mosque','school','pesantren','university','business','ngo']::VARCHAR(20)[],
                                                            -- default semua segmen
    options         JSONB,        -- select/multiselect: [{ "value": "mukim", "label": "Mukim" }, ...]
    validation      JSONB,        -- { min, max, minLength, maxLength, pattern, maxFiles, allowedMime, maxSizeMb }
    group_label     VARCHAR(80),  -- pengelompokan tampilan di form, mis. "Data Kelembagaan"
    sort_order      INTEGER      NOT NULL DEFAULT 0,
    created_by      BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    updated_by      BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_field_options CHECK (
        field_type NOT IN ('select','multiselect') OR options IS NOT NULL
    ),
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

### Pemetaan tipe → kolom nilai

| `field_type` | Kolom nilai | Catatan validasi |
|--------------|-------------|------------------|
| `text`, `textarea` | `value_text` | `minLength`/`maxLength`/`pattern` |
| `url`, `email`, `phone` | `value_text` | format divalidasi zod |
| `select` | `value_text` | harus salah satu `options[].value` |
| `number` | `value_number` | `min`/`max`, desimal (`NUMERIC(18,4)`) |
| `integer` | `value_number` | harus bulat |
| `date` | `value_date` | ISO `YYYY-MM-DD` |
| `boolean` | `value_boolean` | — |
| `multiselect` | `value_json` (array string) | tiap item ∈ `options[].value` |
| `file` | `value_json` (array objek) | `{ key, name, size, mime }`; file di R2 dengan presigned URL (pola sama dengan foto, bucket/prefix `fields/{fieldId}/{locationId}/...`), maks 5 file, 5 MB/file |

## 4. Alur Pemakaian

1. **Admin pusat membuat field** (`POST /api/fields`): pilih tipe, label, wajib/opsional, opsi (untuk pilihan), grup, urutan. Field aktif langsung muncul di form tambah/edit lokasi (semua segmen, atau subset `applies_to`) dan di form kelengkapan data lokasi lama.
2. **Kontributor / admin wilayah mengisi nilai** lewat `POST/PATCH /api/locations/{id}` (field dinamis disertakan dalam payload yang sama) atau `PUT /api/locations/{id}/fields` (khusus form "Lengkapi Data"). Nilai di-upsert per `(location_id, field_id)`; nilai yang dikosongkan dihapus.
3. **Verifikasi:** sebelum lokasi bisa `verified`, server memeriksa semua field aktif dengan `is_required = true` yang `applies_to` mencakup tipe lokasi tersebut harus punya nilai. Bila belum → `422 FIELD_REQUIRED` dengan daftar `missing`.
4. **Perubahan definisi:** ubah label/opsi/urutan/status wajib boleh kapan saja (berlaku instan). Ganti `field_type` ditolak (`409 FIELD_TYPE_IMMUTABLE`) bila sudah ada nilai; alihkan dengan membuat field baru.
5. **Cache:** daftar definisi aktif adalah data non-user → `"use cache"` dengan tag `field-definitions`; setiap mutasi definisi memanggil `revalidateTag("field-definitions")`. Form selalu memuat definisi terbaru saat halaman dibuka.

## 5. Rekap & Statistik Field Dinamis

Semua query di `db/queries/fields.ts`, parameterized, filter wilayah memakai scope user (`l.region_code = $scope OR l.region_code LIKE $scope || '.%'`) dan opsional `type`.

```sql
-- Rekap angka: SUM / AVG / COUNT per field number (contoh: jumlah_santri_mukim per kab/kota)
SELECT r.code, r.name,
       SUM(v.value_number)::float8 AS total,
       AVG(v.value_number)::float8 AS rata_rata,
       COUNT(v.value_number)      AS terisi
FROM location_field_values v
JOIN field_definitions f ON f.id = v.field_id AND f.key = $1
JOIN locations l         ON l.id = v.location_id AND l.status = 'verified'
JOIN regions   r         ON r.code = LEFT(l.region_code, 4)      -- level 1: 2 digit; provinsi: LEFT(...,2)
WHERE l.region_code LIKE $2 || '.%'                              -- scope wilayah
GROUP BY r.code, r.name
ORDER BY total DESC;
```

```sql
-- Distribusi pilihan: COUNT + GROUP BY (contoh: status_tanah)
SELECT v.value_text AS opsi, COUNT(*) AS jumlah
FROM location_field_values v
JOIN field_definitions f ON f.id = v.field_id AND f.key = $1
JOIN locations l         ON l.id = v.location_id AND l.status = 'verified'
WHERE ($2::text IS NULL OR l.region_code = $2 OR l.region_code LIKE $2 || '.%')
GROUP BY v.value_text
ORDER BY jumlah DESC;
```

- **Multiselect:** `jsonb_array_elements_text(v.value_json) AS opsi` lalu `GROUP BY opsi`.
- **Boolean:** `GROUP BY v.value_boolean`.
- **Persentase kelengkapan:** `COUNT(*) FILTER (WHERE v.location_id IS NOT NULL) / COUNT(*)` terhadap total lokasi terverifikasi pada segmen & scope.
- **Index yang dipakai:** `idx_lfv_field_number` / `idx_lfv_field_text` (filter `field_id` + agregasi), join ke `locations` via PK. Untuk > 1 juta nilai per field, tambahkan materialized view per field number panas (pola refresh sama dengan ADR-0008), bukan prematur.
- **Export:** `/api/exports` tipe `field_values` (kolom: kode wilayah, nama lokasi, tipe, status, satu kolom per field terpilih) memakai `exceljs` streaming.
- **AI BI:** role `ai_readonly` diberi `SELECT` pada `field_definitions` & `location_field_values`; prompt AI BI menyertakan daftar definisi aktif agar bisa menyusun query agregasi.

## 6. Otorisasi (ringkas; detail di `docs/rbac-matrix.md`)

| Aksi | superadmin | admin_nasional | admin_provinsi | admin_kabkota | kontributor | viewer |
|------|:---------:|:--------------:|:--------------:|:-------------:|:-----------:|:------:|
| Lihat definisi field aktif | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Kelola definisi field (buat/ubah/nonaktifkan) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Isi nilai field pada lokasi | ✅ | ✅ | ✅ (scope) | ✅ (scope) | miliknya | ❌ |
| Lihat rekap/statistik field | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| Export nilai field | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |

## 7. Kontrak API

| Method & Path | Auth | Keterangan |
|---|---|---|
| `GET /api/fields` | sesi | Daftar definisi field. Query `?active=1` (default untuk form), `?type=mosque`, `?includeInactive=1` (admin). |
| `POST /api/fields` | admin_nasional+ | Buat definisi. Body: `{ key?, label, description?, fieldType, isRequired?, isActive?, appliesTo?, options?, validation?, groupLabel?, sortOrder? }` (`key` dibuat dari label bila kosong). |
| `PATCH /api/fields/{id}` | admin_nasional+ | Ubah definisi (label, deskripsi, wajib, aktif, opsi, validasi, urutan, appliesTo). Ganti `fieldType` bila sudah ada nilai → `409`. |
| `DELETE /api/fields/{id}` | superadmin | Hapus permanen hanya bila belum ada nilai; selain itu nonaktifkan. |
| `GET /api/locations/{id}/fields` | sesi + scope | Definisi aktif untuk tipe lokasi + nilai tersimpan + daftar `missing` field wajib. |
| `PUT /api/locations/{id}/fields` | kontributor (miliknya) / admin wilayah (scope) | Simpan nilai field dinamis. Body: `{ "values": { "<key>": <nilai> } }`. Validasi tipe/opsi/wajib → `400`/`422`. |
| `GET /api/stats/fields` | admin wilayah+ | Rekap. Query: `key` (boleh berulang), `agg=sum\|avg\|count\|distribution`, `groupBy=provinsi\|kabkota\|kecamatan\|none`, `type`, `region`. Respons: `{ data: { field, agg, rows: [{ regionCode, regionName, value, filled, total }] } }`. |
| `POST /api/fields/{id}/files` | sesi + scope | Minta presigned PUT ke R2 untuk field bertipe `file` → `{ data: { uploadUrl, key, expiresIn } }`; nilai disimpan lewat `PUT .../fields`. |

Contoh `PUT /api/locations/123/fields`:

```json
{
  "values": {
    "jumlah_santri_mukim": 412,
    "status_tanah": "wakaf",
    "program_unggulan": ["tahfiz", "bahasa_arab"],
    "dokumen_legalitas": [{ "key": "fields/7/123/sk.pdf", "name": "SK.pdf", "size": 180233, "mime": "application/pdf" }]
  }
}
```

## 8. Test Wajib

- Unit: validasi tiap tipe field (termasuk opsi tidak valid, angka negatif di bawah `min`, file > batas), slug key unik.
- Integrasi: tambah field baru → langsung muncul di `GET /api/fields` & form; isi nilai; rekap SUM/GROUP BY benar; field wajib menghalangi verifikasi sampai diisi; nonaktifkan field → hilang dari form, nilai & rekap historis tetap ada; ganti tipe setelah ada nilai → 409.
- RBAC: admin wilayah tidak bisa membuat definisi; kontributor tidak bisa mengisi lokasi orang lain; scope wilayah di rekap.
