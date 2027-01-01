# ADR-0013 — Brief Pimpinan Diserap via Field Dinamis & OKR, Tidak Mengubah Skema Inti

- **Status:** Diterima (1 Januari 2027)
- **Konteks:** Brief pimpinan "Data Nasional Pemberdayaan Masjid dan Levelisasinya" memuat 12 kelompok data, 5 level pengelolaan, matriks 8 dimensi berbobot (IPMI), 8 program, dan roadmap pilot. Sebagian usulan masih rancangan awal (bobot/rentang "perlu diuji pilot", indikator per dimensi belum ada).

## Keputusan
1. **Tidak menambah tabel inti baru** untuk levelisasi/IPMI, program, direktori SDM, atau keuangan pada fase ini.
2. 12 kelompok data & 8 dimensi IPMI dipetakan menjadi **pustaka field dinamis** (ADR-0010): `group_label` per kelompok, skor dimensi sebagai field `integer` 1–5; rekap skor berbobot memakai statistik field dinamis.
3. Program (8 gerakan) dan level pengelolaan menjadi opsi field `select`/`multiselect`, bukan tabel master.
4. Tabel `assessment_*` / `mv_ipmi` hanya dipertimbangkan setelah instrumen IPMI final & pilot 100 masjid berjalan (draf konsep di `docs/brief-pimpinan.md` §5).
5. Data pribadi jamaah tidak disimpan; hanya angka agregat.

## Konsekuensi
- Positif: kebutuhan brief tetap terlayani tanpa over-engineering; skema stabil; field bisa diubah cepat mengikuti hasil pilot.
- Negatif: skor IPMI belum menjadi objek kelas satu (tanpa validasi versi instrumen & audit penilaian formal) sampai fase lanjutan. Detail: `docs/brief-pimpinan.md`.
