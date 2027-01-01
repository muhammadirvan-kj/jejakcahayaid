# ADR-0001 — 6 Tipe Entitas

- **Status:** Diterima (1 Januari 2027)
- **Konteks:** PRD v1.0 awalnya menyebut 3 tipe (Masjid, Sekolah, Pesantren). Prototype SPSN dan kebutuhan pemetaan aset umat yang lebih luas mencakup 6 tipe.

## Keputusan
`locations.type` memakai **6 tipe**: `mosque` (Masjid), `school` (Sekolah), `pesantren` (Pesantren), `university` (Universitas/Kampus), `business` (Lembaga Bisnis & UMK), `ngo` (NGO/LAZ). Metadata yang berbeda per tipe disimpan di `location_attributes` (EAV, key baku per tipe — `docs/data-dictionary.md` §3); relasi lintas tipe ke ormas di `location_affiliations`.

## Konsekuensi
- Positif: satu skema `locations` melayani semua tipe; map/direktori memakai `ENTITY_CONFIG` generik; tidak perlu migrasi saat menambah tipe.
- Negatif: validasi metadata harus ketat per tipe (zod) agar EAV tidak menjadi "tempat sampah"; laporan & statistik harus mendefinisikan 6 tipe sejak awal.
- Bila Pak Irvan memutuskan kembali ke 3 tipe, cukup memangkas nilai CHECK/enum, `ENTITY_CONFIG`, dan menu — struktur tabel tidak berubah.
