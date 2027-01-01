# Implementation Plan — Jejak Cahaya (SPSN Production)

Breakdown eksekusi bertahap. Setiap fase = satu PR (kecuali disebut lain), di-merge ke `main` hanya setelah Pak Irvan setuju. Roadmap ringkas ada di `docs/trd.md` §14; dokumen ini menambahkan checklist, acceptance criteria, dan definition of done per PR.

**Definition of Done (semua PR):**
- [ ] `npm run typecheck`, `npm run lint`, `npm run build` lulus (dan `npm test` bila ada test).
- [ ] Tidak ada SQL di luar `db/queries`; tidak ada import `drizzle-orm` di `app/`, `components/`, `lib/`.
- [ ] Otorisasi dicek di server untuk setiap route/halaman baru (`docs/rbac-matrix.md`).
- [ ] Tidak ada secret ter-commit; env baru tercatat di `.env.example` dan `docs/operations-runbook.md`.
- [ ] Perubahan skema disertai file migrasi di `db/migrations/` dan sudah diterapkan ke Neon sebelum merge.
- [ ] UI Bahasa Indonesia, responsif (≤900px & ≤640px), state loading/kosong/error ada.
- [ ] `noindex` tidak rusak (robots + header + metadata).

---

## PR-0 — Dokumentasi Baseline ✅ (branch `docs/production-baseline`)
- [x] `docs/prd.md`, `docs/erd.md`, `docs/trd.md`, `docs/data-dictionary.md`, `docs/api-contract.md`, `docs/rbac-matrix.md`, `docs/design-system.md`, `docs/operations-runbook.md`, `docs/implementation-plan.md`, `docs/testing-qa.md`, `docs/user-guide.md`, `docs/masjid-simas.md`, `docs/decisions/*`.
- [x] `AGENTS.md` aturan proyek, `README.md`, `.env.example`.
- [x] Dataset wilayah siap seed: `db/seed/data/regions.csv.gz` (91.599 baris, Kepmendagri 2025) + alias SIMAS + `scripts/regions/build-dataset.mjs`.
- [x] Analisis data awal masjid SIMAS + hasil pemetaan 320.293 baris ke kode wilayah (`docs/masjid-simas.md`).

---

## PR-1 — Fondasi Proyek & Database
**Tujuan:** repo siap dikembangkan; schema & seed masuk Neon.

- [ ] Tambah dependencies (runtime & dev) sesuai `docs/trd.md` §2; rapikan `package.json` scripts (`typecheck`, `test`, `db:generate`, `db:migrate`, `db:seed`).
- [ ] `lib/env.ts` — validasi env server (zod), gagal cepat bila env wajib kosong.
- [ ] `db/client.ts` — `neon(DATABASE_URL)` + `import "server-only"`.
- [ ] `db/schema.ts` — seluruh tabel & index di `docs/erd.md` (regions, users, otp_codes, sessions, login_rate_limits, locations, location_affiliations, location_photos, location_attributes, verification_logs, activity_logs, ai_bi_sessions, notifications) + CHECK constraint 6 tipe.
- [ ] `drizzle.config.ts`; `npm run db:generate` → review `db/migrations/0000_*.sql`.
- [ ] `db/migrations/` tambahan (SQL manual via drizzle `generate --custom` atau file SQL): role `ai_readonly`, materialized view `mv_stats_kecamatan` + unique index, trigger/`updated_at` bila dipilih.
- [ ] `db/seed/regions.ts` — baca **`db/seed/data/regions.csv.gz`** (sudah dibundel: 38 provinsi, 514 kab/kota, 7.285 kecamatan, 83.762 desa/kelurahan = 91.599 baris; Kepmendagri 300.2.2-2430/2025 via `cahyadsn/wilayah`, MIT), batch `UNNEST` 5.000 + `ON CONFLICT (code) DO UPDATE`; `db/seed/users.ts` — superadmin dari `SEED_SUPERADMIN_EMAIL`; `db/seed/index.ts`. Tabel `regions` PK = `code` (tanpa `id`). Ikut buat tabel staging `simas_masjid` di migrasi (kosong; diisi PR-9).
- [ ] ESLint rule `no-restricted-imports` untuk `drizzle-orm` di `app/`, `components/`, `lib/` (kecuali yang diizinkan) + script cek opsional.
- [ ] Jalankan `npm run db:migrate` dan `npm run db:seed` ke Neon (branch test dulu → `main`).
- [ ] `.env.example` & README diperbarui.

**Acceptance:** `regions` berisi **91.599 baris** (38 level 1, 514 level 2, 7.285 level 3, 83.762 level 4; 38 provinsi punya `lat/lng`); tidak ada `parent_code` yatim; `db:seed` dua kali berturut-turut tidak error/duplikat; `db/queries/regions.ts` contoh `listChildRegions` mengembalikan data (mis. anak `34.04` = 17 kecamatan); `simas_masjid` kosong siap dipakai; build lulus.

---

## PR-2 — Autentikasi OTP, Sesi & Keamanan Dasar
**Tujuan:** login OTP via Resend end-to-end + lapisan noindex/header.

- [ ] `lib/resend.ts` + template email OTP & undangan.
- [ ] `db/queries/auth.ts` (otp, sessions, rate limit) + `db/services/auth.ts` (kirim OTP, verifikasi, logout, lookup sesi).
- [ ] Route: `POST /api/auth/otp`, `POST /api/auth/otp/verify`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/health`.
- [ ] `lib/auth/session.ts`: `getSession()` (React `cache`), `requireUser`, `requireRole`, `assertRegionScope`.
- [ ] `lib/permissions.ts`: `ROLE_LEVEL`, `can`, `menuForRole`, `canAccessPath`, `canManageUser`, `canAssignRole`, `isWithinScope` + unit test.
- [ ] `proxy.ts` (Next 16): proteksi halaman `(app)` → redirect `/login`; `/login` → redirect `/` bila sudah login; endpoint `/api/auth/otp*` & `/api/health` publik; `/api/*` lain minimal butuh cookie.
- [ ] Halaman `/login` (desain `docs/design-system.md` §4.10) + `/` redirect ke `/peta/masjid`.
- [ ] `app/robots.ts`; header keamanan + `X-Robots-Tag` di `next.config.ts`; `metadata.robots` noindex di root layout; `poweredByHeader: false`.
- [ ] Rate limit OTP (tabel `login_rate_limits`) + cleanup helper.
- [ ] Tambah env `OTP_SECRET`, `RESEND_FROM` di Vercel; pembersihan OTP/sesi kedaluwarsa dilakukan **lazy** saat query auth (cron cleanup opsional, bukan syarat). `CRON_SECRET` hanya disiapkan bila nanti memakai cron.

**Acceptance:** login dengan email terdaftar mengirim OTP & berhasil membuat sesi; email tidak terdaftar mendapat respons 200 identik tanpa email; 6 percobaan salah → 429; akses `/peta/masjid` tanpa sesi → `/login`; `curl -I` menunjukkan `X-Robots-Tag`; `/robots.txt` `Disallow: /`.

---

## PR-3 — Shell Aplikasi & Navigasi
- [ ] `app/(app)/layout.tsx` dengan `AppSidebar` + `Topbar` + `AppProviders` (TanStack Query, Toaster, theme).
- [ ] Port token desain ke `app/globals.css` (`@theme` + variabel dark/light), font `Cabin` + `Albert Sans` via `next/font/google`.
- [ ] Sidebar responsif (collapse desktop, drawer mobile) dengan menu per role (`menuForRole`) & badge jumlah pending untuk verifikator (dari query count).
- [ ] Topbar: judul/subjudul per menu, theme toggle (persist), menu pengguna (nama, role, notifikasi, keluar).
- [ ] Guard halaman per role (server) + redirect default.
- [ ] Halaman placeholder untuk semua rute di `docs/rbac-matrix.md` §3 agar navigasi tidak 404.

**Acceptance:** setiap role hanya melihat menu yang diizinkan; akses URL terlarang di-redirect; tampilan gelap/terang konsisten; layout rapi di 375px, 768px, 1440px.

---

## PR-4 — Wilayah, Peta & Direktori
- [ ] `db/queries/regions.ts`, `db/queries/locations.ts` (bbox, list direktori, detail, filter atribut/ormas), `GET /api/regions`, `GET /api/locations`, `GET /api/locations/[id]`.
- [ ] `MapView` (Leaflet + markercluster, dynamic `ssr:false`), tile switcher, legenda status, marker warna per status, `MapPinPicker`.
- [ ] `RegionCascader` (4 level) dengan cache TanStack Query.
- [ ] `/peta/[type]` (6 tipe via `ENTITY_CONFIG`): filter (cari, status, ormas, atribut, wilayah), bbox loading saat `moveend` (debounce), panel detail.
- [ ] `/direktori/[type]`: tab Direktori (tabel server-driven, keyset pagination, filter), Afiliasi, Korelasi, Statistik; dialog detail.
- [ ] `loading.tsx` + skeleton.

**Acceptance:** peta menampilkan titik `verified` sesuai viewport (maks 5000) dan ter-cluster; filter mengubah hasil; direktori terpaginasi tanpa OFFSET besar; skor Lighthouse performa baik; query bbox memakai index (`EXPLAIN`).

---

## PR-5 — Kontribusi & Verifikasi
- [ ] `POST /api/locations`, `PATCH /api/locations/[id]`, `DELETE /api/locations/[id]`, `GET /api/locations/[id]/history`, `POST /api/locations/[id]/verify`.
- [ ] `db/services/locations.ts` & `db/services/verification.ts` (transaksi batch: update status + log + notifikasi + activity).
- [ ] Storage R2: `lib/r2.ts`, `POST /api/uploads/presign`, `POST/PATCH/DELETE /api/locations/[id]/photos[/photoId]`.
- [ ] `LocationForm` lengkap: `EntityTypePicker`, `RegionCascader`, pin peta, `DynamicAttributeFields` per tipe (zod), TipTap editor (sanitasi server), `PhotoUploader` (dnd-kit urutkan, maks 5, presigned R2), preview & submit → tampilan sukses.
- [ ] `/kontribusi/tambah` dan `/kontribusi/edit` (mode edit direktori, prefilled untuk kontributor pemilik/admin).
- [ ] `/kontribusi/antrian`: daftar pending + needs_revision dalam scope, panel review, `VerifyDialog` (catatan wajib untuk tolak/revisi), timeline riwayat.
- [ ] Notifikasi in-app + email (Resend) ke verifikator saat submit & ke kontributor saat hasil verifikasi; halaman `/pengaturan/notifikasi`/`NotificationBell` minimal daftar notifikasi.
- [ ] Env R2 di Vercel + konfigurasi bucket.

**Acceptance:** alur kontributor → pending → notifikasi admin → approve → muncul di peta sebagai verified; reject tanpa catatan ditolak validasi; upload foto langsung ke R2 dan tampil di detail; hapus foto menyinkronkan `has_photo`.

---

## PR-6 — Deep-Dive & Dashboard Agregat
- [ ] `GET /api/stats/summary`, `GET /api/stats/regions`, `GET /api/stats/coverage`; `db/queries/stats.ts` membaca `mv_stats_kecamatan` (fallback hitung langsung sebelum MV ter-refresh).
- [ ] Refresh MV **tanpa cron wajib**: panggil `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_stats_kecamatan` setelah mutasi verifikasi/edit (debounce ±15 menit) atau via tombol admin "Segarkan Statistik"; endpoint `POST /api/cron/refresh-stats` + `vercel.json` crons hanya opsional di kemudian hari.
- [ ] `/deep-dive/[level]` (nasional, provinsi, kabkota, kecamatan, desa) dengan `RegionList`, KPI kartu per tipe, bar chart perbandingan wilayah anak, breakdown ormas.
- [ ] `/analitik/agregat` (nasional: kartu total, distribusi 6 tipe, share ormas, tren pertumbuhan), `/analitik/wilayah`, `/analitik/trend`.
- [ ] Cache `"use cache"` + tag `stats`/`regions`; `revalidateTag` setelah verifikasi/edit lokasi.
- [ ] Kinerja: pastikan dashboard < 3 dtk (target PRD), gunakan MV.

**Acceptance:** angka dashboard konsisten dengan data lokasi (cek manual 1 wilayah); agregasi provinsi/kabupaten benar dari MV; lokasi ber-`region_code` level 3 (import SIMAS) tetap terhitung di kecamatan & agregat atasnya; admin wilayah hanya melihat scope-nya; refresh MV (pasca-mutasi/tombol admin) meng-update angka.

---

## PR-7 — Export, Pengguna & Audit
- [ ] `GET /api/exports` (`csv`, `xlsx` via exceljs, `geojson`, `pdf` via @react-pdf/renderer) streaming, scope role.
- [ ] Halaman `/analitik/export` + tombol unduh.
- [ ] `GET /api/users`, `POST /api/users/invite`, `PATCH /api/users/[id]`, `GET /api/activity-logs`; aturan hierarki role & scope (`canAssignRole`, `canManageUser`).
- [ ] Halaman `/pengguna/daftar` (filter role/status, aktif/nonaktif, edit), `/pengguna/undang` (form + email undangan Resend), `/pengguna/log` (audit + filter).
- [ ] `/pengaturan/profil`, `/pengaturan/notifikasi`, `/pengaturan/sistem` (info non-rahasia, khusus superadmin).
- [ ] Notifikasi in-app: `GET /api/notifications`, `PATCH /api/notifications/[id]`, `POST /api/notifications/read-all`, `NotificationBell`.

**Acceptance:** export sesuai scope & format valid (buka di Excel/QGIS/PDF viewer); undangan mengirim email & user bisa login OTP setelahnya; admin provinsi tidak bisa membuat admin_nasional; nonaktifkan user langsung memblokir sesi aktif.

---

## PR-8 — AI Business Intelligence
- [ ] `lib/ai-bi/` — context builder (metadata schema + ringkasan MV), prompt Claude, validator SQL allowlist, eksekutor via `AI_DATABASE_URL` (role `ai_readonly`) + statement timeout, formatter (tabel + chart config).
- [ ] `db/queries/ai-bi.ts` (simpan/riwayat `ai_bi_sessions`), `POST /api/ai-bi`, `GET /api/ai-bi/history`.
- [ ] Migrasi role `ai_readonly` + grant (`docs/erd.md` §13); set `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_DATABASE_URL` di Vercel.
- [ ] Halaman `/ai-bi/tanya` (chat, preset pertanyaan, chart/table), rate limit 10/menit/user, cache 5 menit.
- [ ] Test validator SQL: tolak `users`, `sessions`, `otp_codes`, `activity_logs`, multi-statement, DDL/DML.

**Acceptance:** 4 contoh pertanyaan PRD §8.5 terjawab dengan angka benar; pertanyaan ke tabel sensitif ditolak; 11 permintaan cepat → 429; riwayat tercatat.

---

## PR-9 — Pipeline Data OSM & SIMAS
- [ ] Script `scripts/osm/` (dokumentasi osmium: filter → export GeoJSON), `scripts/import/regions-match.ts` (spatial join @turf/boolean-point-in-polygon + fallback alamat), `scripts/import/bulk-locations.ts` (validasi, dedup `osm_id`, `UNNEST` 5000/transaksi, `source='osm_import'`, `status='pending'`).
- [ ] **SIMAS:** `scripts/import/simas.ts` — baca `masjids.csv` SIMAS (320.293 baris; sumber & analisis di `docs/masjid-simas.md`), normalisasi + alias (`db/seed/data/simas-region-aliases.csv`) → mapping 38 provinsi/503 kabkota/6.206 kecamatan → ekstrak desa dari alamat (162.166 baris) → `INSERT INTO simas_masjid ... ON CONFLICT (card) DO UPDATE`. File hasil mapped sudah tersedia di `Shared/Transfers/jejakcahaya-drive/mapped/simas_masjid_mapped.csv.gz`.
- [ ] `scripts/import/promote-simas.ts` — promosi per kecamatan/kabupaten ke `locations` (`type='mosque'`, `source='kemenag_import'`, `external_ref=card`, `region_code=COALESCE(desa_code,kec_code)`, `lat/lng=NULL`, `geo_precision='unknown'`, `status='pending'`, attributes `tipologi_simas` & `sumber_data='simas'`), dedup sebelum insert, update `simas_masjid.promotion_status/location_id`.
- [ ] Geocoding bertahap (OSM/Nominatim) + verifikasi massal per kecamatan oleh admin wilayah; antrian default mengecualikan `source='kemenag_import'`.
- [ ] Laporan hasil import (jumlah per provinsi, gagal join) — file log/CSV.
- [ ] Import bulk CSV/XLSX (superadmin/admin_nasional) via endpoint atau script (`POST /api/imports` opsional).
- [ ] Validasi distribusi per provinsi setelah import.

**Acceptance:** import subset DIY berhasil tanpa duplikat saat dijalankan dua kali; semua lokasi OSM punya `region_code` level 4; `simas_masjid` berisi 320.293 baris dengan 100% `kec_code` valid dan 162.166 `desa_code`; promosi 1 kecamatan tidak menduplikasi `external_ref`; lokasi tanpa koordinat tidak tampil di peta tetapi terhitung di statistik; laporan distribusi tersedia.

---

## PR-10 — Testing, Hardening & Rilis Pilot
- [ ] Unit test (Vitest): `lib/permissions`, validasi zod, sanitasi, format, `lib/auth/otp` (hash/verify), validator AI BI.
- [ ] Integration test query terhadap Neon branch test.
- [ ] E2E Playwright: login OTP (email di-mock), tambah lokasi, verifikasi, export; RBAC per role.
- [ ] Audit keamanan: header, rate limit, scope, sanitasi HTML, akses R2, secrets.
- [ ] `docs/user-guide.md` disesuaikan dengan UI final; pelatihan admin pilot.
- [ ] Aktifkan Vercel Deployment Protection untuk preview; siapkan runbook on-call.

**Acceptance:** seluruh test hijau di CI; checklist `docs/testing-qa.md` §7 lulus; pilot siap (admin provinsi DIY + beberapa kontributor).

---

## Ringkasan Urutan & Dependency

```
PR-0 (docs) ─► PR-1 (DB) ─► PR-2 (auth) ─► PR-3 (shell) ─► PR-4 (peta/direktori)
                                                   │
                                                   ├─► PR-5 (kontribusi/verifikasi/R2)
                                                   ├─► PR-6 (deep-dive/agregat)
                                                   ├─► PR-7 (export/pengguna)
                                                   └─► PR-8 (AI BI, butuh PR-6)
PR-4 + PR-5 ─► PR-9 (import OSM)
semua ─► PR-10 (hardening & pilot)
```
PR-6, PR-7, PR-8 dapat dikerjakan paralel setelah PR-4/PR-5 stabil; PR-9 setelah PR-4 & PR-5.
