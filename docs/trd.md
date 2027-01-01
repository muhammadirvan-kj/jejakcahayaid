# TRD — Jejak Cahaya (Sistem Pemetaan Spasial Nasional / SPSN)
Technical Requirements Document — Production
Versi 1.0 | Klasifikasi: Internal | Basis: Next.js 16 (App Router, SSR) + Neon Postgres + Vercel

> Dokumen ini adalah aturan teknis yang mengikat pengembangan. PRD: `docs/prd.md`. Skema data: `docs/erd.md`.
> **Catatan Next.js 16:** sebelum menulis kode, baca panduan relevan di `node_modules/next/dist/docs/` (lihat `AGENTS.md`). API, konvensi, dan struktur file bisa berbeda dari versi sebelumnya (mis. `proxy.ts` menggantikan `middleware.ts`, `cacheComponents`, `partialPrefetching`, `params`/`searchParams`/`cookies()` async).

---

## 1. Tujuan & Prinsip Arsitektur

1. **SSR, bukan SPA.** Halaman adalah Server Component; data diambil di server. Client Component hanya untuk interaktivitas (peta, chart, form, editor, drag-and-drop).
2. **Internal-only.** Semua respons tidak boleh terindeks mesin pencari (§11).
3. **Raw SQL terpusat.** Semua query SQL ditulis manual di `db/queries/*.ts`; tidak ada SQL di route handler, service, komponen, atau halaman.
4. **Drizzle hanya untuk migrasi & seed.** Tidak diimpor oleh kode runtime aplikasi.
5. **Route handler per model.** `app/api/{model}/route.ts` (+ `[id]/route.ts` untuk detail) untuk HTTP API; tipis: auth → validasi → service → response.
6. **Reuse components.** Satu set komponen generik (`components/ui`) dan komponen domain (`components/features`) dipakai oleh 6 tipe entitas — tidak ada duplikasi 6 halaman.
7. **Cepat & hemat.** Driver Neon HTTP, query satu round-trip, index tepat, cache data master, streaming untuk export/upload besar.
8. **Aman.** OTP + sesi opaque, RBAC dengan scope wilayah, validasi input di semua batas, rate limit, sanitasi HTML, secrets hanya di env.

---

## 2. Stack & Dependencies

| Kebutuhan | Paket | Catatan |
|-----------|-------|---------|
| Framework | `next@16.5.x`, `react@19.3.x`, `react-dom@19.3.x` | sudah ada di repo |
| Bahasa | `typescript@5` (strict), `@types/node`, `@types/react`, `@types/react-dom` | sudah ada |
| Styling | `tailwindcss@4`, `@tailwindcss/turbopack` | sudah ada |
| UI kit | `shadcn/ui` (Radix primitives), `lucide-react` | komponen di-copy ke `components/ui` |
| Validasi | `zod` | schema dipakai API + form (`zodResolver`) |
| Form | `react-hook-form`, `@hookform/resolvers` | |
| Data client | `@tanstack/react-query` | cache bbox, infinite list, mutasi |
| Tabel | `@tanstack/react-table` | sorting/pagination server-driven |
| Peta | `leaflet`, `@types/leaflet`, `leaflet.markercluster`, `@types/leaflet.markercluster` | client-only, dynamic import |
| Chart | `recharts` | client component |
| Rich text | `@tiptap/react`, `@tiptap/starter-kit` (+ ekstensi yang dipakai) | output disanitasi server |
| Drag & drop | `@dnd-kit/core`, `@dnd-kit/sortable` | urutan foto, prioritas |
| Database runtime | `@neondatabase/serverless` | `neon()` HTTP driver |
| Migrasi & seed | `drizzle-orm`, `drizzle-kit`, `tsx` (devDependencies) | hanya `db/` & `scripts/` |
| Auth/email | `resend` | kirim OTP & notifikasi email |
| PDF | `@react-pdf/renderer` | server-side, streaming |
| Excel | `exceljs` | server-side, streaming — **jangan** paket `xlsx` (versi npm lama, ada CVE) |
| Sanitasi HTML | `sanitize-html` (+ `@types/sanitize-html`) | server-side |
| AI BI | `@anthropic-ai/sdk` | `ANTHROPIC_API_KEY` belum di-set |
| Tanggal (opsional) | `date-fns` | format tanggal Indonesia |
| Test | `vitest`, `@playwright/test` | unit + e2e flow kritis |

**Scripts `package.json` yang disyaratkan:**
```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "db:generate": "drizzle-kit generate",
  "db:migrate": "drizzle-kit migrate",
  "db:seed": "tsx db/seed/index.ts"
}
```

---

## 3. Struktur Folder & Batas Modul

```
app/
  layout.tsx                    # root layout: metadata robots noindex, font, providers
  page.tsx                      # redirect ke /peta/masjid (atau /login jika belum sesi — lihat §5)
  (auth)/login/page.tsx         # halaman login OTP
  (app)/                        # route group halaman terautentikasi + layout sidebar/topbar
    peta/[type]/page.tsx        # 6 tipe: masjid|sekolah|universitas|pesantren|bisnis|ngo
    deep-dive/[level]/page.tsx
    direktori/[type]/page.tsx
    kontribusi/tambah/page.tsx
    kontribusi/antrian/page.tsx
    ai-bi/tanya/page.tsx
    analitik/[section]/page.tsx
    pengguna/[section]/page.tsx
    pengaturan/[section]/page.tsx
  api/
    auth/otp/route.ts           # POST kirim OTP
    auth/otp/verify/route.ts    # POST verifikasi OTP → buat sesi
    auth/logout/route.ts        # POST hapus sesi
    auth/me/route.ts            # GET profil sesi aktif
    locations/route.ts          # GET list/bbox, POST create
    locations/[id]/route.ts     # GET detail, PATCH edit, DELETE (superadmin)
    locations/[id]/verify/route.ts  # POST verifikasi (approved/rejected/needs_revision)
    locations/[id]/photos/route.ts  # GET list, POST daftarkan foto setelah upload R2
    uploads/presign/route.ts    # POST presigned PUT ke R2
    regions/route.ts            # GET dropdown wilayah bertingkat (parent=...)
    users/route.ts              # GET list, POST invite
    users/[id]/route.ts         # PATCH role/region/is_active
    notifications/route.ts      # GET list, PATCH mark read
    stats/route.ts              # GET agregat dashboard
    exports/route.ts            # GET export CSV/XLSX/GeoJSON/PDF (streaming)
    ai-bi/route.ts              # POST tanya AI BI
  robots.ts
  globals.css
components/
  ui/                           # primitif shadcn (button, input, dialog, table, ...)
  layout/                       # sidebar, topbar, providers
  features/
    map/                        # MapView (client), marker cluster, filter
    directory/                  # DirectoryTable, FilterWilayah, DetailPanel
    contribution/               # LocationForm, PhotoUploader, RegionCascader
    verification/               # VerificationQueue, VerifyDialog
    analytics/                  # StatCards, Charts
    ai-bi/                      # ChatPanel, AnswerChart
    editor/                     # RichTextEditor (TipTap)
lib/
  auth/                         # session.ts, otp.ts, passwordless helpers, require-user.ts
  permissions.ts                # matriks RBAC & scope wilayah
  validation/                   # zod schemas per model
  format.ts, constants.ts, utils.ts
  r2.ts                         # presign, delete object
  resend.ts                     # kirim email (OTP, notifikasi)
  sanitize.ts
  env.ts                        # validasi env (zod) — server-only
db/
  client.ts                     # neon() HTTP client (server-only)
  schema.ts                     # definisi tabel Drizzle (hanya untuk generate migrasi)
  queries/                      # RAW SQL per model — satu-satunya tempat SQL
    regions.ts
    locations.ts
    photos.ts
    users.ts
    auth.ts                     # otp_codes, sessions, rate limits
    verification.ts
    stats.ts
    notifications.ts
    activity.ts
    ai-bi.ts
  services/                     # orkestrasi >1 query / audit log / aturan bisnis
    locations.ts
    verification.ts
    users.ts
  migrations/                   # output drizzle-kit generate (SQL + meta)
  seed/
    index.ts, regions.ts, users.ts, data/
scripts/
  check-no-orm.mjs              # opsional: gagal jika drizzle-orm diimpor di app/components/lib
docs/
  prd.md, erd.md, trd.md
drizzle.config.ts
```

**Aturan impor (wajib):**
- `db/queries/*` → hanya boleh import `db/client`, tipe, dan util murni. **Tidak boleh** import Next (`next/*`, `next/headers`) atau React. Tambahkan `import "server-only"`.
- `db/services/*` → boleh import `db/queries/*`, `lib/*`; `server-only`.
- `app/api/**/route.ts` → boleh import `lib/auth`, `lib/validation`, `db/services`, `db/queries`; tidak boleh ada string SQL.
- `app/**/page.tsx` (RSC) → boleh memanggil `db/queries` / `db/services` langsung (server); tidak fetch ke `/api` sendiri.
- `components/**` → **tidak boleh** import `db/*`, `lib/auth`, atau berisi SQL. Data dikirim dari server sebagai props atau diambil via `/api/*` (client).
- `drizzle-orm`/`drizzle-kit` hanya di `db/schema.ts`, `db/migrations`, `db/seed/*`, `drizzle.config.ts`, `scripts/*`. Enforce via ESLint `no-restricted-imports` (pola `drizzle-orm` dengan pengecualian file tersebut) — atau `scripts/check-no-orm.mjs` di CI.

---

## 4. Layer Data: Neon + Raw SQL + Drizzle Migrasi/Seed

### 4.1 Koneksi

```ts
// db/client.ts
import "server-only";
import { neon } from "@neondatabase/serverless";

export const sql = neon(process.env.DATABASE_URL!);
```

- Gunakan `DATABASE_URL` (pooled) untuk runtime. `DATABASE_URL_UNPOOLED` hanya untuk migrasi/seed.
- Semua query wajib **parameterized** dengan tagged template `sql`:
  ```ts
  // db/queries/locations.ts
  import "server-only";
  import { sql } from "@/db/client";

  export async function listLocationsBbox(p: {
    north: number; south: number; east: number; west: number;
    type?: string; status?: string; limit?: number;
  }) {
    const limit = Math.min(p.limit ?? 5000, 5000);
    return sql`
      SELECT id, name, type, status, lat, lng, region_code, has_photo
      FROM locations
      WHERE lat BETWEEN ${p.south} AND ${p.north}
        AND lng BETWEEN ${p.west} AND ${p.east}
        ${p.type ? sql`AND type = ${p.type}` : sql``}
        ${p.status ? sql`AND status = ${p.status}` : sql``}
      ORDER BY id
      LIMIT ${limit}
    `;
  }
  ```
- **Jangan** menyisipkan nilai user lewat string interpolation biasa (`"..." + value`); hanya tagged template / placeholder `$1`.
- Untuk multi-statement atomik (mis. verifikasi lokasi + update status + log + notifikasi) gunakan `sql.transaction([...])` (batch) atau fungsi `db/queries` yang mengembalikan array query; hindari transaksi interaktif lama karena driver HTTP tidak mendukungnya.
- Tipe hasil query dideklarasikan eksplisit (`type LocationRow = {...}`) atau `neon<T>()`; jangan `any`.

### 4.2 Migrasi (Drizzle Kit)

- `db/schema.ts` = sumber kebenaran skema (Drizzle `pgTable`), mencerminkan `docs/erd.md`.
- Alur: ubah `db/schema.ts` → `npm run db:generate` → review SQL di `db/migrations/` → commit → `npm run db:migrate` (pakai `DATABASE_URL_UNPOOLED`) sebelum deploy/PR merge.
- `drizzle.config.ts`:
  ```ts
  import { defineConfig } from "drizzle-kit";
  export default defineConfig({
    schema: "./db/schema.ts",
    out: "./db/migrations",
    dialect: "postgresql",
    dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED! },
    verbose: true,
    strict: true,
  });
  ```
- Jangan gunakan `drizzle-kit push` untuk production. Jangan jalankan migrasi otomatis di `next build`.
- Perubahan skema selalu lewat migrasi baru (tidak mengedit migrasi yang sudah terlanjur diterapkan).

### 4.3 Seed Idempotent

- `db/seed/index.ts` menjalankan seed berurutan: `regions` → `users` (superadmin awal dari env `SEED_SUPERADMIN_EMAIL`) → opsional data contoh.
- Semua insert memakai `ON CONFLICT ... DO NOTHING` atau `DO UPDATE` sehingga aman dijalankan berulang:
  ```sql
  INSERT INTO regions (code, parent_code, name, level, type, lat, lng)
  SELECT * FROM UNNEST($1::text[], $2::text[], $3::text[], $4::smallint[], $5::text[], $6::numeric[], $7::numeric[])
  ON CONFLICT (code) DO UPDATE SET
    parent_code = EXCLUDED.parent_code, name = EXCLUDED.name,
    level = EXCLUDED.level, type = EXCLUDED.type,
    lat = EXCLUDED.lat, lng = EXCLUDED.lng, updated_at = NOW();
  ```
- Batch 5.000 baris per statement; dataset master wilayah **sudah dibundel** di `db/seed/data/regions.csv.gz` (91.599 baris: 38 provinsi, 514 kab/kota, 7.285 kecamatan, 83.762 desa/kelurahan; Kepmendagri 300.2.2-2430/2025 via `cahyadsn/wilayah` MIT). Generator: `scripts/regions/build-dataset.mjs`; seed membaca file ini (tidak mengunduh saat runtime).
- `db/seed/regions.ts` wajib streaming/membaca gzip agar tidak memuat 91 ribu baris sebagai objek besar sekaligus.
- Seed akun awal: superadmin dengan email dari env, `is_active = true`.
- Dataset awal masjid SIMAS (320.293 baris) **tidak** di-seed ke `locations`; dimuat ke tabel staging `simas_masjid` lewat script import (PR-9) — lihat `docs/masjid-simas.md`.

### 4.4 Index & Performa Query

- Ikuti index di `docs/erd.md` §4 & §15. Setiap query baru yang menyaring kolom non-index harus diuji `EXPLAIN`.
- Bounding box selalu `LIMIT` (maks 5000). Direktori memakai keyset pagination (`WHERE (name, id) > ($1, $2) ORDER BY name, id LIMIT $3`) bukan OFFSET besar.
- Scope wilayah: `region_code = $scope OR region_code LIKE $scope || '.%'`; untuk user nasional tanpa klausa.
- `mv_stats_kecamatan` **tidak wajib memakai cron**: refresh dipicu setelah batch mutasi lokasi (debounce ±15 menit) atau lewat aksi admin "Segarkan Statistik" / endpoint `POST /api/cron/refresh-stats` terproteksi `CRON_SECRET`. Penjadwalan otomatis (pg_cron/Vercel Cron) bersifat opsional dan bisa ditambahkan nanti tanpa mengubah kode pembaca. Sebelum MV terisi, query statistik fallback ke `locations` (di-cache).
- Cron lain (cleanup OTP/sesi) juga opsional: pembersihan bisa dilakukan lazy saat query auth (hapus baris kedaluwarsa untuk identifier terkait) atau manual.

---

## 5. Autentikasi OTP, Sesi, RBAC

### 5.1 Alur OTP (Resend)

1. `POST /api/auth/otp` `{ email }`
   - Normalisasi `email = email.trim().toLowerCase()`. Validasi zod.
   - Cek rate limit (`login_rate_limits`): jeda 60 detik per email, maks 5/jam per email, maks 20/jam per IP.
   - Cari user `WHERE lower(email) = $1 AND is_active = true`. Jika tidak ada → **tetap balas 200** `{ ok: true }` (generik, tanpa membocorkan keberadaan email) dan jangan kirim apa pun.
   - Buat kode 6 digit acak (`crypto.randomInt(0, 1_000_000)` → pad 6 digit), hash `HMAC-SHA256(OTP_SECRET, `${otpId}:${code}`)`, simpan di `otp_codes` (`expires_at = now() + interval '10 minutes'`), invalidasi kode aktif sebelumnya.
   - Kirim email via Resend (`from`: `RESEND_FROM`, mis. `Jejak Cahaya <no-reply@jejakcahaya.id>`), template sederhana berisi kode & masa berlaku. Jangan pernah log kode OTP.
2. `POST /api/auth/otp/verify` `{ email, code }`
   - Ambil kode aktif terbaru user (`consumed_at IS NULL AND invalidated_at IS NULL`), cek `expires_at > now()` dan `attempts < 5`; jika gagal increment `attempts`.
   - Bandingkan hash dengan `timingSafeEqual`. Jika cocok: set `consumed_at = now()`, buat token sesi acak 32 byte (`base64url`), simpan `SHA-256(token)` di `sessions` (`expires_at = now() + interval '8 hours'`, ip, user agent), update `users.last_login_at`, catat `activity_logs` (`user.login`).
   - Set cookie `__Host-jc_session=<token>; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800`.
   - Balas 200; jika salah balas 401 generik.
3. `POST /api/auth/logout` → set `sessions.revoked_at = now()`, hapus cookie.
4. **Sesi:** lookup per request `SELECT u.*, s.id AS session_id FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.is_active = true`. Update `last_seen_at` secara throttle (mis. hanya jika > 5 menit sejak terakhir) agar tidak jadi write setiap request.

**Helper `lib/auth/session.ts`:** `getSession()` (cache per request via React `cache()`), `requireUser()`, `requireRole([...])`, `assertRegionScope(user, regionCode)`. Semua route handler mutasi & halaman terautentikasi wajib memanggil ini, bukan hanya `proxy.ts`.

### 5.2 Proteksi Halaman (`proxy.ts`)

- Next.js 16 memakai `proxy.ts` di root (bukan `middleware.ts`): redirect ke `/login` bila cookie sesi tidak ada/tidak valid untuk path `(app)`; redirect ke `/` bila sudah login mengakses `/login`.
- `proxy.ts` hanya cek keberadaan/validitas ringan; otorisasi penuh (role, scope) tetap di server component/route handler.

### 5.3 RBAC & Scope

- Matriks akses: `docs/prd.md` §6.2, diimplementasikan di `lib/permissions.ts` (satu sumber, dipakai server & client untuk menyembunyikan menu).
- Scope wilayah: `superadmin`/`admin_nasional` → semua; lainnya → `region_code` user dan turunannya. `assertRegionScope` dipanggil untuk setiap create/update lokasi, verifikasi, dan daftar/export data.
- `kontributor` hanya boleh edit lokasi ciptaannya sendiri (atau dalam scope-nya sesuai kebijakan).
- Hapus permanen hanya `superadmin`.

---

## 6. Konvensi API

- Path: `app/api/{model}/route.ts` (koleksi) dan `app/api/{model}/[id]/route.ts` (item). Aksi khusus: `app/api/{model}/[id]/{action}/route.ts` (mis. `verify`).
- Handler tipis; contoh pola:
  ```ts
  // app/api/locations/route.ts
  import { NextRequest } from "next/server";
  import { requireUser } from "@/lib/auth/session";
  import { createLocationSchema } from "@/lib/validation/location";
  import { createLocation } from "@/db/services/locations";
  import { listLocationsBbox } from "@/db/queries/locations";

  export async function GET(req: NextRequest) {
    const user = await requireUser();               // lempar 401 bila tanpa sesi
    const sp = req.nextUrl.searchParams;
    const rows = await listLocationsBbox(parseBbox(sp));  // validasi + clamp
    return Response.json({ data: rows });
  }

  export async function POST(req: NextRequest) {
    const user = await requireUser();
    const input = createLocationSchema.parse(await req.json()); // 400 bila invalid
    const data = await createLocation(user, input);
    return Response.json({ data }, { status: 201 });
  }
  ```
- **Response envelope:** sukses `{ data: ... }` (list boleh `{ data, nextCursor }`); error `{ error: { code, message, details? } }`.
- **Status:** 200, 201, 400 (validasi), 401 (tanpa sesi), 403 (role/scope), 404, 409 (konflik), 415/413 (upload), 429 (rate limit, sertakan `Retry-After`), 500.
- **Validasi:** semua input dengan zod (`lib/validation/*`); `searchParams` juga divalidasi & di-clamp (limit maks, koordinat dalam rentang Indonesia).
- **Mapping model → endpoint:** `auth`, `locations`, `regions`, `users`, `notifications`, `stats`, `exports`, `uploads`, `ai-bi` (daftar di §3).
- Route handler yang memanggil layanan eksternal (Resend, Anthropic, R2) wajib `export const runtime = "nodejs"` (default) dan `maxDuration` yang wajar.

---

## 7. Arsitektur Frontend

- **RSC dulu:** halaman memanggil `db/queries` / `db/services` langsung. Data per-user (sesi) dibaca via `cookies()` → komponen dinamis dibungkus `<Suspense>` (wajib dengan `cacheComponents: true`).
- **`"use cache"`** hanya untuk data yang sama untuk semua user: master wilayah (dropdown), `mv_stats_kecamatan`, daftar afiliasi. Jangan cache data terautentikasi/scope user.
- **Client Component** (`"use client"`) hanya bila butuh state/efek/event: peta, chart, form, editor, dnd, dropdown interaktif. Peta di-`dynamic(() => import(...), { ssr: false })`.
- **URL sebagai state filter:** `?prov=34&type=mosque&status=verified&q=...` — bisa dibagikan & di-SSR. Bukan global state besar.
- **Reuse:** `MapViewPage`, `DirectoryPage`, `LocationForm`, `DeepDivePage` generik menerima `type` / konfigurasi field per tipe (lihat `FieldConfig` di `lib/constants.ts`); 6 rute hanya membungkus komponen yang sama.
- **Data fetching client:** TanStack Query untuk bbox peta (refetch saat `moveend`, `placeholderData`), infinite list direktori, mutasi (invalidate query key terkait).
- **Form:** React Hook Form + zodResolver + komponen `Form` shadcn. Region cascader memakai `GET /api/regions?parent=...` (cache client + `"use cache"` server).
- **Tema & desain:** port token CSS prototype (light/dark, variabel warna) ke `app/globals.css` Tailwind v4 `@theme`; font via `next/font` — bukan `<link>` Google Fonts.
- **Rich text:** TipTap untuk deskripsi/catatan; sanitasi di server (`lib/sanitize.ts`) sebelum disimpan.
- **Bahasa:** seluruh UI Bahasa Indonesia.

---

## 8. Performa & High Traffic

- **Satu round-trip**: gabungkan query independen dalam `Promise.all`; hindari N+1 (ambil relasi via `JSON_AGG`/`jsonb_agg` dalam satu query bila perlu).
- **Cache:** `"use cache"` + tag (`regions`, `stats`) dan `revalidateTag` setelah mutasi terkait (verifikasi lokasi → invalidasi `stats`). MV refresh terjadwal.
- **Streaming SSR:** gunakan `loading.tsx` / `<Suspense>` per bagian berat (peta, tabel) agar TTFB cepat.
- **Export & laporan besar:** streaming `ReadableStream` dari query (cursor/keyset) — jangan memuat semua baris ke memori; set `Content-Disposition`.
- **Upload foto:** langsung dari browser ke R2 via presigned PUT (server hanya menandatangani), maks 5MB, 5 foto/lokasi; server memvalidasi `HEAD` object + tipe MIME.
- **Peta:** bbox query dibatasi & di-debounce; cluster di client; jangan kirim atribut berat di endpoint bbox.
- **Bundle:** impor dinamis untuk peta, recharts, tiptap, dnd-kit, exceljs/react-pdf hanya di server. Hindari menaruh library berat di komponen client yang dirender di banyak halaman.
- **Vercel:** fungsi Node.js di region yang dekat DB (`sin1`/`aws-ap-southeast-1`); pertimbangkan `preferredRegion` bila perlu.

---

## 9. Cloudflare R2 (Storage Foto)

- **Env:** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL` (jika bucket dipublikasikan via custom domain/CDN) atau akses via presigned GET.
- **Upload flow:** client `POST /api/uploads/presign` `{ locationId?, filename, contentType, size }` → server cek sesi & tipe (`image/jpeg|png|webp`) & ukuran (≤ 5MB) → `PutObjectCommand` presigned (TTL pendek, key `locations/{locationId}/{uuid}.{ext}`) → client PUT langsung ke R2 → client `POST /api/locations/{id}/photos` dengan `storage_key` untuk dicatat di `location_photos` → server verifikasi object ada di R2.
- **Thumbnail:** dibuat saat upload (opsional: client canvas resize sebelum upload kedua, atau sharp di server jika diizinkan) → `thumbnail_key`.
- **Akses baca:** jika publik via `R2_PUBLIC_BASE_URL`, URL = `${base}/${key}`; jika privat, endpoint `/api/photos/[id]` yang redirect ke presigned GET.
- **Hapus:** saat foto/lokasi dihapus, hapus objek R2 terkait (best-effort, jangan blokir transaksi DB).
- Library: `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`.

---

## 10. Export, Import & AI BI

- **Export:** `GET /api/exports?type=locations&format=csv|xlsx|geojson|pdf&wilayah=...` — dibatasi role & scope; CSV/GeoJSON streaming; XLSX via `exceljs` streaming writer; PDF via `@react-pdf/renderer` (`renderToStream`).
- **Import bulk** (superadmin/admin_nasional): unggah CSV/XLSX → validasi baris → insert `UNNEST` batch idempotent (`ON CONFLICT (osm_id)` / external_ref).
- **AI BI:** `POST /api/ai-bi` `{ question }` — hanya role admin ke atas; rate limit 10/menit/user; konteks = metadata skema + ringkasan MV (bukan dump data); Claude menghasilkan SQL → validator allowlist (hanya `SELECT`, tabel diizinkan: `locations`, `regions`, `location_affiliations`, `location_photos`, `location_attributes`, `mv_stats_kecamatan`; tolak `;` ganda, DDL/DML, `users/sessions/otp_codes/activity_logs/ai_bi_sessions/notifications/login_rate_limits`) → eksekusi via koneksi role `ai_readonly` (env `AI_DATABASE_URL`) dengan `statement_timeout` → format hasil + chart config → narasi → simpan `ai_bi_sessions`. Cache hasil 5 menit (in-memory/`"use cache"`). Model dibaca dari env `AI_MODEL` (jangan hardcode).

---

## 11. Noindex & Header Keamanan (Internal App)

Tiga lapis wajib:
1. `app/robots.ts`:
   ```ts
   import type { MetadataRoute } from "next";
   export default function robots(): MetadataRoute.Robots {
     return { rules: [{ userAgent: "*", disallow: "/" }] };
   }
   ```
2. `next.config.ts` → `headers()` untuk semua route (`/:path*`):
   - `X-Robots-Tag: noindex, nofollow, noarchive`
   - `X-Content-Type-Options: nosniff`
   - `Referrer-Policy: strict-origin-when-cross-origin`
   - `X-Frame-Options: DENY` / CSP `frame-ancestors 'none'`
   - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
   - CSP (minimal `default-src 'self'`; longgarkan sesuai kebutuhan peta tile OSM, R2, font).
3. Root `metadata`: `robots: { index: false, follow: false, noarchive: true, googleBot: { index: false, follow: false } }`; tanpa `sitemap`.
4. Preview deployment: aktifkan Vercel Deployment Protection (Standard Protection) untuk non-production.
5. `X-Powered-By` dimatikan (`poweredByHeader: false`).

---

## 12. Observability, Testing, CI/CD

- **Error & log:** `console.error` terstruktur di route handler (tanpa data sensitif/OTP/token); opsional Sentry. Vercel runtime logs untuk diagnosis.
- **Testing:** Vitest untuk `lib/*` (permissions, validasi, sanitasi, format) dan `db/queries` (terhadap DB test/branch Neon); Playwright untuk flow: request OTP (email di-mock/resend test mode) → verify → tambah lokasi → verifikasi → export. Minimal: unit test + typecheck + build di CI.
- **CI (GitHub Actions):** `npm ci` → `npm run typecheck` → `npm run lint` → `npm test` → `npm run build` pada PR.
- **Branching:** `main` production (auto-deploy Vercel) hanya lewat PR yang disetujui; perubahan skema disertai file migrasi yang sudah diterapkan ke Neon sebelum merge.
- **Rahasia:** hanya di env Vercel (Production/Preview); `.env*` tidak di-commit; `.env.example` hanya nama variabel.

## 13. Environment Variables

| Variabel | Sumber | Keterangan |
|----------|--------|-----------|
| `DATABASE_URL` | Neon (sudah ada) | runtime pooled |
| `DATABASE_URL_UNPOOLED` | Neon (sudah ada) | migrasi/seed |
| `NEON_PROJECT_ID` | Neon/Vercel (sudah ada) | info |
| `RESEND_API_KEY`, `RESEND_EMAIL_DOMAIN`, `RESEND_FROM` | Resend | `RESEND_FROM` perlu ditambahkan |
| `AUTH_SECRET` / `OTP_SECRET` | baru | HMAC hash OTP & signing internal |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_BASE_URL` | Cloudflare R2 | baru |
| `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_DATABASE_URL` | baru | AI BI + role `ai_readonly` (opsional sampai fase AI) |
| `SEED_SUPERADMIN_EMAIL` | baru | email superadmin awal untuk seed (fallback; default dari `workspace-accounts.csv`) |
| `GOOGLE_MAPS_API_KEY` | opsional | geocoding koordinat kecamatan/alamat (strategi pengisian titik peta, `docs/masjid-simas.md` §4A) |
| `CRON_SECRET` | baru | proteksi endpoint refresh MV/cleanup |

> Env `NEON_AUTH_*`, `VITE_NEON_AUTH_URL`, `AWS_*`, `NEON_AI_GATEWAY_*` yang terpasang otomatis dari marketplace tidak dipakai oleh aplikasi ini (auth custom OTP, storage R2). Jangan dihapus sampai dipastikan tidak dipakai integrasi lain.

## 14. Roadmap Implementasi (Bertahap, via PR)

1. **PR Docs** — `docs/prd.md`, `docs/erd.md`, `docs/trd.md`, `AGENTS.md`, `README.md`, `.env.example`.
2. **PR Fondasi** — dependencies, `db/client.ts`, `db/schema.ts` + migrasi awal, `db/seed` (regions 91.599 baris dari `db/seed/data/regions.csv.gz` + superadmin), `lib/env.ts`, script typecheck.
3. **PR Auth & Keamanan** — OTP Resend, sessions, rate limit, `proxy.ts`, RBAC helpers, halaman login, robots/noindex/headers.
4. **PR Layout & Navigasi** — shell sidebar/topbar responsif dengan penyaringan menu per role + redirect default.
5. **PR Peta & Direktori** — bbox API, Leaflet + cluster, direktori per tipe (server table + filter wilayah).
6. **PR Kontribusi & Verifikasi** — form tambah/edit (region cascader, TipTap, upload R2), antrian verifikasi, log.
7. **PR Deep-Dive & Analitik** — dashboard agregat (MV), statistik wilayah, deep-dive 4 level.
8. **PR Export & Pengguna** — export CSV/XLSX/PDF/GeoJSON, kelola pengguna (invite via Resend), log aktivitas, notifikasi.
9. **PR AI BI** — integrasi Claude + validator SQL + role readonly.
10. **PR Data OSM & SIMAS** — pipeline import OSM + spatial join + bulk insert, serta import dataset awal masjid SIMAS ke staging `simas_masjid` + promosi bertahap (lihat `docs/masjid-simas.md`).
11. **PR Field Dinamis** — `field_definitions` + `location_field_values`, UI kelola field oleh admin pusat, form dinamis per segmen, rekap SUM/AVG/COUNT/GROUP BY tanpa ALTER TABLE (ADR-0010, `docs/dynamic-fields.md`).
12. **PR OKR & Leaderboard** — periode kuartalan/tahunan, objective/KR per provinsi & kab/kota, breakdown kuartalan dinamis, progress, `mv_okr_leaderboard` (ADR-0011, `docs/okr.md`).
13. **PR Hardening & Pilot** — testing menyeluruh, audit keamanan, pelatihan admin pilot (termasuk 110 akun Workspace, `docs/akun-workspace.md`).

> Catatan roadmap 1 Jan 2027: PR-11 & PR-12 (kebutuhan pusat: field tambahan tanpa migrasi, OKR kuartal berjalan, leaderboard) dapat didahulukan setelah PR-5 (form kontribusi) — lihat `docs/implementation-plan.md`.
