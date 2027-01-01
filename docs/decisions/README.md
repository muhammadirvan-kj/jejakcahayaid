# Architecture Decision Records (ADR)

Catatan keputusan arsitektur Jejak Cahaya (SPSN). Format ringkas: status, konteks, keputusan, konsekuensi.

| ADR | Keputusan | Status |
|-----|-----------|--------|
| [0001](0001-enam-tipe-entitas.md) | 6 tipe entitas (bukan 3) + tabel EAV | Diterima |
| [0002](0002-raw-sql-drizzle-migrasi.md) | Raw SQL di `db/queries`, Drizzle hanya migrasi & seed | Diterima |
| [0003](0003-auth-otp-custom.md) | Auth OTP custom via Resend, invite-only (bukan Neon Auth) | Diterima |
| [0004](0004-opaque-db-session.md) | Sesi opaque DB 8 jam + cookie `__Host-jc_session` | Diterima |
| [0005](0005-storage-foto-r2.md) | Foto di Cloudflare R2 via presigned URL | Diterima |
| [0006](0006-master-wilayah-kemendagri.md) | Master wilayah Kemendagri 2025 (38 provinsi, 91.599 baris) — dataset di repo | Diterima |
| [0007](0007-dataset-masjid-simas.md) | Dataset awal masjid SIMAS lewat staging `simas_masjid`, koordinat nullable | Diterima |
| [0008](0008-tanpa-cron-wajib.md) | Cron tidak wajib; refresh MV pasca-mutasi/tombol admin, cleanup lazy | Diterima |
| [0009](0009-noindex-aplikasi-internal.md) | Aplikasi internal SSR dengan noindex berlapis | Diterima |
| [0010](0010-field-dinamis-eav-bertipe.md) | Field dinamis per segmen: `field_definitions` + EAV bertipe, tanpa ALTER TABLE | Diterima |
| [0011](0011-okr-kuartalan-tahunan-leaderboard.md) | OKR kuartalan/tahunan wilayah & kota, breakdown dinamis, leaderboard MV | Diterima |
| [0012](0012-akun-workspace-seed-users.md) | Akun Google Workspace jadi seed `users` (110 akun), login tetap OTP | Diterima |
| [0013](0013-brief-pimpinan-tidak-ubah-skema-inti.md) | Brief pimpinan diserap lewat field dinamis & OKR, tanpa tabel IPMI inti | Diterima |
| [0014](0014-enrichment-simas-via-api-detail.md) | Koordinat & atribut masjid dari API detail SIMAS (gratis), staging diperluas, fallback geocoding | Diterima |

> ADR baru dibuat saat keputusan arsitektur berubah atau muncul keputusan baru yang berdampak lintas modul. Jangan mengubah keputusan yang sudah berjalan — buat ADR baru yang menggantikan (supersedes).
