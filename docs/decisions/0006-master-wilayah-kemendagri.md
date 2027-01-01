# ADR-0006 — Master Wilayah Kemendagri 2025 (38 Provinsi, 91.599 Baris) Dijadikan Dataset Repo

- **Status:** Diterima (1 Januari 2027)
- **Konteks:** Aplikasi membutuhkan cascading Provinsi → Kabupaten/Kota → Kecamatan → Desa/Kelurahan yang konsisten untuk RBAC, filter, statistik, dan pemetaan dataset awal masjid SIMAS. Sebelumnya `docs/erd.md` menyebut angka perkiraan (±514, ±7.277, ±83.762) dan sumber "diunduh saat seed".

## Keputusan
- Master wilayah = **Kepmendagri No. 300.2.2-2430 Tahun 2025** dari repo `cahyadsn/wilayah` (MIT): `db/wilayah.sql` + `db/wilayah_level_1_2.sql` (centroid & penduduk level 1–2).
- Hasil olahan **dibundel di repo**: `db/seed/data/regions.csv.gz` — **91.599 baris**: 38 provinsi, 514 kab/kota (416 kabupaten + 98 kota), 7.285 kecamatan, 83.762 desa/kelurahan (75.266 desa + 8.496 kelurahan).
- Kode wilayah = kode Kemendagri bertitik (`34.04.15.2001`) → `regions.code` adalah PRIMARY KEY alami (tanpa `id` surrogate); `parent_code` selalu prefix kode.
- Generator deterministik di `scripts/regions/build-dataset.mjs` + `manifest.json` (SHA-256, jumlah baris). Seed membaca file ini secara streaming, bukan mengunduh saat runtime.
- Alias ejaan SIMAS → kode Kemendagri disimpan di `db/seed/data/simas-region-aliases.csv`.

## Konsekuensi
- Positif: satu sumber kode untuk semua `region_code`; seed reproducible & offline; tidak ada ketergantungan API pihak ketiga saat deploy; 100% kecamatan SIMAS dapat dipetakan (lihat ADR-0007).
- Negatif: bila Kemendagri merilis pemekaran baru, dataset harus di-build ulang (jalankan generator, commit, `db:seed`) — perubahan kode/wilayah dapat memengaruhi data lama; dokumentasikan di changelog.
