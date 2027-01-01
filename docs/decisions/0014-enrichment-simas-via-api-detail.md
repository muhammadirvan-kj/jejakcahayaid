# ADR-0014 — Koordinat & Atribut Masjid dari API Detail SIMAS (Gratis)

- **Status:** Diterima (1 Januari 2027)
- **Konteks:** Snapshot awal (30 Des 2026) hanya memanggil API daftar `GET /api/simas/wilayah/profil/masjid` yang tidak memuat koordinat. Pak Irvan menunjukkan halaman profil masjid SIMAS menampilkan "Lokasi di Peta" (mis. Al-FATHU `-7.020110, 107.528790`). Ternyata **API detail** `GET /api/simas/wilayah/profil/masjid/{card}` (publik, tanpa auth) mengembalikan `lat`, `lng`, `card_new`, `phone`, `email`, `web`, `tahun`, `pengurus`, `imam`, `khatib`, `muazin`, `remaja`, `tanah_name`, `tipologi_name`, `fasilitas[]`, `kegiatan[]`.
- **Uji sampel (1 Jan 2027):** 216 kartu acak (120 + 96) → **216/216 (100%) punya `lat`/`lng`** dalam batas Indonesia; tidak ada error. Field lain: `tahun` 100%, `pengurus` 89%, `imam` 90%, `khatib` 83%, `muazin` 69%, `phone` 48%, `email` 10%, `web` 5%. Ditemukan koordinat duplikat (mis. 27 masjid berbagi satu titik yang sama) → perlu `coord_quality`.

## Keputusan
1. **Sumber koordinat utama = API detail SIMAS** (gratis). Tidak perlu Google Geocoding/OSM sebagai sumber utama; OSM hanya pelengkap (mis. masjid yang tidak ada di SIMAS atau koreksi).
2. **Staging `simas_masjid` diperluas** dengan kolom `card_new`, `lat`, `lng`, `coord_quality` (`ok|duplicate|out_of_bounds|missing`), `phone`, `email`, `website`, `tahun`, `pengurus`, `imam`, `khatib`, `muazin`, `remaja`, `tanah_name`, `fasilitas TEXT[]`, `kegiatan TEXT[]`, `detail_fetched_at`, `detail_error`.
3. **Job pengayaan terpisah & idempotent** (`scripts/import/simas-detail.ts`, PR-9): pilih `WHERE detail_fetched_at IS NULL` (keyset per `card`), ambil detail dengan worker terbatas + backoff, simpan hasil/`detail_error`, bisa dijalankan ulang/melanjutkan; tidak memblokir import daftar.
4. **Promosi ke `locations`:** `coord_quality='ok'` → `lat/lng` SIMAS + `geo_precision='exact'`; `'duplicate'` → centroid kecamatan + `geo_precision='kecamatan'`; `'missing'/'out_of_bounds'` → fallback centroid kecamatan/geocoding atau `unknown`.
5. **Atribut SIMAS** (tahun berdiri, tanah, pengurus, imam, khatib, muazin, remaja, fasilitas, kegiatan) dipromosikan ke kolom inti (`year_established`, `phone`, `email`, `website`) atau `location_attributes` sistem (`tipologi_simas`, `tanah_simas`, `fasilitas_simas`, `kegiatan_simas`, `jumlah_pengurus`, `jumlah_imam`, dst.) — bukan field dinamis admin.
6. **Laju:** pengukuran 6 worker ±2,5 req/s (120 request/48 dtk); 12 worker ±1,5 req/s (server membatasi). Estimasi 320.293 request ± 35–60 jam bila berjalan terus; boleh bertahap per provinsi/kab/kota (mulai Jabar, Jatim, Jateng, DIY) karena `detail_fetched_at` memungkinkan resume. Hormati server: tidak lebih dari ~6 worker, backoff saat 429/5xx, jeda antar batch.

## Konsekuensi
- Positif: peta bisa terisi penuh gratis dari data resmi SIMAS sendiri; data brief pimpinan (fasilitas, kegiatan, SDM, tahun berdiri) langsung tersedia untuk dipromosikan; tidak ada biaya geocoding.
- Negatif: butuh ±1–2 hari fetch bertahap; kualitas koordinat SIMAS bervariasi (duplikat/salah titik) → ditandai `coord_quality` dan tetap perlu verifikasi admin; `card` lama vs `card_new` harus dipetakan (`external_ref` pakai `card`, `card_new` disimpan di atribut).
- Strategi sebelumnya (geocode 7.285 kecamatan berbayar) turun menjadi **fallback opsional** untuk koordinat duplikat/hilang.
