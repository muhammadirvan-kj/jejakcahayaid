# Dataset Awal Masjid — SIMAS Kemenag

Analisis dataset awal masjid dari SIMAS (Sistem Informasi Masjid, Kementerian Agama) yang dibagikan Pak Irvan melalui Google Drive (`masjids`), serta rencana integrasinya agar **konsisten** dengan master wilayah (Kemendagri) dan skema aplikasi.

- **Sumber asli:** `https://simas.kemenag.go.id/api/simas/wilayah/profil/masjid` (API publik, tanpa auth, `perPage` maks 36)
- **Tanggal ambil:** 30 Desember 2026, 07:41–08:06 UTC (14:41–15:06 WIB)
- **File di folder Drive:** `data/masjids.csv` (46 MB), `data/masjids.jsonl` (86 MB), `data/masjids.sqlite` (59 MB), `data/summary.json`, `scripts/scrape.py`, `scripts/build.py`, `README.md`
- **Salinan kerja lokal:** `/Users/irvan/OpenBot/Shared/Transfers/jejakcahaya-drive/` (tidak di-commit ke repo)

---

## 1. Profil Data

| Metrik | Nilai |
|--------|-------|
| Baris CSV | **320.293** |
| `card` unik (nomor registrasi SIMAS) | **320.293** (1 card ganda di API: `01.4.18.02.04.000130` untuk 2 id → sudah didedup oleh scraper) |
| Provinsi | **38** (seluruh provinsi Indonesia, termasuk 6 provinsi Papua) |
| Kabupaten/Kota | **503** nama unik |
| Kecamatan | **6.206** nama unik |
| Desa/Kelurahan | **tidak ada kolom** — sebagian hanya tersirat dalam `address` |
| Koordinat (lat/lng) | **tidak ada di API daftar**; tersedia di **API detail** per `card` (lihat §4A; sampel 216/216 punya koordinat) |
| Kontak (telepon/email/website) | **tidak ada** |
| Foto | 57.374 baris (17,9%) punya `image` (URL SIMAS); 262.919 kosong |
| Kolom | `id`, `card`, `name`, `typologi`, `provinsi`, `kabupaten`, `kecamatan`, `address`, `image` |

### Sebaran per tipologi

| `typologi` | Jumlah | % |
|------------|-------:|---:|
| Masjid Jami | 257.391 | 80,4% |
| Masjid di Tempat Publik | 56.107 | 17,5% |
| Masjid Besar | 5.193 | 1,6% |
| Masjid Bersejarah | 1.081 | 0,3% |
| Masjid Agung | 475 | 0,15% |
| Masjid Raya | 44 | 0,01% |
| Masjid Nasional | 1 | — |
| Masjid Negara | 1 | — |

### Sebaran terbesar per provinsi

| Provinsi | Masjid | Provinsi | Masjid |
|----------|-------:|----------|-------:|
| Jawa Barat | 65.764 | Sumatera Selatan | 10.104 |
| Jawa Timur | 55.347 | Banten | 9.980 |
| Jawa Tengah | 54.681 | D.I. Yogyakarta | 8.821 |
| Sulawesi Selatan | 15.721 | Riau | 7.792 |
| Lampung | 13.273 | Nusa Tenggara Barat | 6.036 |
| Sumatera Utara | 11.450 | Sumatera Barat | 5.824 |

Sisanya tersebar hingga provinsi baru Papua (Papua Pegunungan 18, Papua Selatan 104, Papua Tengah 105, Papua Barat Daya 290).

### Kualitas data yang perlu diperhatikan

1. **Tanpa koordinat** → tidak bisa langsung tampil sebagai marker peta. Perlu geocoding (OSM/Nominatim, Google, atau agen lapangan) sebelum masuk lapisan peta presisi.
2. **Tanpa kode wilayah** → hanya nama provinsi/kabupaten/kecamatan (ejaan SIMAS bisa beda: "Kabupaten Pangkajene dan Kepulauan", "Tanjung Pandan" vs "Tanjungpandan", "Muntok" vs "Mentok", "Dompelas" vs "Dampelas").
3. **Tanpa desa** → hanya ±50,6% alamat menyebut nama desa/kelurahan yang cocok dengan data Kemendagri (lihat §2).
4. **Nama tidak seragam** (huruf kapital semua, spasi ganda, singkatan "MASJID TAQWA  AL JALIL").
5. **Foto** menunjuk URL SIMAS — belum tentu boleh dipakai/dihotlink; jangan diimpor otomatis ke R2 tanpa cek lisensi/kualitas.
6. **`card`** adalah kunci unik terbaik (nomor registrasi Kemenag) → cocok jadi `external_ref` dengan `source='kemenag_import'`.
7. **Volume besar** (320 ribu) → jangan langsung masuk antrian verifikasi kontributor.

---

## 2. Pemetaan Wilayah SIMAS → Kemendagri

Master wilayah yang dipakai: **Kepmendagri No. 300.2.2-2430 Tahun 2025** (dataset `cahyadsn/wilayah`, MIT) yang di-seed ke tabel `regions` — **38 provinsi, 514 kab/kota, 7.285 kecamatan, 83.762 desa/kelurahan (91.599 baris)**. Kode mengikuti format Kemendagri bertitik (`34.04.15.2001`) — sama dengan `region_code` di seluruh skema.

### Hasil pemetaan (100% kecamatan)

| Tingkat | Nama unik SIMAS | Terpetakan ke kode Kemendagri | Baris masjid |
|---------|---------------:|------------------------------:|-------------:|
| Provinsi | 38 | **38 / 38 (100%)** | 320.293 |
| Kabupaten/Kota | 503 | **503 / 503 (100%)** | 320.293 |
| Kecamatan | 6.206 | **6.206 / 6.206 (100%)** | 320.293 |
| Desa/Kelurahan (dari `address`) | — | **162.166 baris (50,6%)** | 162.166 |
| Hanya sampai kecamatan | — | 158.127 baris (49,4%) | 158.127 |

Cara pencocokan (implementasi di `scripts/import/` saat PR-9; prototipe sudah dijalankan):
1. Normalisasi: NFKD ASCII, lowercase, buang kata `Kabupaten/Kab./Kota/Kecamatan/Kec./Kelurahan/Desa` dan tanda baca.
2. Cocokkan berurutan: provinsi → kab/kota (dengan pembeda kab vs kota agar "Kabupaten Bandung" tidak tertukar "Kota Bandung") → kecamatan (exact, alias, lalu cocok tanpa spasi; mis. "Minasa Tene" → `73.10.10` Minasate'ne).
3. Alias manual untuk ejaan SIMAS yang berbeda: `Tanjung Pandan`→Tanjungpandan, `Muntok`→Mentok, `Dompelas`→Dampelas, `Air Gegas`→Airgegas, `nam Lingkuang`→Anam Lingkuang (13.05.17), `Geuruedong Pase`→Geureudong Pase — file `db/seed/data/simas-region-aliases.csv`.
4. Ekstraksi desa/kelurahan dari `address` (regex `Desa|Kelurahan|Ds.|Kel. <nama>`), lalu cocokkan nama ke daftar desa/kelurahan **di dalam kecamatan yang sama** (prefix 1–4 kata). Berhasil untuk 162.166 baris; sisanya `region_code` = kode kecamatan (level 3).

### Artefak hasil (di folder kerja, tidak di-commit)

| File | Isi |
|------|-----|
| `Shared/Transfers/jejakcahaya-drive/mapped/simas_masjid_mapped.csv.gz` (11 MB) | 320.293 baris + kolom `prov_code, kab_code, kec_code, desa_code, region_code, region_level` |
| `.../mapped/mapping-report.json` | ringkasan hasil pemetaan |
| `.../mapped/unmatched_kecamatan.csv` | kosong (0 baris tak terpetakan) |

Kolom hasil: `card, name, typologi, prov_code, kab_code, kec_code, desa_code, region_code, region_level, image_url, address, provinsi_simas, kabupaten_simas, kecamatan_simas`.

> Catatan: 162.166 desa hasil ekstraksi alamat berstatus indikatif (regex), bukan verifikasi lapangan. Saat promosi ke `locations`, `region_code` level 4 boleh dipakai, tetapi verifikasi akhir tetap oleh admin wilayah. Baris dengan `desa_code` kosong memakai kode kecamatan (level 3).

---

## 3. Keputusan Integrasi (Konsistensi dengan Skema)

| Aspek | Keputusan | Alasan |
|-------|-----------|--------|
| Master wilayah | Tabel `regions` (Kepmendagri 2025, kode bertitik), seed dari `db/seed/data/regions.csv.gz` | Satu sumber kode untuk semua `region_code` (user, lokasi, foto, SIMAS) |
| Penyimpanan awal | Tabel staging **`simas_masjid`** (PK `card`), bukan langsung `locations` | 320 ribu baris tanpa koordinat akan membanjiri antrian verifikasi & peta |
| Promosi ke lokasi | `locations.type='mosque'`, `source='kemenag_import'`, `external_ref=card`, `status='pending'`, `region_code = desa_code ?? kec_code` | Memakai enum & kolom yang sudah ada; dedup via unique `(type, external_ref)` |
| Koordinat | `lat/lng` **NULL** + `geo_precision='unknown'` sampai di-geocode | Jangan menampilkan titik palsu (centroid) seolah lokasi nyata; statistik tetap menghitung |
| Level wilayah lokasi | `region_code` boleh level 3 (kecamatan) untuk import; input kontributor tetap wajib level 4 | SIMAS hanya tahu kecamatan untuk ±49% baris |
| Atribut tipe | `location_attributes`: `tipologi_simas` = nilai typologi SIMAS, `sumber_data='simas'` | Metadata SIMAS tidak mengubah kolom inti |
| Statistik | `mv_stats_kecamatan` mengelompokkan `LEFT(region_code, 8)` | Level 3 & 4 terhitung ke kecamatan yang sama |
| Antrian verifikasi default | Hanya `source IN ('contributor','osm_import')`; import SIMAS lewat verifikasi massal per kecamatan | Fokus admin ke data yang siap diverifikasi |
| Foto | URL SIMAS hanya referensi; tidak diimpor ke R2 otomatis | Hak pakai & kualitas belum jelas; foto R2 berasal dari kontributor |
| Cron | Tidak wajib — MV di-refresh pasca-mutasi / manual; jadwal opsional | Volume & pola pemakaian tidak menuntut penjadwalan sekarang |

---

## 4. Rencana Import (masuk PR-1 & PR-9)

1. **PR-1 (Fondasi):** `npm run db:seed` mengisi `regions` (91.599 baris) dari `db/seed/data/regions.csv.gz` + superadmin. Idempotent.
2. **PR-9 (Import data):**
   - Script `scripts/import/simas.ts` membaca `masjids.csv` + `regions` (atau langsung file mapped), memetakan seperti §2, lalu `INSERT INTO simas_masjid ... ON CONFLICT (card) DO UPDATE`.
   - Script promosi `scripts/import/promote-simas.ts`: pilih cakupan (mis. 1 kabupaten/kota atau 1 kecamatan) → dedup nama+jarak terhadap `locations` → insert ke `locations` → update `simas_masjid.promotion_status/location_id`.
   - **Job detail SIMAS** (`scripts/import/simas-detail.ts`): ambil `lat/lng` + atribut tambahan per `card` dari API detail (`detail_fetched_at`), klasifikasikan `coord_quality`, lalu promosi memakai koordinat tersebut (`geo_precision='exact'` bila `ok`, `'kecamatan'` bila duplikat). Fallback geocoding (Photon/Nominatim/OSM) hanya untuk `missing`/`duplicate`.
   - Verifikasi massal admin wilayah per kecamatan (setujui semua masjid SIMAS di kecamatan tersebut setelah sampling).
3. **Acceptance:** seed regions dua kali tidak duplikat; `simas_masjid` = 320.293 baris; 100% `kec_code` valid; 162.166 baris punya `desa_code`; promosi 1 kecamatan tidak menghasilkan duplikat `external_ref`; peta hanya menampilkan yang berkoordinat.

---

## 4A. Koordinat & Atribut Tambahan — API Detail SIMAS (Gratis)

**Temuan 1 Jan 2027 (ADR-0014):** meskipun API daftar tidak memuat koordinat, **API detail SIMAS menyimpannya**:

```
GET https://simas.kemenag.go.id/api/simas/wilayah/profil/masjid/{card}
→ { "data": { id, card, card_new, name, address,
              lat: "-7.02011000000000000000", lng: "107.52879000000000000000",
              provinsi_name, kabupaten_name, kecamatan_name, tipologi_name, tanah_name,
              phone, email, web, tahun, pengurus, imam, khatib, muazin, remaja },
    "fasilitas": ["Sarana Ibadah", ...], "kegiatan": ["Menyelenggarakan ...", ...], ... }
```

Contoh: Al-FATHU `01.2.13.04.26.000188` → `lat=-7.020110, lng=107.528790` (sama dengan halaman profil `simas.kemenag.go.id/profil/masjid/...`). Diagram peta di halaman profil memakai Google Maps (`lat`, `mlon`).

**Hasil uji sampel (216 kartu acak, 1 Jan 2027):**

| Metrik | Hasil |
|--------|-------|
| Kartu berhasil diambil | 216/216 (0 error) |
| Punya `lat`/`lng` valid (dalam batas Indonesia) | **216/216 (100%)** |
| `tahun` berdiri | 100% |
| `pengurus` / `imam` / `khatib` / `muazin` / `remaja` | 89% / 90% / 83% / 69% / 53% |
| `phone` / `email` / `web` | 48% / 10% / 5% |
| `tanah_name` / `tipologi_name` | 100% / 100% |
| Kualitas koordinat | ada duplikat: 3 pasang koordinat identik di 96 sampel; 27 masjid berbagi satu titik `(-1.80146, 116.14746)` → perlu `coord_quality` |
| Kecepatan | 6 worker ≈ 2,5 req/s (120 req/48 dtk); 12 worker ≈ 1,5 req/s (server membatasi) → est. **± 35–60 jam** untuk 320.293 kartu, bisa bertahap & resume |

**Rencana eksekusi (semua gratis):**
1. **Import daftar** ke staging `simas_masjid` (320.293 baris, sudah siap di `mapped/simas_masjid_mapped.csv.gz`).
2. **Job pengayaan detail** `scripts/import/simas-detail.ts`: pilih `card WHERE detail_fetched_at IS NULL`, 6 worker + backoff, simpan `lat`, `lng`, `card_new`, `phone`, `email`, `website`, `tahun`, `pengurus`, `imam`, `khatib`, `muazin`, `remaja`, `tanah_name`, `fasilitas`, `kegiatan`, `detail_fetched_at` / `detail_error`. Jalankan per batch/provinsi (prioritas Jabar, Jatim, Jateng, DIY) — bisa dilanjutkan kapan saja.
3. **Klasifikasi koordinat** saat job/setelahnya: `coord_quality` = `ok` (valid & tidak dipakai masjid lain dalam radius/identik), `duplicate` (banyak masjid berbagi koordinat sama → dicurigai titik kantor/desa), `out_of_bounds` (di luar Indonesia), `missing`. Validasi latitude −11,5…6,5; longitude 94…141,5.
4. **Promosi ke `locations`:** `coord_quality='ok'` → `lat/lng` SIMAS, `geo_precision='exact'`; `'duplicate'` → centroid kecamatan, `geo_precision='kecamatan'` (marker perkiraan, tidak diklaim tepat); `'missing'/'out_of_bounds'` → fallback centroid kecamatan/geocoding atau `unknown`.
5. **Fallback gratis (opsional):** centroid kecamatan via Photon/Nominatim (7.285 request @ ±1 dtk ≈ 2 jam) untuk kasus duplikat/hilang; OSM Overpass untuk masjid yang tidak terdaftar di SIMAS.
6. **Atribut ikut dipromosikan:** `tahun` → `locations.year_established`; `phone/email/web` → kolom `locations`; `tipologi_simas`, `card_new`, `tanah_simas`, `fasilitas_simas`, `kegiatan_simas`, `jumlah_pengurus`, `jumlah_imam`, `jumlah_khatib`, `jumlah_muazin`, `jumlah_remaja` → `location_attributes` (metadata sistem/impor, bukan field dinamis admin). Isi brief pimpinan (fasilitas, kegiatan, SDM) jadi tersedia tanpa input ulang.

**Kenapa bukan geocoding berbayar sebagai sumber utama?** Data resmi SIMAS sudah memuat titik koordinat; tidak perlu biaya Google Geocoding. Geocoding hanya fallback bila koordinat SIMAS hilang/suspicious.

---

## 5. Rekomendasi Lanjutan (opsional)

- **Geocoding** hanya cocok untuk tingkat kecamatan/desa; untuk 320 ribu titik butuh layanan berbayar atau bertahap per wilayah prioritas (mis. mulai DIY/Jawa).
- **Deduplikasi dengan OSM** (masjid sudah dipetakan di OSM) → OSM punya koordinat yang bisa memperkaya `lat/lng`; cocokkan nama + jarak < 50 m.
- **Foto SIMAS**: minta izin/cek syarat sebelum mirror ke R2; untuk awal jadikan referensi saja.
- **Data diff berikutnya**: scraper `scripts/scrape.py` bisa dijalankan ulang berkala (di luar aplikasi) untuk memperbarui `simas_masjid` (card baru).
