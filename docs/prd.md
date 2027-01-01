# PRD — Jejak Cahaya (Sistem Pemetaan Spasial Nasional / SPSN)
**Platform Internal Kultural Jamaah — Versi Produksi**
Versi 1.1 (production baseline) | Klasifikasi: Internal

> Perubahan dari v1.0 (prototype): cakupan entitas diperluas menjadi 6 tipe, autentikasi OTP via email (Resend) bersifat invite-only, penyimpanan foto di Cloudflare R2, master wilayah 38 provinsi, aplikasi internal SSR yang tidak boleh terindeks mesin pencari, dan stack produksi Next.js 16 + Neon Postgres (raw SQL).

---

## 1. Latar Belakang & Visi

SPSN adalah platform pemetaan spasial nasional yang dirancang untuk memetakan, mengkuantifikasi, dan melacak aset kultural umat — **masjid, sekolah, pesantren, kampus, lembaga bisnis/UMK, dan lembaga NGO/LAZ** — di seluruh Indonesia hingga tingkat desa/kelurahan. Platform ini diinspirasi dari sistem regional DIY yang telah terbukti mampu memetakan ribuan titik secara akurat, dan kini diperluas ke skala nasional dengan tambahan lapisan kecerdasan buatan (AI Business Intelligence).

**Visi:** Menjadi sistem referensi tunggal (*single source of truth*) pemetaan aset kultural umat di Indonesia, yang dapat diakses, diperbarui, dan dianalisis oleh seluruh pemangku kepentingan dari tingkat pusat hingga desa.

**Misi:**
- Menyediakan data spasial aset kultural umat yang akurat dan terkini
- Memungkinkan kontributor daerah melakukan *marking* dan verifikasi data mandiri
- Menghadirkan AI BI yang bisa menjawab pertanyaan analitik berbasis data real-time

---

## 2. Tujuan Produk

| # | Tujuan | Indikator Keberhasilan |
|---|--------|----------------------|
| 1 | Peta nasional 6 tipe aset kultural umat | ≥ 80% desa terpetakan |
| 2 | Sistem kontribusi data terdistribusi | Kontributor aktif di ≥ 34 provinsi |
| 3 | Dashboard agregat per wilayah | Latensi query < 3 detik |
| 4 | AI BI: tanya-jawab data natural language | Pertanyaan terjawab dengan akurasi ≥ 85% |
| 5 | Manajemen pengguna berbasis peran (RBAC) | Zero akses tidak sah ke data sensitif |
| 6 | Platform internal yang aman | Tidak terindeks mesin pencari; akses hanya via OTP email terdaftar |

---

## 3. Cakupan Data

### 3.1 Enam Tipe Entitas

| Kode | Tipe | Cakupan / Sub-jenis | Estimasi Nasional | Sumber Data Primer |
|------|------|---------------------|-------------------|--------------------|
| `mosque` | Masjid | Masjid, musala/musholla, langgar | ~800.000 | OSM + kontributor lokal |
| `school` | Sekolah | SD, SMP, SMA, SMK, MI, MTs, MA (negeri/swasta) | ~400.000 | OSM + Kemendikbud/Kemenag |
| `pesantren` | Pesantren | Pondok pesantren, ma'had aly | ~40.000 | OSM + EMIS Kemenag |
| `university` | Universitas / Kampus | Perguruan tinggi, akademi, politeknik, institut, sekolah tinggi | ~4.500 | OSM + PDDikti/Kemendikbud |
| `business` | Lembaga Bisnis & UMK | Usaha mikro, kecil, menengah, besar (kuliner, retail, pertanian, jasa, koperasi, manufaktur, digital) | kontributor | Kontributor + asosiasi/UMKM |
| `ngo` | Lembaga NGO / LAZ | LAZ, BMT, kemanusiaan, tanggap bencana, advokasi, pendidikan | kontributor | Kontributor + BAZNAS/Kemenkumham |

Metadata khusus per tipe (contoh: akreditasi & jenjang untuk sekolah/kampus; skala & omzet untuk bisnis; kategori & legalitas untuk NGO/LAZ) disimpan di `location_attributes` (EAV) — lihat `docs/erd.md`.

> Tiga tipe pertama (`mosque`, `school`, `pesantren`) adalah cakupan inti PRD v1.0. Tiga tipe tambahan (`university`, `business`, `ngo`) berasal dari prototype dan menjadi cakupan resmi production.

### 3.2 Hierarki Wilayah

```
Provinsi (38)
  └── Kabupaten/Kota (514: 416 kabupaten + 98 kota)
        └── Kecamatan (7.285)
              └── Desa/Kelurahan (83.762: 75.266 desa + 8.496 kelurahan)
```

Master wilayah memakai **Kepmendagri No. 300.2.2-2430 Tahun 2025** (sumber `cahyadsn/wilayah`, MIT) dengan **38 provinsi** (termasuk provinsi pemekaran Papua) — total **91.599 baris** yang sudah dibundel sebagai dataset seed di `db/seed/data/regions.csv.gz`. Semua relasi FK wilayah mengacu ke `regions.code` (kode bertitik, mis. `34.04.15.2001`). Lihat `docs/erd.md` §1 dan `docs/masjid-simas.md`.

---

## 4. Cara Mendapatkan Data Awal

### 4.1 Master Kode Wilayah (Wajib Pertama)

**Sumber:** repositori GitHub komunitas open-source
- `cahyadsn/wilayah` — format SQL, diperbarui berkala (38 provinsi)
- `adiwismatama/wilayah-indonesia` — format JSON

**Langkah impor:** data diunduh ke `db/seed/data/` lalu dijalankan oleh seed idempotent (`npm run db:seed`) yang melakukan batch upsert (`ON CONFLICT (code) DO UPDATE`) ke tabel `regions`. Tabel `regions` wajib terisi penuh sebelum data POI diimpor — ini fondasi semua relasi FK.

### 4.2 Data Geospasial Mentah (OSM)

**Sumber:** Geofabrik Indonesia `indonesia-latest.osm.pbf` (~1,6 GB terkompresi).

```bash
# 1. Filter objek relevan
osmium tags-filter indonesia-latest.osm.pbf \
  nwr/amenity=school \
  nwr/amenity=college \
  nwr/amenity=university \
  nwr/amenity=place_of_worship \
  nwr/building=mosque \
  -o filtered_poi.osm.pbf

# 2. Export ke GeoJSON (point)
osmium export filtered_poi.osm.pbf --geometry-types=point -o master_poi_indonesia.json
```

### 4.3 Data Kemenag / Kemendikbud (Masjid, Pesantren & Sekolah)

- **SIMAS Kemenag** (https://simas.kemenag.go.id) — **dataset awal masjid** yang sudah diterima: snapshot 30 Des 2026, **320.293** catatan unik (`card`), 38 provinsi, 503 kab/kota, 6.206 kecamatan, 8 tipologi. Tanpa koordinat/kontak; 57.374 (17,9%) berfoto. Dipetakan 100% ke kode kecamatan Kemendagri, 162.166 baris (50,6%) juga ke desa/kelurahan; disimpan di staging `simas_masjid` lalu dipromosikan bertahap — lihat `docs/masjid-simas.md`.
- **EMIS Kemenag** (https://emis.kemenag.go.id) — data pesantren resmi (NSM).
- **PDDikti / Dapodik** — data kampus (kode PT) dan sekolah (NPSN).
- Format Excel/CSV, dinormalisasi sebelum masuk staging/seed.

### 4.4 Pipeline Penyelarasan Wilayah (Spatial Join)

Setiap POI harus dipasangkan ke `region_code` desa (level 4) yang sah:
1. **Point-in-polygon** dengan `@turf/boolean-point-in-polygon` terhadap batas desa (paling akurat).
2. **Fallback** string matching `addr:city` / `addr:subdistrict` terhadap `regions.name`.
3. Batch insert via `UNNEST` per 5.000 baris, idempotent berdasarkan `osm_id`.

---

## 5. Stack Teknologi (Produksi)

| Layer | Teknologi |
|-------|-----------|
| Framework | Next.js 16 (App Router, **SSR/RSC**) + TypeScript + React 19 |
| Styling | Tailwind CSS v4 + shadcn/ui (Radix) |
| Peta | Leaflet + `leaflet.markercluster` (client component, dynamic import) |
| Chart | Recharts |
| Rich text | TipTap |
| Drag & drop | dnd-kit |
| Backend API | Next.js Route Handlers (`app/api/{model}/route.ts`), **raw SQL** |
| Database | Neon Postgres serverless (region `aws-ap-southeast-1`) via `@neondatabase/serverless` |
| Migrasi & seed | Drizzle Kit (**hanya** generate/migrate schema & seed idempotent, bukan ORM runtime) |
| Auth | OTP 6 digit via **Resend** email; sesi opaque di database; invite-only |
| Storage foto | **Cloudflare R2** (S3-compatible, presigned URL) |
| Ekspor | `exceljs` (XLSX), `@react-pdf/renderer` (PDF), CSV/GeoJSON streaming |
| AI BI | Anthropic Claude API (`@anthropic-ai/sdk`) + role DB read-only |
| Hosting | Vercel |
| Geocoding | Nominatim (OSM) / opsional Google Maps |

**Aturan arsitektur wajib** — detail di `docs/trd.md`:
- Semua query SQL ditulis manual (raw) di `db/queries/{model}.ts`; route handler & komponen tidak boleh memuat SQL.
- Drizzle hanya untuk migrasi dan seed; tidak diimpor oleh kode runtime aplikasi.
- Halaman = Server Component (SSR); komponen client hanya untuk interaktivitas (peta, chart, form, editor).
- Aplikasi **internal**: seluruh respons wajib `noindex`.

---

## 6. Peran Pengguna (RBAC)

### 6.1 Daftar Role

| Kode Role | Nama | Cakupan Akses Data |
|-----------|------|-------------------|
| `superadmin` | Super Administrator | Seluruh Indonesia (termasuk hapus permanen & konfigurasi sistem) |
| `admin_nasional` | Admin Nasional | Seluruh Indonesia (tanpa hapus permanen) |
| `admin_provinsi` | Admin Provinsi | 1 provinsi yang ditugaskan |
| `admin_kabkota` | Admin Kabupaten/Kota | 1 kabupaten/kota yang ditugaskan |
| `kontributor` | Kontributor Lapangan | Hanya tambah & edit lokasi di wilayahnya, tidak delete |
| `viewer` | Penonton / Tamu | Read-only, tanpa data sensitif |

Cakupan wilayah `admin_*` / `kontributor` ditentukan oleh `users.region_code` dan berlaku untuk wilayah tersebut beserta seluruh turunannya (prefix kode wilayah).

### 6.2 Matriks Akses

| Aksi | superadmin | admin_nasional | admin_provinsi | admin_kabkota | kontributor | viewer |
|------|:---------:|:--------------:|:--------------:|:-------------:|:-----------:|:------:|
| Lihat peta semua wilayah | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Tambah lokasi baru | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Edit lokasi | ✅ | ✅ | ✅ (provinsi) | ✅ (kab) | ✅ (lokasi sendiri) | ❌ |
| Verifikasi lokasi | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Hapus lokasi | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Kelola pengguna | ✅ | ✅ | ✅ (bawahannya) | ✅ (bawahannya) | ❌ | ❌ |
| Akses AI BI | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Export data | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Import bulk data | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |

### 6.3 Autentikasi

- Login **hanya dengan OTP 6 digit yang dikirim via email (Resend)** — tidak ada password.
- **Invite-only**: OTP hanya dikirim untuk email yang sudah terdaftar di `users` dengan `is_active = true`. Pengguna baru dibuat oleh admin melalui menu Undang Pengguna.
- Kode OTP: berlaku 10 menit, maksimal 5 percobaan verifikasi, sekali pakai, kirim ulang minimal 60 detik.
- Sesi: opaque token acak 256-bit, disimpan sebagai hash SHA-256 di tabel `sessions`, cookie `HttpOnly; Secure; SameSite=Lax`, berlaku 8 jam, dapat direvoke.
- Detail teknis: `docs/trd.md` §5.

---

## 7. Struktur Menu & Navigasi

### 7.1 Sidebar Navigasi Utama (8 grup)

```
🗺️  PETA WILAYAH
    ├── Peta Masjid
    ├── Peta Sekolah (SD–SMA/SMK/MA)
    ├── Peta Kampus & Universitas
    ├── Peta Pesantren
    ├── Peta Lembaga Bisnis & UMK
    └── Peta Lembaga NGO / LAZ

📊  DEEP-DIVE WILAYAH
    ├── Ringkasan Nasional        (nasional, admin_nasional, superadmin)
    ├── Bedah Provinsi            (nasional & admin_provinsi)
    ├── Bedah Kab / Kota
    ├── Bedah Kecamatan
    └── Bedah Desa / Kel

📍  DATA MASTER (DIREKTORI)
    ├── Direktori Masjid
    ├── Direktori Sekolah
    ├── Direktori Kampus / PT
    ├── Direktori Pesantren
    ├── Direktori Lembaga Bisnis
    └── Direktori Lembaga NGO / LAZ

➕  KONTRIBUSI & MARKING
    ├── Tambah Lokasi Baru
    ├── Edit Lokasi
    └── Antrian Verifikasi

🤖  AI BUSINESS INTELLIGENCE
    └── Tanya AI (Natural Language Query)

📈  ANALITIK & LAPORAN
    ├── Dashboard Agregat
    ├── Statistik Wilayah
    ├── Trend & Perbandingan
    └── Export Data (CSV / Excel / PDF)

👥  KELOLA PENGGUNA
    ├── Daftar Pengguna
    ├── Undang Kontributor
    └── Log Aktivitas

⚙️  PENGATURAN
    ├── Profil Saya
    ├── Notifikasi
    └── Konfigurasi Sistem (Superadmin)
```

Menu disaring sesuai role (lihat `Sidebar.tsx` prototype sebagai referensi perilaku):
- `kontributor`: Peta, Direktori, Tambah Lokasi, Edit Lokasi, Profil.
- `viewer`: Peta, Direktori, Profil.
- `admin_kabkota`: tidak melihat Ringkasan Nasional & Bedah Provinsi.
- `admin_provinsi`: melihat Bedah Provinsi; tidak melihat Konfigurasi Sistem.
- `superadmin`: seluruh menu.

### 7.2 Sub-menu Per Halaman Entitas

Setiap halaman direktori (6 tipe) memiliki tab:
```
[Peta & Direktori] [Afiliasi] [Kapanewon/Kecamatan] [Korelasi] [Statistik]
```

---

## 8. Fitur Utama

### 8.1 Modul Peta Interaktif
- Semua role dapat melihat peta nasional dengan clustering marker.
- Filter: tipe entitas, afiliasi ormas, status verifikasi, provinsi/kabupaten/kecamatan/desa.
- Klik marker → panel detail (nama, alamat, foto, afiliasi, koordinat, status).
- Performa: query bounding-box server-side (hard cap 5.000 titik per request), marker clustering, lazy-load foto.
- Warna marker: `verified` hijau, `pending` kuning, `needs_revision` oranye, `rejected` merah, tanpa foto abu-abu.

### 8.2 Modul Kontribusi & Marking
- Form tambah lokasi: Tipe Lokasi* (6 tipe), Nama*, Provinsi* → Kab/Kota* → Kecamatan* → Desa/Kelurahan* (dropdown bertingkat), Koordinat* (pin peta atau lat/lng manual), Alamat, Afiliasi Ormas, Sub-afiliasi, Foto (maks 5, upload ke R2), Catatan, serta field tambahan sesuai tipe:
  - Sekolah/Kampus: jenjang, sektor (negeri/swasta), akreditasi, NPSN/kode PT.
  - Pesantren: jumlah santri mukim, nama pengasuh, kitab/program unggulan.
  - Bisnis: skala usaha, kisaran omzet, sektor usaha.
  - NGO/LAZ: kategori, legalitas (SK), jangkauan operasional.
- Record baru masuk dengan `status = 'pending'`, notifikasi ke admin wilayah, tercatat di `activity_logs` & `verification_logs`.

### 8.3 Modul Verifikasi
- Admin kabupaten/kota ke atas melihat antrian `pending` di wilayahnya.
- Keputusan: Setujui (→ `verified`) / Tolak dengan catatan (→ `rejected`) / Minta perbaikan (→ `needs_revision`).
- Notifikasi ke kontributor; lokasi verified tampil di peta dengan badge; log verifikasi mencatat verifikator & waktu.

### 8.4 Modul Dashboard Agregat
- Ringkasan nasional/provinsi/kabupaten: kartu total per tipe, persentase terverifikasi, breakdown afiliasi ormas, perbandingan kepadatan antar wilayah.
- Sumber angka: `mv_stats_kecamatan` (materialized view) yang di-refresh setelah mutasi data (debounce) atau lewat tombol admin "Segarkan Statistik" — **tanpa cron wajib** (lihat ADR-0008).

### 8.5 Modul AI Business Intelligence
- Pertanyaan bebas Bahasa Indonesia → jawaban analitik + tabel/grafik (Recharts).
- Arsitektur: Context Builder → Claude generate SQL → validasi allowlist → eksekusi dengan role `ai_readonly` → formatter → narasi.
- Keamanan: hanya `SELECT` ke tabel non-sensitif (`locations`, `regions`, `location_*`, `mv_stats_kecamatan`); dilarang akses `users`, `sessions`, `otp_codes`, `activity_logs`; statement timeout; rate limit 10 request/menit/user; cache hasil 5 menit; semua pertanyaan & SQL tercatat di `ai_bi_sessions`.

### 8.6 Modul Kelola Pengguna
- Mengundang pengguna baru via email (Resend): membuat record `users` dengan role & wilayah, lalu mengirim tautan aktivasi / langsung mengizinkan OTP.
- Menetapkan role & wilayah kerja; menonaktifkan akun; melihat log aktivitas per pengguna.

### 8.7 Modul Export & Laporan
- Export CSV / Excel (`exceljs`) / GeoJSON / PDF ringkasan wilayah (`@react-pdf/renderer`), dibatasi wilayah sesuai role.
- Export besar di-stream agar tidak memenuhi memori fungsi.

### 8.8 Modul Autentikasi OTP
- Input email → jika email terdaftar & aktif, kirim OTP 6 digit via Resend; respons selalu generik.
- Input OTP → verifikasi hash, batas percobaan, buat sesi 8 jam, catat `last_login_at` & `activity_logs`.
- Logout menghapus/menonaktifkan sesi. Sesi kedaluwarsa/direvoke → kembali ke halaman login.

### 8.9 Modul Field Dinamis per Segmen (baru, 1 Jan 2027)
- Admin pusat (`superadmin`/`admin_nasional`) menambah field kapan saja lewat aplikasi: label, tipe (`text`, `textarea`, `number`, `integer`, `date`, `boolean`, `select`, `multiselect`, `file`, `url`, `email`, `phone`), status **wajib/opsional**, opsi pilihan, validasi, grup, urutan; default berlaku ke **semua 6 segmen**.
- Tidak ada `ALTER TABLE`/deploy saat field ditambah. Definisi di `field_definitions`, nilai di `location_field_values` (EAV bertipe) — ADR-0010, detail `docs/dynamic-fields.md`.
- Field langsung muncul di form tambah/edit lokasi & form kelengkapan data; field wajib harus terisi sebelum verifikasi.
- Rekap & statistik dari field dinamis: `SUM`, `AVG`, `COUNT`, `GROUP BY` (pilihan/boolean/multiselect), filter tipe & wilayah, export. Field dapat dinonaktifkan tanpa menghapus data historis.

### 8.10 Modul OKR Wilayah & Kota + Leaderboard (baru, 1 Jan 2027)
- Pusat menetapkan OKR tiap kuartal untuk **provinsi** dan **kabupaten/kota** (boleh sama untuk semua wilayah atau khusus wilayah tertentu); OKR dapat berbeda antar kuartal.
- OKR tahunan dapat di-break ke 4 kuartal secara dinamis (target per kuartal dapat direvisi pusat); kuartal dapat ditautkan ke OKR tahunan untuk rollup YTD.
- Setiap key result: tipe ukur, satuan, baseline, target, arah, bobot, sumber data (`manual` / `dynamic_field` / `location_stat`). Evaluasi keterukuran variabel dilakukan saat aktivasi periode.
- Admin provinsi/kab/kota mengisi capaian wilayahnya; sistem menghitung progress & status (`not_started`, `on_track`, `at_risk`, `off_track`, `achieved`).
- **Leaderboard provinsi & kab/kota** (skor berbobot, peringkat, periode kuartal/tahunan) dari `mv_okr_leaderboard`; refresh pasca-mutasi/tombol admin — tanpa cron wajib. Detail: `docs/okr.md`.

### 8.11 Akun Google Workspace & Seed Pengguna (baru, 1 Jan 2027)
- Tim Workspace membuat email `@jejakcahaya.id`: 38 provinsi, 65 kab/kota pilot (Jawa Barat 27, Jawa Timur 38), 7 superadmin = **110 akun**; login tetap OTP (tanpa Google OAuth/password).
- Daftar dipetakan ke kode Kemendagri → `db/seed/data/workspace-accounts.csv` → seed `users`. 449 kab/kota lain menyusul dengan pola sama. Detail: `docs/akun-workspace.md`.

---

## 9. Alur Kerja Utama (User Journey)

### 9.1 Kontributor Lapangan
```
[Login OTP email] → [Tambah Lokasi Baru] → [Isi form + pin peta + foto R2]
→ [Submit: status PENDING] → [Notifikasi ke Admin Kab/Kota]
→ [Admin verifikasi: VERIFIED / REJECTED / NEEDS_REVISION]
→ [Kontributor dapat notifikasi] → [Jika VERIFIED: tampil di peta]
```

### 9.2 Admin Provinsi (Monitoring)
```
[Login] → [Dashboard Provinsi] → [Statistik total/pending/verified per kabupaten]
→ [Deep-dive kabupaten dengan data terendah] → [Undang kontributor baru]
→ [Export laporan provinsi] → [Konsultasi AI BI]
```

### 9.3 Admin Pusat — Field Dinamis & OKR
```
[Login superadmin] → [Pengaturan > Field Dinamis] → [Tambah field: label, tipe, wajib/opsional, opsi]
→ [Field langsung tampil di form semua segmen] → [Rekap SUM/GROUP BY per wilayah]
[OKR > Kelola] → [Buat periode Q1 2027 & tahunan 2027] → [Objective + Key Result + bobot, tautkan ke tahunan]
→ [Breakdown target kuartal] → [Aktifkan periode] → [Pantau Leaderboard provinsi & kab/kota]
```

### 9.4 Admin Wilayah/Kota — Isi Progress OKR
```
[Login admin_provinsi/admin_kabkota] → [OKR > Isi Progress] → [Lihat KR periode aktif untuk wilayahnya]
→ [Isi capaian + catatan/bukti] → [Status & progress terhitung] → [Leaderboard ter-update setelah refresh]
```

### 9.5 Super Admin (Seeding Awal)
```
[Migrasi schema: npm run db:migrate] → [Seed wilayah 38 provinsi: npm run db:seed]
→ [Proses OSM PBF → GeoJSON] → [Spatial join ke region_code]
→ [Bulk insert locations idempotent] → [Validasi distribusi per provinsi]
→ [Undang admin provinsi]
```

---

## 10. Strategi Performa Peta

- **Bounding box query server-side** (contoh di `docs/trd.md` §6): filter `lat BETWEEN south AND north`, `lng BETWEEN west AND east`, `type`, `status = 'verified'`, `LIMIT 5000`.
- **Marker clustering** di frontend (`leaflet.markercluster`, `chunkedLoading`, `maxClusterRadius: 60`).
- **Lazy load foto** hanya saat marker diklik; URL foto via R2 (presigned/CDN).
- Index pendukung: `idx_locations_lat_lng`, `idx_locations_type_status_geo`, partial index `idx_locations_verified`.

---

## 11. Notifikasi & Komunikasi

| Event | Notifikasi ke | Channel |
|-------|--------------|---------|
| Lokasi baru ditambah | Admin Kab/Kota wilayahnya | In-app + Email |
| Lokasi diverifikasi / ditolak / perlu revisi | Kontributor pengirim | In-app + Email (+ alasan) |
| Pengguna baru diundang | Pengguna baru | Email undangan |
| Kode OTP login | Pengguna | Email (Resend) |
| Data wilayah belum diupdate > 30 hari | Admin Provinsi | Email digest |

---

## 12. Keamanan

- **Autentikasi:** OTP email 6 digit (hash + TTL 10 menit + maks 5 percobaan) → sesi opaque 8 jam di database; cookie `HttpOnly; Secure; SameSite=Lax`.
- **Otorisasi:** cek role & cakupan wilayah di setiap route handler (dan di `proxy.ts` untuk proteksi halaman); write request wajib memvalidasi `region_code` berada dalam scope user.
- **Rate limiting:** 100 request/menit per user; 10 request/menit untuk AI BI; khusus OTP: kirim ulang minimal 60 detik, batas per IP & per email.
- **AI BI isolation:** role DB `ai_readonly` hanya `SELECT` pada tabel non-sensitif; SQL hasil AI divalidasi allowlist; statement timeout.
- **Upload foto:** hanya JPEG/PNG/WEBP, maks 5MB per foto, disimpan di Cloudflare R2 via presigned URL; validasi tipe berdasarkan magic bytes di server.
- **Sanitasi konten:** HTML dari TipTap disanitasi di server sebelum disimpan/ditampilkan.
- **SQL Injection:** seluruh query memakai parameterized query (`neon` tagged template / placeholder `$1`), tidak ada string interpolation nilai user.
- **Privasi mesin pencari:** `robots.txt` disallow semua, header `X-Robots-Tag: noindex, nofollow, noarchive`, dan `metadata.robots` noindex di root layout.
- **Header keamanan:** HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options`/`frame-ancestors`, CSP.
- **Secrets:** hanya di environment Vercel (Production/Preview terpisah); tidak pernah di-commit.

---

## 13. Skalabilitas

| Concern | Solusi |
|---------|--------|
| Jutaan baris lokasi | Index spasial `(lat, lng)` / composite `(type, status, lat, lng)`; partisi per provinsi bila > 5 juta baris |
| Koneksi serverless | Driver HTTP `@neondatabase/serverless` (tanpa pool persisten) |
| Foto ratusan GB | Cloudflare R2 (S3-compatible, egress gratis) |
| Dashboard & agregat | Materialized view `mv_stats_kecamatan` + cache `"use cache"` |
| Export besar | Streaming response (`ReadableStream`) |
| AI BI lambat | Cache hasil 5 menit + batas waktu eksekusi SQL |

---

## 14. Fase Pengembangan

- **Fase 0 — Fondasi Dokumen & Repo:** PRD/ERD/TRD di `docs/`, aturan proyek di `AGENTS.md`, script `typecheck`/`lint`.
- **Fase 1 — Fondasi Data & Auth:** migrasi schema via Drizzle Kit, seed master wilayah 38 provinsi (idempotent), OTP Resend + sesi + RBAC, noindex & security headers.
- **Fase 2 — Data Spasial:** ekstraksi OSM, spatial join, bulk insert lokasi (idempotent).
- **Fase 3 — Backend & API:** route handler per model (raw SQL), upload foto R2, notifikasi & log aktivitas.
- **Fase 4 — Frontend & Peta:** peta Leaflet + clustering, direktori, deep-dive, form kontribusi, antrian verifikasi.
- **Fase 5 — Analitik, Export & AI BI:** dashboard agregat, export CSV/XLSX/PDF/GeoJSON, AI BI.
- **Fase 6 — Peluncuran Bertahap:** onboard admin provinsi & kontributor pilot, ekspansi nasional. Sosialisasi mulai **5 Jan 2027** dalam paralel dengan pengembangan (akun Workspace sudah disiapkan untuk 38 provinsi + kab/kota Jawa Barat & Jawa Timur).
- **Fase 7 — Field Dinamis & OKR (1 Jan 2027):** field tambahan dari pusat tanpa migrasi; OKR kuartalan/tahunan wilayah & kota + leaderboard; bahan brief pimpinan (12 kelompok data, IPMI) diserap sebagai pustaka field dinamis (`docs/dynamic-fields.md`, `docs/okr.md`, `docs/brief-pimpinan.md`).

---

## 15. Persyaratan Non-Fungsional Produksi

- **SSR, bukan SPA:** halaman dirender di server (Server Components); tidak ada hash routing.
- **Internal-only:** tidak diindeks mesin pencari (robots + header + meta); tidak ada sitemap publik; preview deployment diproteksi.
- **Reuse components:** komponen UI generik di `components/ui`, komponen domain di `components/features`; tidak menduplikasi logika antar 6 halaman tipe entitas.
- **High traffic:** SSR streaming dengan Suspense, cache data master, query ter-index, tanpa N+1.
- **Aksesibilitas & responsif:** mobile-first (kontributor lapangan memakai ponsel).
