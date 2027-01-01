# ADR-0011 — OKR Wilayah/Kota Kuartalan & Tahunan dengan Breakdown Dinamis + Leaderboard

- **Status:** Diterima (1 Januari 2027)
- **Konteks:** Pusat menetapkan OKR tiap kuartal untuk setiap provinsi dan kab/kota; OKR dapat berbeda antar kuartal; OKR tahunan di-break ke kuartal secara dinamis; pusat perlu memantau progress dan membandingkan wilayah/kota lewat leaderboard.

## Keputusan
1. **Periode** `okr_periods` (tahunan `quarter NULL`, kuartalan 1–4) dengan status `draft → active → closed`.
2. **Objective** `okr_objectives` per level (`provinsi`/`kabkota`/`nasional`), opsional spesifik `region_code` (NULL = semua wilayah level itu), dan `parent_objective_id` untuk menaut objective kuartalan ke tahunan.
3. **Key Result** `okr_key_results` dengan `measure_type`, `unit`, `data_source` (`manual` | `dynamic_field` | `location_stat`), `field_id` (tautan ke field dinamis), `baseline`, `target`, `direction`, `weight`, dan `annual_key_result_id` untuk KR kuartalan yang menurun dari KR tahunan.
4. **Breakdown kuartalan dinamis** `okr_kr_breakdowns (key_result_id, quarter, target, weight, note)` — pusat mengubah pembagian target kapan saja selama periode belum ditutup; total tidak dipaksa sama dengan target tahunan (UI menunjukkan selisih).
5. **Progress** `okr_progress (key_result_id, region_code)` menyimpan `current_value`, `progress_pct` terhitung, status (`not_started/on_track/at_risk/off_track/achieved`), catatan, bukti. Satu rumus di `db/services/okr.ts`; skor leaderboard memakai `progress_pct` yang dicap 0–100.
6. **Leaderboard** `mv_okr_leaderboard` (skor berbobot per periode × level × wilayah + `RANK`), dua papan: provinsi dan kab/kota; di-refresh pasca-mutasi (debounce) / tombol admin / endpoint cron opsional — tanpa cron wajib (ADR-0008).
7. **Keterukuran variabel** dievaluasi saat aktivasi periode: KR otomatis bila tertaut field aktif/statistik, manual bila jelas satuan & target, ditolak bila ambigu.
8. **Otorisasi:** pusat (`superadmin`/`admin_nasional`) mengelola definisi & target; admin provinsi/kab/kota hanya mengisi progress wilayahnya sendiri; role baru tidak dibuat.

## Konsekuensi
- Positif: perbandingan antar wilayah/kota transparan; target kuartalan bisa direvisi tanpa migrasi; angka dapat tersambung ke field dinamis.
- Negatif: perlu kedisiplinan mengisi progress & refresh MV; rollup tahunan bergantung pada penautan objective/KR kuartalan ke tahunan; skor tidak menilai kualitas data di luar KR. Detail: `docs/okr.md`.
