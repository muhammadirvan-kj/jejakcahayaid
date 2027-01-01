# Jejak Cahaya — Sistem Pemetaan Spasial Nasional (SPSN)

Platform internal pemetaan aset kultural umat di Indonesia (masjid, sekolah, pesantren, kampus, lembaga bisnis & UMK, NGO/LAZ) hingga tingkat desa/kelurahan.

- **Live:** https://jejakcahaya.id (internal, `noindex`)
- **Stack:** Next.js 16 (App Router, SSR) · React 19 · Tailwind CSS v4 · Neon Postgres serverless (raw SQL) · Vercel · Cloudflare R2 · Resend (OTP)

## Dokumen

### Produk & Data
| Dokumen | Isi |
|---------|-----|
| [`docs/prd.md`](docs/prd.md) | Product Requirements (6 tipe entitas, RBAC, fitur, noindex) |
| [`docs/erd.md`](docs/erd.md) | Skema database, index, materialized view, staging `simas_masjid` |
| [`docs/data-dictionary.md`](docs/data-dictionary.md) | Enum, key EAV per tipe, pemetaan sumber data, aturan dedup |
| [`docs/masjid-simas.md`](docs/masjid-simas.md) | Analisis dataset awal masjid SIMAS (320.293) + pemetaan wilayah 100% kecamatan + strategi pengisian koordinat |
| [`docs/dynamic-fields.md`](docs/dynamic-fields.md) | Field dinamis per segmen: definisi field oleh admin, EAV bertipe, tanpa ALTER TABLE, rekap SUM/GROUP BY |
| [`docs/okr.md`](docs/okr.md) | OKR kuartalan/tahunan wilayah & kota, breakdown dinamis, progress, leaderboard MV |
| [`docs/akun-workspace.md`](docs/akun-workspace.md) | 110 akun Google Workspace → seed `users` (38 provinsi, 65 kab/kota Jabar+Jatim, 7 superadmin) |
| [`docs/brief-pimpinan.md`](docs/brief-pimpinan.md) | Sinkronisasi brief pimpinan (12 kelompok data, levelisasi/IPMI) ke struktur data |

### Teknis & Kontrak
| Dokumen | Isi |
|---------|-----|
| [`docs/trd.md`](docs/trd.md) | Aturan teknis: arsitektur, raw SQL, migrasi/seed, auth OTP, performa |
| [`docs/api-contract.md`](docs/api-contract.md) | Kontrak endpoint: request/response, error, auth |
| [`docs/rbac-matrix.md`](docs/rbac-matrix.md) | Matriks akses per peran untuk halaman & endpoint |
| [`docs/design-system.md`](docs/design-system.md) | Token desain, komponen, pola halaman |
| [`docs/implementation-plan.md`](docs/implementation-plan.md) | Checklist PR-1…PR-12 + acceptance criteria |
| [`docs/testing-qa.md`](docs/testing-qa.md) | Strategi test, flow kritis, matriks RBAC, checklist UAT |
| [`docs/operations-runbook.md`](docs/operations-runbook.md) | Setup env, Neon/Resend/R2, migrasi & seed, tanpa cron wajib, insiden |
| [`docs/decisions/`](docs/decisions/README.md) | ADR-0001…0013 (keputusan arsitektur) |
| [`docs/user-guide.md`](docs/user-guide.md) | Panduan pemakaian per peran untuk pelatihan pilot |

### Data Seed
| Path | Isi |
|------|-----|
| [`db/seed/data/regions.csv.gz`](db/seed/data/README.md) | 91.599 wilayah Kemendagri 2025 (38 provinsi, 514 kab/kota, 7.285 kecamatan, 83.762 desa/kelurahan) |
| `db/seed/data/simas-region-aliases.csv` | Alias ejaan wilayah SIMAS → kode Kemendagri |
| [`db/seed/data/workspace-accounts.csv`](db/seed/data/README.md) | 110 akun Google Workspace (38 provinsi, 65 kab/kota Jabar+Jatim, 7 superadmin) → seed `users` |
| `scripts/regions/build-dataset.mjs` | Generator deterministik dataset wilayah |
| [`db/schema.sql`](db/schema.sql) | DDL PostgreSQL lengkap (semua tabel, enum, index, trigger, MV) sebagai referensi skema |

Aturan kontribusi kode ada di [`AGENTS.md`](AGENTS.md).

## Menjalankan Lokal

```bash
npm install
cp .env.example .env.local   # isi nilai dari Vercel/Neon/Resend/R2
npm run dev
```

## Script

| Script | Fungsi |
|--------|--------|
| `npm run dev` | Development server |
| `npm run build` / `npm run start` | Build & jalankan production |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit test (Vitest) |
| `npm run db:generate` | Generate SQL migrasi dari `db/schema.ts` (Drizzle Kit) |
| `npm run db:migrate` | Terapkan migrasi ke Neon (pakai `DATABASE_URL_UNPOOLED`) |
| `npm run db:seed` | Seed idempotent: 91.599 wilayah (dari `db/seed/data/regions.csv.gz`) + superadmin awal |

> Drizzle **hanya** untuk migrasi & seed. Semua query runtime ditulis raw di `db/queries/*.ts` dan dipanggil dari route handler/service.

## Aturan Singkat

- SSR (Server Components), bukan SPA.
- Semua respons `noindex` (robots + header + metadata).
- SQL hanya di `db/queries`; route handler tipis di `app/api/{model}/route.ts`.
- Login OTP 6 digit via Resend (invite-only), sesi opaque 8 jam.
- Foto di Cloudflare R2.

## Deploy

Production otomatis dari branch `main` via Vercel. Jalankan `npm run db:migrate` ke Neon sebelum merge PR yang mengubah skema.
