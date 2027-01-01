# ADR-0008 — Cron Tidak Wajib

- **Status:** Diterima (1 Januari 2027, menjawab pertanyaan Pak Irvan "memangnya project kita perlu cron?")
- **Konteks:** Rencana awal memakai cron untuk (a) refresh `mv_stats_kecamatan` tiap 15 menit dan (b) cleanup OTP/sesi/rate-limit harian. Keduanya bukan kebutuhan fungsional inti dan menambah komponen operasional (secret, jadwal, kegagalan senyap).

## Keputusan
- **Tidak ada cron wajib** di fase awal. `CRON_SECRET` opsional.
- **Refresh MV** dipicu: (1) setelah batch mutasi lokasi (verifikasi/edit/hapus) dengan debounce ±15 menit; (2) tombol admin **"Segarkan Statistik"**; (3) endpoint `POST /api/cron/refresh-stats` (Bearer `CRON_SECRET`) hanya bila nanti dijadwalkan lewat Vercel Cron / pg_cron. Sebelum MV terisi, query statistik fallback ke `locations` (di-cache).
- **Cleanup** OTP/sesi/rate-limit dilakukan lazy saat query auth (hapus baris kedaluwarsa untuk identifier terkait).

## Konsekuensi
- Positif: lebih sedikit komponen & secret; deploy lebih sederhana; statistik tetap benar setelah refresh pasca-mutasi.
- Negatif: angka dashboard bisa tertunda maksimal ±15 menit setelah mutasi (dapat diatasi tombol refresh manual); tanpa cron, baris kedaluwarsa bisa menumpuk sementara — lazy cleanup membatasi dampaknya.
