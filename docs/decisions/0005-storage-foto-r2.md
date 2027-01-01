# ADR-0005 — Foto di Cloudflare R2 via Presigned URL

- **Status:** Diterima
- **Konteks:** Foto lokasi (maks 5/lokasi, 5 MB, JPEG/PNG/WEBP) tidak cocok disimpan di database atau filesystem serverless. Pak Irvan memilih **Cloudflare R2**.

## Keputusan
- Bucket privat `jejakcahaya-media`; publik hanya lewat custom domain `media.jejakcahaya.id` (atau `r2.dev` sementara).
- Upload langsung dari browser: `POST /api/uploads/presign` (server cek sesi, MIME, ukuran, rate limit) → `PUT` ke presigned URL R2 → `POST /api/locations/{id}/photos` (server verifikasi objek ada di R2).
- Metadata di `location_photos` (`storage_key`, `url`, `thumbnail_key`, `thumbnail_url`, `is_primary`, `sort_order`, ukuran/dimensi); hapus foto menghapus objek R2 best-effort + sinkron `locations.has_photo`.
- Foto tidak pernah di-proxy lewat server Next.js.

## Konsekuensi
- Positif: hemat bandwidth server, upload paralel, biaya egres rendah, tidak membebani DB.
- Negatif: perlu setup CORS bucket + manajemen lifecycle; presigned URL harus diamankan (TTL pendek, path `locations/{id}/...`).
