# Jejak Cahaya — Sistem Pemetaan Spasial Nasional (SPSN)

Platform internal pemetaan aset kultural umat di Indonesia (masjid, sekolah, pesantren, kampus, lembaga bisnis & UMK, NGO/LAZ) hingga tingkat desa/kelurahan.

- **Live:** https://jejakcahaya.id (internal, `noindex`)
- **Stack:** Next.js 16 (App Router, SSR) · React 19 · Tailwind CSS v4 · Neon Postgres serverless (raw SQL) · Vercel · Cloudflare R2 · Resend (OTP)

## Dokumen

| Dokumen | Isi |
|---------|-----|
| [`docs/prd.md`](docs/prd.md) | Product Requirements (6 tipe entitas, RBAC, fitur, noindex) |
| [`docs/erd.md`](docs/erd.md) | Skema database & index |
| [`docs/trd.md`](docs/trd.md) | Aturan teknis: arsitektur, raw SQL, migrasi/seed, auth OTP, performa |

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
| `npm run db:seed` | Seed idempotent: wilayah 38 provinsi + superadmin awal |

> Drizzle **hanya** untuk migrasi & seed. Semua query runtime ditulis raw di `db/queries/*.ts` dan dipanggil dari route handler/service.

## Aturan Singkat

- SSR (Server Components), bukan SPA.
- Semua respons `noindex` (robots + header + metadata).
- SQL hanya di `db/queries`; route handler tipis di `app/api/{model}/route.ts`.
- Login OTP 6 digit via Resend (invite-only), sesi opaque 8 jam.
- Foto di Cloudflare R2.

## Deploy

Production otomatis dari branch `main` via Vercel. Jalankan `npm run db:migrate` ke Neon sebelum merge PR yang mengubah skema.
