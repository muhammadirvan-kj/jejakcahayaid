# Testing & QA Plan — Jejak Cahaya (SPSN)

Strategi pengujian, daftar flow kritis, matriks uji RBAC, dan checklist UAT sebelum pilot. Tools: **Vitest** (unit/integration), **Playwright** (e2e), CI GitHub Actions.

---

## 1. Piramida Pengujian

| Level | Tools | Cakupan | Kapan |
|-------|-------|---------|-------|
| Unit | Vitest | `lib/permissions`, `lib/validation/*` (zod), `lib/sanitize`, `lib/format`, `lib/auth/otp` (hash/verify/expiry), validator SQL AI BI, helper `db/queries` murni | Setiap PR |
| Integration DB | Vitest + Neon branch test | `db/queries/*` & `db/services/*` terhadap skema nyata (migrasi dijalankan di branch test): CRUD lokasi, verifikasi transaksi, scope wilayah, rate limit OTP, MV refresh | Setiap PR yang menyentuh DB |
| E2E | Playwright | Flow kritis lintas role (§3), dijalankan terhadap preview deployment atau lokal dengan Neon branch + email mock | PR besar / pre-merge |
| Manual / UAT | Checklist §7 | Eksploratif, aksesibilitas, responsif, UAT pilot | Pre-rilis |

### 1.1 Lingkungan Test
- **DB:** Neon branch `test` (dibuat dari `main`), migrasi + seed wilayah subset dijalankan sebelum test. Jangan pernah test ke `main`.
- **OTP email:** di test, modul `lib/resend.ts` di-mock (inject `__mock_sent` / resend test mode) — kode OTP tidak boleh dikirim ke alamat nyata.
- **R2:** bucket test terpisah atau mock presign; e2e upload memakai bucket `jejakcahaya-media-test`.
- **AI BI:** mock Anthropic client (respons SQL & narasi deterministik).

### 1.2 Perintah
```bash
npm run typecheck && npm run lint && npm test        # CI wajib
npx playwright test                                   # e2e (butuh env test)
```

---

## 2. Daftar Unit Test Wajib

### 2.1 `lib/permissions.ts`
- `can(role, action)` untuk seluruh pasangan role × aksi di `docs/rbac-matrix.md` §2.
- `menuForRole(role)`: viewer hanya Peta + Direktori + Profil; kontributor tanpa Deep-Dive/AI/Verifikasi/Pengguna; admin_kabkota tanpa deep_nasional/deep_provinsi/pengaturan_sistem; admin_provinsi tanpa deep_nasional/pengaturan_sistem; superadmin semua.
- `isWithinScope(user, code)`: nasional (`region_code=null`) selalu true; `34` mencakup `34`, `34.04`, `34.04.15`, `34.04.15.2001`; `34.04` tidak mencakup `34.05`; kode mirip prefix (`34.0` vs `34.04`) tidak salah cocok (pastikan batas `.`).
- `canAssignRole`: admin_provinsi tidak boleh membuat admin_provinsi/admin_nasional/superadmin; admin_kabkota hanya kontributor/viewer; admin_nasional tidak boleh membuat superadmin.
- `canManageUser`: tidak boleh mengubah akun level ≥ level sendiri (kecuali superadmin).

### 2.2 Validasi & data
- `createLocationSchema`: wajib field per tipe (sekolah: `jenjang`,`sektor`; bisnis: `skala_usaha`,`sektor_usaha`; ngo: `kategori`; kampus: `jenjang=kampus`,`sektor`); tolak key EAV asing; tolak enum di luar daftar; koordinat di luar Indonesia ditolak; `regionCode` format desa.
- `verifySchema`: `rejected`/`needs_revision` tanpa `note` → error; `approved` boleh tanpa catatan.
- `sanitizeHtml`: script/onerror/javascript: dihapus; tag TipTap standar dipertahankan.
- `formatWilayah` / tanggal WIB.
- `lib/auth/otp`: generate 6 digit (leading zero terjaga), hash HMAC konsisten, verifikasi kode salah, kedaluwarsa > 10 menit, attempts ≥ 5 terkunci, kode lama tidak valid setelah kode baru.

### 2.3 AI BI (fase 8)
- Validator menerima `SELECT ... FROM locations WHERE ...`; menolak: `SELECT * FROM users`, `sessions`, `otp_codes`, `activity_logs`, `ai_bi_sessions`, `notifications`, `login_rate_limits`; menolak `;` ganda, `INSERT/UPDATE/DELETE/DROP/ALTER/TRUNCATE/COPY`, `pg_sleep`, `dblink`, `information_schema`/`pg_catalog`.

---

## 3. Flow E2E Kritis (Playwright)

| # | Skenario | Langkah inti | Hasil diharapkan |
|---|----------|--------------|------------------|
| E1 | Login OTP sukses | `/login` → email terdaftar → ambil OTP dari mock → verifikasi | Redirect ke `/peta/masjid`; cookie sesi HttpOnly |
| E2 | Login OTP gagal | Kode salah 1× lalu benar; 6× salah | Gagal pertama menampilkan pesan generik; setelah 5 percobaan terkunci (429) |
| E3 | Email tidak terdaftar | Kirim OTP ke email asing | Respons & UI sama ("Jika email terdaftar..."), tidak ada email terkirim (mock) |
| E4 | Logout & sesi dicabut | Logout → buka `/peta/masjid`; atau `sessions.revoked_at` diisi | Redirect `/login` |
| E5 | Kontributor tambah lokasi | Login kontributor → `/kontribusi/tambah` → isi semua field + pin peta + upload 1 foto → submit | Sukses; status `pending`; notifikasi ke admin wilayah; lokasi muncul di antrian admin |
| E6 | Verifikasi | Login admin kab/kota → `/kontribusi/antrian` → pilih item → Setujui | Item hilang dari antrian; status `verified`; muncul di peta/direktori; log verifikasi tercatat |
| E7 | Reject tanpa catatan | Admin → Tolak dengan catatan kosong | Tombol/validasi menolak; API 400 |
| E8 | Needs revision → revisi | Admin minta revisi (+catatan) → kontributor edit → submit ulang | Status kembali `pending`; admin melihat item di antrian; log `needs_revision` lalu `revised` |
| E9 | Peta & filter | `/peta/masjid` → filter status/ormas/wilayah | Marker & panel detail sesuai filter; bbox request ≤ 5000 |
| E10 | Direktori & pencarian | `/direktori/sekolah` → cari nama → filter jenjang | Hasil sesuai; pagination keyset jalan |
| E11 | Export | Admin → `/analitik/export` → unduh CSV & GeoJSON | File terunduh; baris sesuai scope; GeoJSON valid |
| E12 | Undang pengguna | Admin provinsi → `/pengguna/undang` → role kontributor di wilayahnya | User dibuat; email undangan (mock); user bisa login OTP |
| E13 | Deep-dive | Admin nasional → `/deep-dive/provinsi` → pilih Jabar | KPI & daftar kab/kota tampil; angka konsisten dengan data |
| E14 | AI BI | `/ai-bi/tanya` → pertanyaan contoh | Jawaban + tabel/chart tampil; riwayat tersimpan |

---

## 4. Matriks Uji RBAC

Untuk setiap role, uji **halaman** (UI + akses URL langsung) dan **endpoint** (via API, bukan hanya UI).

### 4.1 Halaman (harapan: ✅ tampil / ↪ redirect / ❌ 403)
Gunakan `docs/rbac-matrix.md` §3 sebagai oracle. Minimal uji kasus pembeda:
| Role | `/deep-dive/nasional` | `/deep-dive/provinsi` | `/deep-dive/kabkota` | `/kontribusi/antrian` | `/ai-bi/tanya` | `/pengguna/daftar` | `/pengaturan/sistem` |
|------|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| superadmin | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| admin_nasional | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ↪ |
| admin_provinsi | ↪ | ✅ | ✅ | ✅ | ✅ | ✅ | ↪ |
| admin_kabkota | ↪ | ↪ | ✅ | ✅ | ✅ | ✅ | ↪ |
| kontributor | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| viewer | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ | ↪ |
| tanpa sesi | → `/login` untuk semua halaman `(app)` | | | | | | |

### 4.2 Endpoint — kasus otorisasi wajib
| Kasus | Harapan |
|-------|---------|
| Tanpa cookie memanggil `GET /api/locations` | 401 `UNAUTHENTICATED` |
| `viewer` memanggil `POST /api/locations`, `PATCH`, `POST .../verify`, `/api/users/invite`, `/api/exports`, `/api/ai-bi` | 403 `FORBIDDEN` |
| `kontributor` memanggil `POST /api/locations/{id}/verify` | 403 |
| `kontributor` PATCH lokasi milik orang lain | 403/404 |
| `admin_kabkota` (Sleman) GET detail / PATCH lokasi di Bantul | 404 `NOT_FOUND` (di luar scope, tidak bocor) |
| `admin_kabkota` POST lokasi dengan `regionCode` di luar Sleman | 403 `OUT_OF_SCOPE` |
| `admin_provinsi` melihat daftar user & lokasi hanya di provinsinya | data terfilter |
| `admin_provinsi` POST invite role `admin_provinsi`/`admin_nasional` | 403 `FORBIDDEN` |
| `admin_kabkota` POST invite role `admin_provinsi` | 403 |
| `admin_nasional` DELETE lokasi | 403; `superadmin` → 200 |
| `viewer` GET `/api/locations?status=pending` | hanya hasil `verified` (atau 403) |
| `admin_kabkota` export dengan `region` di luar scope | data hanya scope-nya / 403 |

### 4.3 Matriks Uji Transisi Status
| Dari | Aksi | Ke | Catatan |
|------|------|----|---------|
| pending | approved | verified | `verified_by`/`verified_at` terisi |
| pending | rejected (note) | rejected | notifikasi ke kontributor |
| pending | needs_revision (note) | needs_revision | |
| needs_revision | edit oleh kontributor | pending | log `revised` |
| needs_revision | approved | verified | |
| verified | rejected (note) | rejected | koreksi admin |
| rejected | approved langsung | – | 409 `INVALID_TRANSITION` |
| pending | approved tanpa sesi admin | – | 401/403 |

---

## 5. Uji Keamanan & Privasi

| Area | Uji |
|------|-----|
| Noindex | `GET /robots.txt` → `Disallow: /`; header `X-Robots-Tag: noindex, nofollow, noarchive` di halaman & API; `<meta name="robots" content="noindex, nofollow...">` |
| Header | HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options`/CSP `frame-ancestors 'none'`, tanpa `X-Powered-By` |
| Cookie sesi | `__Host-jc_session`, HttpOnly, Secure, SameSite=Lax, Path=/; tidak terbaca `document.cookie` |
| OTP | Tidak ada OTP di log/respons; kode kedaluwarsa 10 mnt; sekali pakai; kode lama invalid; rate limit per email & IP; pesan generik |
| SQL injection | Kirim payload `' OR 1=1--`, `; DROP TABLE` di `q`, `region`, `attr`, `sort` → parameterized, tidak error 500, tidak mengubah data |
| XSS | Simpan `description` berisi `<script>`/`<img onerror>` → tersanitasi saat ditampilkan |
| Upload | File >5MB → 413; `.exe`/`.svg`/`.html` → 415; konten bukan gambar dengan MIME gambar → ditolak saat verifikasi; maks 5 foto/lokasi |
| Akses objek | Presigned URL kedaluwarsa; user tanpa sesi tidak bisa `POST /api/locations/{id}/photos` |
| Rate limit | OTP: kirim ulang < 60 dtk → 429; AI BI 11×/menit → 429 |
| Secrets | `grep -r "SECRET\|API_KEY\|PASSWORD"` di repo → hanya nama variabel di `.env.example`/docs |
| Cron (opsional) | Bila endpoint `/api/cron/*` diaktifkan: tanpa Bearer benar → 401/403; tanpa cron, refresh MV pasca-mutasi/tombol admin tetap meng-update angka |
| Error | 500 tidak membocorkan stack/SQL ke klien |

---

## 6. Uji Performa & Beban Ringan

- `EXPLAIN` untuk query bbox, direktori, scope wilayah: harus memakai index (`idx_locations_type_status_geo`, `idx_locations_verified`, `idx_locations_region_code`, `idx_regions_parent_code`).
- Dashboard/agregat < 3 detik (target PRD) dengan MV.
- bbox 5000 titik: respons API < 1 dtk (p95), UI tetap responsif (cluster).
- Export 10.000 baris: streaming, memori stabil, tidak timeout.
- Seed wilayah penuh: selesai dalam batas wajar & idempotent.
- Uji 100 request berurutan ke `/api/locations` ringan: tidak ada 5xx.

---

## 7. Checklist UAT Sebelum Pilot

**Persiapan**
- [ ] Domain `jejakcahaya.id` production sehat; preview dilindungi Deployment Protection.
- [ ] Migrasi & seed production selesai; superadmin awal bisa login.
- [ ] Resend domain verified; email OTP masuk inbox (bukan spam) untuk Gmail & email domain.
- [ ] R2 bucket, CORS, public URL berfungsi.
- [ ] Refresh MV berjalan (pasca-mutasi / tombol admin; cron bila diaktifkan); angka dashboard ter-update.
- [ ] Seed wilayah: `regions` = 91.599 baris; pemetaan SIMAS: 320.293 baris di `simas_masjid`, 100% `kec_code` valid, 162.166 `desa_code`; `simas_masjid` tidak masuk antrian verifikasi default.

**Fungsional per role**
- [ ] Superadmin: semua menu; kelola pengguna; konfigurasi sistem; hapus lokasi (uji di data dummy).
- [ ] Admin nasional: semua kecuali hapus permanen & konfigurasi sistem.
- [ ] Admin provinsi (DIY): hanya data DIY; bisa verifikasi, undang kontributor DIY, export DIY; tidak bisa akses nasional.
- [ ] Admin kabkota (Sleman): hanya data Sleman; tidak melihat Bedah Provinsi/Ringkasan Nasional.
- [ ] Kontributor: tambah lokasi + foto, edit miliknya saat needs_revision; tidak bisa verifikasi/AI/export/pengguna.
- [ ] Viewer: peta & direktori read-only; tidak ada tombol tambah.

**Konten & UX**
- [ ] Label Bahasa Indonesia konsisten; tidak ada teks "mock"/"simulasi"/placeholder.
- [ ] Empty state, loading, error tampil wajar.
- [ ] Responsif di 375px (peta, form, tabel), 768px, 1440px.
- [ ] Navigasi keyboard & fokus terlihat di form login, form kontribusi, dialog verifikasi.
- [ ] Notifikasi in-app & email sampai untuk submit/verifikasi/undangan.

**Keamanan**
- [ ] Checklist §5 lulus untuk production.

---

## 8. Pelaporan Bug

Format issue: judul singkat, role & URL, langkah reproduksi, hasil diharapkan vs aktual, screenshot/log, lingkungan (production/preview/local). Bug keamanan (bypass auth/RBAC, XSS, kebocoran data) diperlakukan prioritas tertinggi — jangan tulis detail eksploit di issue publik; sampaikan langsung ke Pak Irvan.
