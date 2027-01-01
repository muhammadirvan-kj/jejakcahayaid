<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

<!-- BEGIN:project-rules -->
## Project Rules — Jejak Cahaya (SPSN Production)

Baca `docs/prd.md`, `docs/erd.md`, dan `docs/trd.md` sebelum mengubah kode. Ringkas aturan yang mengikat:

- **SSR, bukan SPA.** Halaman = Server Component; Client Component hanya untuk interaktivitas (peta, chart, form, editor, dnd). Peta Leaflet di-`dynamic(..., { ssr: false })`.
- **Internal app, wajib noindex.** Jangan menghapus `app/robots.ts`, header `X-Robots-Tag: noindex, nofollow, noarchive` di `next.config.ts`, atau `metadata.robots` di root layout. Jangan menambah sitemap.
- **Raw SQL terpusat.** Semua SQL hanya di `db/queries/*.ts` (tagged template `sql` dari `@neondatabase/serverless`, parameterized). Route handler, service, halaman, dan komponen dilarang memuat SQL. `db/queries` & `db/services` wajib `import "server-only"`.
- **API per model.** `app/api/{model}/route.ts` (+ `[id]/route.ts`). Handler tipis: auth → validasi zod → service → response `{ data }` / `{ error: { code, message } }`.
- **Drizzle hanya untuk migrasi & seed.** `drizzle-orm`/`drizzle-kit` tidak boleh diimpor di `app/`, `components/`, `lib/` (hanya `db/schema.ts`, `db/seed`, `db/migrations`, `drizzle.config.ts`). Perubahan skema = ubah `db/schema.ts` → `npm run db:generate` → review SQL → `npm run db:migrate` (pakai `DATABASE_URL_UNPOOLED`). Jangan `drizzle-kit push` di production. Seed wajib idempotent (`ON CONFLICT`).
- **Auth:** OTP 6 digit via Resend, invite-only (hanya `users.is_active = true`), sesi opaque di tabel `sessions` + cookie `__Host-jc_session` (HttpOnly, Secure, SameSite=Lax, 8 jam). Otorisasi dicek di server (helper `lib/auth/session.ts`), bukan hanya di `proxy.ts`. OTP di-hash, jangan pernah di-log.
- **RBAC & scope wilayah** satu sumber di `lib/permissions.ts`. Setiap write wajib `assertRegionScope`.
- **Dependencies yang disetujui:** shadcn/ui, lucide-react, zod, react-hook-form, @tanstack/react-query, @tanstack/react-table, leaflet + leaflet.markercluster, recharts, @tiptap/*, @dnd-kit/*, @neondatabase/serverless, drizzle-orm (migrasi/seed saja), resend, @react-pdf/renderer, exceljs (jangan `xlsx`), sanitize-html, @anthropic-ai/sdk, @aws-sdk/client-s3 (R2). Tanya dulu sebelum menambah dependency berat lain.
- **Storage foto:** Cloudflare R2 via presigned URL; maks 5MB, JPEG/PNG/WEBP, maks 5 foto/lokasi.
- **High traffic:** `Promise.all` untuk query independen, keyset pagination, bbox hard cap 5000, `"use cache"` hanya untuk data non-user (regions, stats), `<Suspense>` untuk bagian dinamis (wajib dengan `cacheComponents`), streaming untuk export/upload besar.
- **Next.js 16:** baca `node_modules/next/dist/docs/` sebelum memakai API baru; pakai `proxy.ts` (bukan `middleware.ts`); `params`/`searchParams`/`cookies()` async.
- **UI Bahasa Indonesia**; token desain & perilaku menu mengikuti prototype SPSN sebagai referensi desain/logika (bukan untuk di-copy mentah sebagai SPA).
- **Verifikasi sebelum selesai:** `npm run typecheck`, `npm run lint`, `npm run build` (dan test bila ada). Jangan commit secrets; `.env*` tidak di-commit.
<!-- END:project-rules -->

## Standar UI/UX Tabel Data
- Setiap tabel data wajib memiliki kolom **nomor urut (row number)** yang konsisten mengikuti halaman.
- Pagination default **10 baris per halaman** dengan **dropdown pilihan jumlah per halaman** (10 / 25 / 50 / 100).
- Wajib mendukung **search by terms** dan **multi-filter search**.
- Tema default aplikasi adalah **light mode** (sidebar tetap gelap sesuai prototype, toggle ke dark mode tetap tersedia).
