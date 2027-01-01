# ADR-0009 — Aplikasi Internal SSR dengan Noindex Berlapis

- **Status:** Diterima
- **Konteks:** Jejak Cahaya adalah aplikasi internal (data lokasi, pengguna, kontak) yang tidak boleh terindeks mesin pencari, tetapi tetap membutuhkan SSR (bukan SPA) untuk performa, SEO-tidak-berlaku, auth cookie, dan streaming.

## Keputusan
Noindex diterapkan berlapis:
1. `app/robots.ts` → `User-Agent: * / Disallow: /`.
2. Header `X-Robots-Tag: noindex, nofollow, noarchive` untuk semua route via `next.config.ts` `headers()`.
3. `metadata.robots` di root layout (`index: false, follow: false`).
4. `poweredByHeader: false`; tidak ada sitemap.
5. Halaman `(app)` dilindungi `proxy.ts` (redirect ke `/login` tanpa sesi valid) + guard role di server component.

## Konsekuensi
- Positif: data internal tidak muncul di Google; login wajib sebelum data apa pun tampil.
- Negatif: header harus diverifikasi ulang setiap rilis (checklist `docs/operations-runbook.md` §8, test `docs/testing-qa.md` §5); jangan menambah route publik baru tanpa review.
