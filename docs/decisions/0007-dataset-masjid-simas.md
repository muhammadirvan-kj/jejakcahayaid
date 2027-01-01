# ADR-0007 — Dataset Awal Masjid SIMAS lewat Staging `simas_masjid`

- **Status:** Diterima (1 Januari 2027)
- **Konteks:** Pak Irvan memberikan dataset awal masjid dari SIMAS Kemenag (snapshot 30 Des 2026): **320.293 baris unik** (`card`), 38 provinsi, 503 kab/kota, 6.206 kecamatan. Data **tidak memiliki** koordinat, kode wilayah, desa/kelurahan sebagai kolom, kontak, maupun website; foto hanya 17,9%. Detail: `docs/masjid-simas.md`.

## Keputusan
1. **Staging dulu, bukan langsung `locations`:** data mentah + hasil pemetaan disimpan di tabel `simas_masjid` (PK `card`, FK `prov_code/kab_code/kec_code/desa_code` → `regions.code`, `promotion_status`, `location_id`). Promosi ke `locations` per batch/wilayah setelah dedup + geocoding.
2. **Pemetaan 100% kecamatan:** normalisasi nama + alias → 38/38 provinsi, 503/503 kab/kota, 6.206/6.206 nama kecamatan. Desa diekstrak dari `address` (regex) lalu dicocokkan di dalam kecamatan yang sama: **162.166 baris (50,6%)** mendapat kode desa/kelurahan; sisanya berhenti di kode kecamatan (level 3).
3. **Skema `locations` disesuaikan:** `lat`/`lng` boleh NULL; tambah `geo_precision` (`exact` | `kecamatan` | `unknown`, default `exact`); `region_code` boleh level 3 untuk import yang belum diketahui desanya (input kontributor tetap wajib level 4 + koordinat).
4. **Promosi:** `type='mosque'`, `source='kemenag_import'`, `external_ref = card`, `region_code = COALESCE(desa_code, kec_code)`, `lat/lng = NULL`, `geo_precision='unknown'`, `status='pending'`, attributes `tipologi_simas` & `sumber_data='simas'`. Unique index `(type, external_ref)` mencegah duplikat.
5. **Antrian verifikasi default** mengecualikan `source='kemenag_import'`; disediakan verifikasi massal per kecamatan. Statistik memakai `LEFT(region_code, 8)` agar level 3 & 4 terhitung ke kecamatan yang sama.
6. **URL foto SIMAS** tidak diimpor ke R2 otomatis (status referensi saja sampai hak pakai jelas).

## Konsekuensi
- Positif: 320 ribu masjid siap sebagai basis data awal tanpa merusak alur kontribusi/verifikasi; peta tidak menampilkan titik palsu; statistik tetap lengkap per kecamatan.
- Negatif: sampai geocoding dilakukan, data SIMAS tidak muncul sebagai marker peta; kualitas pemetaan desa dari alamat bersifat indikatif (diverifikasi saat promosi/verifikasi); perlu script import + geocoding di PR-9.
