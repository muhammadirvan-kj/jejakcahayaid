# Operations Runbook — Jejak Cahaya (SPSN)

Panduan operasional: environment, setup layanan (Neon, Resend, Cloudflare R2, Vercel), migrasi & seed, maintenance (tanpa cron wajib), deploy/rollback, monitoring, dan penanganan insiden.

## 1. Topologi

| Komponen | Layanan | ID / Catatan |
|----------|---------|--------------|
| Repo | GitHub `muhammadirvan-kj/jejakcahayaid` | push via SSH sebagai `irvandrian2025`; branch `main` = production |
| Hosting | Vercel project `jejakcahayaid` | domain `jejakcahaya.id`, `www.jejakcahaya.id`, `jejakcahayaid.vercel.app` |
| Database | Neon project `neon-jejakcahayaid` (`muddy-mouse-29580118`) | PG 18, `aws-ap-southeast-1`, branch `main`; skema `neon_auth` (tidak dipakai app) |
| Email | Resend | domain `jejakcahaya.id` (perlu verifikasi DNS) |
| Storage foto | Cloudflare R2 (baru) | bucket privat/publik + presigned URL |
| AI BI | Anthropic API (fase 9) | opsional |

> Server MCP `Vercel_2` dan `Neon_2` terhubung ke project ini. Server `vercel`/`neon` lama mengarah ke tim lain — **jangan dipakai** untuk project ini.

## 2. Environment Variables

| Variabel | Wajib | Contoh / Sumber | Catatan |
|----------|:-----:|-----------------|---------|
| `DATABASE_URL` | ✅ | otomatis dari Neon | runtime pooled |
| `DATABASE_URL_UNPOOLED` | ✅ | otomatis dari Neon | migrasi/seed |
| `RESEND_API_KEY` | ✅ | Resend → API Keys (Sending access) | sudah ada di Vercel |
| `RESEND_EMAIL_DOMAIN` | ✅ | `jejakcahaya.id` | sudah ada |
| `RESEND_FROM` | ✅ | `Jejak Cahaya <no-reply@jejakcahaya.id>` | **belum ada — tambahkan** |
| `OTP_SECRET` | ✅ | `openssl rand -base64 48` | **baru**; HMAC hash OTP |
| `SEED_SUPERADMIN_EMAIL` | ✅ | email Pak Irvan | **baru**; dipakai `db:seed` |
| `R2_ACCOUNT_ID` | ✅ | Cloudflare dashboard → R2 → Account ID | **baru** |
| `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | ✅ | R2 API Token (Object Read & Write, scope bucket) | **baru** |
| `R2_BUCKET` | ✅ | `jejakcahaya-media` | **baru** |
| `R2_PUBLIC_BASE_URL` | ✅ | `https://media.jejakcahaya.id` atau `https://pub-xxxx.r2.dev` | **baru** |
| `CRON_SECRET` | opsional | `openssl rand -hex 32` | proteksi `/api/cron/*`; **hanya perlu bila memakai cron** (tidak wajib — lihat §5) |
| `ANTHROPIC_API_KEY` | opsional | Anthropic Console | fase AI BI |
| `AI_MODEL` | opsional | mis. model Claude yang tersedia | jangan hardcode di kode |
| `AI_DATABASE_URL` | opsional | connection string role `ai_readonly` | fase AI BI |

Terapkan ke **Production** dan **Preview** (nilai beda bila perlu, mis. email superadmin). `NEON_AUTH_*`, `VITE_NEON_AUTH_URL`, `AWS_*`, `NEON_AI_GATEWAY_*` dari marketplace tidak dipakai aplikasi — biarkan sampai dipastikan tidak dipakai integrasi lain.

Menambah env via Vercel Dashboard → Project → Settings → Environment Variables (atau `vercel env add <KEY>`), lalu **redeploy deployment terbaru** agar env baru terbaca.

## 3. Setup Layanan (Sekali)

### 3.1 Resend (OTP & email)
1. Resend Dashboard → Domains → tambahkan `jejakcahaya.id` (bila belum).
2. Tambahkan record DNS (SPF `send`, DKIM) di Cloudflare DNS sesuai yang diberikan Resend; tunggu status **Verified**.
3. Buat API key (Sending access, domain `jejakcahaya.id`) → simpan sebagai `RESEND_API_KEY` di Vercel.
4. Set `RESEND_FROM="Jejak Cahaya <no-reply@jejakcahaya.id>"`.
5. Uji kirim (setelah endpoint OTP ada): `curl -X POST https://jejakcahaya.id/api/auth/otp -H 'content-type: application/json' -d '{"email":"<email terdaftar>"}'` lalu cek inbox & Resend Logs.

### 3.2 Cloudflare R2 (foto)
1. Cloudflare Dashboard → R2 → **Create bucket** `jejakcahaya-media` (location: Asia-Pacific / auto).
2. Aktifkan akses baca: R2 → bucket → Settings → Public access via **Custom Domain** `media.jejakcahaya.id` (disarankan, butuh DNS CNAME ke R2) atau `r2.dev` untuk awal. Catat URL sebagai `R2_PUBLIC_BASE_URL`.
3. Buat **R2 API Token**: Object Read & Write, dibatasi ke bucket `jejakcahaya-media` → catat Account ID, Access Key ID, Secret Access Key.
4. Atur **CORS policy** bucket (izinkan PUT langsung dari browser):
   ```json
   [
     {
       "AllowedOrigins": ["https://jejakcahaya.id", "https://www.jejakcahaya.id", "http://localhost:3000"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["content-type"],
       "ExposeHeaders": ["etag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
   Tambahkan origin preview Vercel (`https://*.vercel.app` sesuai deployment) bila upload diuji di preview.
5. Isi `R2_*` di Vercel → redeploy.
6. Verifikasi: upload foto di form kontribusi → objek muncul di bucket (key `locations/{id}/{uuid}.{ext}`) → URL publik dapat diakses.

### 3.3 Neon (database)
- Project sudah ter-provision via Vercel Marketplace. Koneksi runtime memakai `DATABASE_URL`; migrasi memakai `DATABASE_URL_UNPOOLED`.
- Untuk pengujian/percobaan migrasi: buat **branch** Neon dari `main` (copy-on-write) dan jalankan migrasi ke branch tersebut dulu.
- Riwayat/restore: Neon menyimpan history (project ini 6 jam); untuk perubahan berisiko, buat branch/snapshot sebelum `db:migrate` ke `main`.

## 4. Alur Migrasi & Seed

```bash
# 1) Ambil env (butuh Vercel CLI login) atau salin manual dari dashboard
vercel env pull .env.local

# 2) Ubah db/schema.ts (Drizzle) → generate SQL
npm run db:generate
#    review file di db/migrations/*.sql, commit

# 3) Terapkan ke Neon (DATABASE_URL_UNPOOLED dari .env.local / environment)
npm run db:migrate

# 4) Seed idempotent (91.599 wilayah dari db/seed/data/regions.csv.gz + superadmin awal)
npm run db:seed
```

- Dataset wilayah sudah ada di repo (`db/seed/data/regions.csv.gz`, sumber Kepmendagri 300.2.2-2430/2025 via `cahyadsn/wilayah` MIT) — tidak perlu unduh saat seed. Bangun ulang: `node scripts/regions/build-dataset.mjs` (lihat `db/seed/data/README.md`).
- Dataset awal masjid SIMAS (320.293 baris) dimuat terpisah ke tabel staging `simas_masjid` lewat `scripts/import/simas.ts` (PR-9) — bukan bagian `db:seed`. Ringkasan pemetaan & file hasil ada di `docs/masjid-simas.md`.

Aturan:
- **Jangan** `drizzle-kit push` ke `main`. **Jangan** migrasi otomatis saat build.
- Migrasi bersifat *forward-only*: kesalahan skema diperbaiki dengan migrasi baru.
- Sebelum merge PR yang mengubah skema: migrasi sudah diterapkan ke Neon `main`; pastikan kode lama masih kompatibel (tambah kolom nullable / dua tahap) agar deploy tidak rusak.
- Seed boleh dijalankan berulang (idempotent) tanpa efek samping.

## 5. Maintenance — Tanpa Cron Wajib

**Cron tidak diperlukan agar aplikasi berjalan.** Kedua kebutuhan yang dulu direncanakan untuk cron ditangani tanpa penjadwalan:

| Kebutuhan | Cara utama (tanpa cron) | Opsional bila nanti mau dijadwalkan |
|-----------|-------------------------|-------------------------------------|
| Refresh `mv_stats_kecamatan` | Dipicu setelah batch mutasi (verifikasi/edit/hapus lokasi — debounce ±15 menit) + tombol admin **"Segarkan Statistik"**; sebelum MV terisi, query fallback menghitung dari `locations` (di-cache). Manual: `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_stats_kecamatan;` via Neon SQL Editor. | `POST /api/cron/refresh-stats` (`Authorization: Bearer $CRON_SECRET`) dijadwalkan Vercel Cron `*/15 * * * *` atau `pg_cron` — pilih salah satu |
| Cleanup OTP/sesi/rate-limit kedaluwarsa | Lazy cleanup saat query auth (hapus baris OTP/sesi/rate-limit yang kedaluwarsa untuk email/IP terkait). | `GET /api/cron/cleanup` harian |

Bila kelak memakai Vercel Cron, tambahkan `vercel.json`:
```json
{
  "crons": [
    { "path": "/api/cron/refresh-stats", "schedule": "*/15 * * * *" },
    { "path": "/api/cron/cleanup", "schedule": "0 2 * * *" }
  ]
}
```
dan set env `CRON_SECRET`. Jangan mengaktifkan Vercel Cron dan `pg_cron` sekaligus.

## 6. Deploy & Rollback

**Alur normal:**
1. Kerja di branch fitur → PR ke `main` (CI: typecheck, lint, test, build).
2. Review & merge (hanya Pak Irvan / yang diberi izin).
3. Vercel otomatis build & deploy production dari `main`.
4. Verifikasi pasca-deploy (lihat checklist §8).

**Rollback aplikasi:** Vercel → Deployments → pilih deployment terakhir yang sehat → **Promote to Production** / Rollback. Karena migrasi forward-only, rollback kode harus kompatibel dengan skema terbaru; jika tidak, siapkan migrasi perbaikan.

**Rollback data:** restore dari Neon branch/snapshot / PITR sesuai jendela history; untuk kasus salah hapus terbatas, lakukan koreksi data via SQL yang direview.

## 7. Monitoring & Logs

- **Vercel → Logs / Runtime Errors:** cek error 5xx, timeouts (`maxDuration`), kegagalan Resend/R2.
- **Vercel → Deployment logs:** kegagalan build.
- **Neon → Monitoring:** query lambat, koneksi, CU usage; gunakan `EXPLAIN` untuk query baru.
- **Resend → Logs:** status pengiriman OTP/undangan (bounce/complaint).
- Log aplikasi tidak boleh memuat OTP, token sesi, `Authorization`, isi email sensitif.
- Sinyal penting: lonjakan 429 (serangan OTP), error 500, waktu respons API > 3 dtk, MV tidak ter-refresh.

## 8. Checklist Verifikasi Pasca-Deploy

```bash
curl -sI https://jejakcahaya.id/ | grep -i -E 'x-robots-tag|strict-transport|x-content-type|x-frame'
curl -s https://jejakcahaya.id/robots.txt
curl -s https://jejakcahaya.id/api/health
```
- [ ] `robots.txt` → `Disallow: /`
- [ ] Header `X-Robots-Tag: noindex, nofollow, noarchive` ada di semua respons
- [ ] Meta robots noindex di HTML root
- [ ] `/` tanpa sesi → redirect `/login`
- [ ] Request OTP ke email terdaftar → email masuk < 10 dtk; email tak terdaftar → respons sama, tanpa email
- [ ] Verifikasi OTP → cookie `__Host-jc_session` ter-set (HttpOnly, Secure), redirect sesuai role
- [ ] CRUD lokasi, verifikasi, upload foto R2, export berfungsi
- [ ] Menu sidebar sesuai role; akses URL terlarang di-redirect

## 9. Penanganan Insiden

| Gejala | Langkah awal |
|--------|--------------|
| Semua halaman 500 | Cek Vercel Runtime Logs; cek status Neon & env `DATABASE_URL`; rollback deployment terakhir bila terkait rilis |
| OTP tidak terkirim | Cek Resend Logs (bounce/domain verification), `RESEND_API_KEY`/`RESEND_FROM`, kuota; cek rate limit user |
| Login loop / sesi selalu invalid | Cek cookie `__Host-` (wajib HTTPS), clock server, tabel `sessions` (expired/revoked), `users.is_active` |
| Upload foto gagal | Cek CORS R2, presigned URL belum kedaluwarsa, ukuran ≤ 5MB, tipe MIME, kredensial R2 |
| Lonjakan 429 OTP | Wajar bila serangan; cek `login_rate_limits`, pertimbangkan blokir IP di Vercel Firewall |
| Data salah / terhapus | Hentikan penulisan terkait; restore via Neon branch/PITR atau koreksi SQL yang direview; audit `activity_logs` |
| Secret bocor (env/API key) | Rotasi di sumber (Resend/R2/Anthropic/OTP_SECRET/CRON_SECRET), update Vercel env, redeploy; revoke sesi semua user (`UPDATE sessions SET revoked_at = now() WHERE revoked_at IS NULL`) bila perlu |

## 10. Rotasi Secret & Akses

- `OTP_SECRET`: rotasi = OTP aktif yang belum diverifikasi jadi tidak valid (user minta kode baru). Aman dilakukan kapan pun sepi login.
- `CRON_SECRET`: update env + pemanggil cron (hanya jika cron diaktifkan).
- `RESEND_API_KEY`, `R2_SECRET_ACCESS_KEY`, `ANTHROPIC_API_KEY`: buat key baru → update env → redeploy → hapus key lama.
- Akses GitHub: push sebagai `irvandrian2025` (SSH). Jangan commit `.env*`; `.env.example` hanya nama variabel.
- Akses Vercel/Neon untuk agen: server MCP `Vercel_2` & `Neon_2`.
