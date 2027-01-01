# Brief Pimpinan — Sinkronisasi ke Konsep Struktur Data

Sumber: Google Docs `1CY5wBB_CA0hBwgmOGNjBS7F82lWp20EOYWlxhoDKNjU` — *"Data Nasional Pemberdayaan Masjid dan Levelisasinya — Kerangka Sistem Informasi, Pemetaan Potensi, Standardisasi Tata Kelola, dan Transformasi Masjid Berdaya"* (diekspor 1 Jan 2027). Dokumen ini memisahkan yang **relevan & konsisten** untuk dijadikan bahan struktur data dari yang **terlalu berat/bersifat program** dan tidak dipaksakan sekarang.

## 1. Isi Ringkas Brief

| Bagian | Inti |
|--------|------|
| I. 12 Kelompok Data Nasional Masjid | Identitas & profil; kelembagaan/tata kelola; SDM & kepemimpinan; jamaah & demografi; dakwah & pendidikan; sosial & kemanusiaan; ekonomi & kemandirian; aset & infrastruktur; keuangan & pembiayaan; digitalisasi & komunikasi; jejaring & kemitraan; kinerja & dampak |
| II. 5 Level Pengelolaan | L1 Dasar → L2 Berkembang → L3 Mandiri → L4 Berdaya → L5 Pusat Peradaban (masing-masing ciri + intervensi) |
| III. Matriks Indikator Levelisasi (IPMI) | 8 dimensi berbobot (kelembagaan 15, SDM 15, dakwah-pendidikan 15, partisipasi jamaah 10, sosial 10, ekonomi 15, aset 10, digitalisasi-akuntabilitas 10), skor 1–5 per dimensi → skor 0–100 → 5 level (0–20, 21–40, 41–60, 61–80, 81–100). *Rancangan awal, perlu pilot.* |
| IV. Jenjang Pembinaan | Nasional → Provinsi → Kab/kota → Kecamatan → Desa/kelurahan → Masjid |
| V. Dashboard Nasional | Peta sebaran, profil digital, indeks levelisasi, peta potensi/kebutuhan, SDM, kegiatan, keuangan/aset, monitoring, evaluasi dampak, rekomendasi intervensi |
| VI. Gerakan Masyarakat Qur'ani | 8 program (Masjid Berdaya, Keluarga Qur'ani, Pendidikan Qur'ani, Ekonomi Umat, Sosial-Kemanusiaan, Pemuda Qur'ani, Desa Qur'ani, Kepemimpinan Qur'ani) |
| VII. Roadmap | 6 tahap: pendataan → pemetaan/verifikasi → penilaian levelisasi → pendampingan → model percontohan → replikasi. Pilot RENOP 2027: 5 provinsi, 100 masjid, 1.000 SDM penggerak, pengukuran 12 bulan |
| VIII. Produk | Peta Masjid, Database Masjid Nasional, IPMI, Standar Manajemen Masjid, Direktori SDM, Peta Jalan 2030 |
| IX. Arah strategis | "Masjid Berdaya Indonesia 2030" — bukan hanya menghitung jumlah masjid, tapi dampaknya |

## 2. Yang Relevan & Sudah Cocok dengan Konsep Sekarang

1. **Satu identitas per masjid** → `locations` (tipe `mosque`) dengan `(type, external_ref)` unik, staging `simas_masjid`, dedup — sudah ada.
2. **12 kelompok data = kebutuhan field yang akan terus bertambah** → ini justifikasi utama **field dinamis** (`docs/dynamic-fields.md`): 12 kelompok tidak di-hardcode sebagai kolom; pusat menambah definisinya kapan saja lewat admin. Daftar 12 kelompok dipakai sebagai `group_label` field dan sebagai **pustaka template field** (belum di-seed; lihat §4).
3. **Data 38 provinsi** → master `regions` (Kemendagri 2025, 38 provinsi, 514 kab/kota) & akun Workspace 38 provinsi (`docs/akun-workspace.md`).
4. **Jenjang pembinaan = hierarki wilayah** → level `regions` 1–4 sudah mendukung pelaporan per provinsi/kab/kota/kecamatan/desa; role admin provinsi/kabkota sudah sejalan.
5. **Dashboard nasional** → sudah tercakup modul peta, direktori, statistik wilayah, deep-dive, leaderboard OKR, AI BI.
6. **Data agregat boleh, data pribadi jamaah dilindungi** → kita tidak menyimpan data pribadi jamaah individual; field "jumlah jamaah", "jumlah santri" bersifat agregat. Bila suatu saat perlu data pribadi (Direktori SDM), wajib field `file`/teks tanpa data sensitif dan ikut kebijakan privasi.
7. **Pilot 100 masjid / 5 provinsi** → bisa ditandai lewat field dinamis (mis. `status_pilot` boolean) dan/atau filter wilayah; tidak perlu tabel khusus sekarang.

## 3. Yang Tidak Dipaksakan Sekarang (terlalu rumit / belum konsisten)

| Usulan brief | Alasan tidak dijadikan skema inti sekarang | Penanganan |
|--------------|--------------------------------------------|------------|
| 5 level + 8 dimensi berbobot (IPMI) sebagai tabel skoring tersendiri | Brief sendiri menyebut bobot & rentang "rancangan awal, perlu uji pilot"; indikator per dimensi belum didefinisikan (baru judul) | Fase awal: 8 dimensi dimodelkan sebagai **field dinamis bertipe `integer` (skor 1–5)** dalam grup `IPMI`; skor berbobot dihitung di query/rekap (SUM/AVG). Bila instrumen sudah final & pilot berjalan, baru dievaluasi jadi tabel `assessments`/`assessment_scores` + `mv_ipmi` (lihat §5) |
| Tabel `program` (8 gerakan) & `interventions` per level | Daftar program bersifat programatik, bukan data master yang dipakai aplikasi inti | Cukup field `select`/`multiselect` (`program_diikuti`) + `level_pengelolaan`; daftar program jadi opsi field |
| Direktori SDM (imam, dai, guru, relawan) sebagai tabel orang | Menyentuh data pribadi & butuh consent; belum ada daftar resmi | Untuk sekarang cukup **jumlah** (number) per kategori di field dinamis; tabel SDM ditunda |
| Keuangan detail (penerimaan, pengeluaran, audit) | Sensitivitas & granularitas tinggi; sumber data belum ada | Field dinamis `currency` (mis. `penerimaan_infak_bulanan`) cukup untuk rekap SUM/AVG; laporan keuangan penuh ditunda |
| Skor IPMI otomatis + rekomendasi intervensi | Butuh instrumen final & validasi pilot | Roadmap lanjutan setelah pilot; aplikasi menyediakan bahan (skor 8 dimensi per masjid, rekap per wilayah) |

**Kesimpulan:** brief tidak mengubah skema inti. Yang perlu disiapkan hanyalah: (a) field dinamis dengan tipe angka/pilihan yang cukup untuk 12 kelompok data & 8 dimensi IPMI, (b) `group_label` pada definisi field agar form terkelompok seperti brief, (c) peran OKR untuk mengukur target program pimpinan per wilayah.

## 4. Bahan Struktur Data: Pustaka Field dari 12 Kelompok (usulan `group_label` & contoh key)

Belum di-seed; admin pusat memilih & membuat saat dibutuhkan (status semua **opsional** dulu, tandai wajib hanya yang disepakati). Ini hanya pemetaan awal — angka/target bisa berubah.

| `group_label` | Contoh `key` (tipe) |
|---------------|---------------------|
| Identitas & Profil | `tahun_berdiri` (integer), `status_tanah` (select: wakaf/hibah/tanah_wakaf_pemerintah/milik/ lainnya), `luas_tanah_m2` (number), `luas_bangunan_m2` (number), `kapasitas_jamaah` (integer), `kategori_masjid` (select: nasional/raya/agung/besar/jami/lainnya) |
| Kelembagaan & Tata Kelola | `nomor_sk_pengurus` (text), `masa_jabatan_sk` (date), `jumlah_pengurus_aktif` (integer), `ada_ad_art` (boolean), `ada_sop` (boolean), `rapat_kerja_per_tahun` (integer) |
| SDM & Kepemimpinan | `jumlah_imam` (integer), `jumlah_khatib` (integer), `jumlah_muazin` (integer), `jumlah_guru_alquran` (integer), `jumlah_relawan` (integer), `jumlah_pengurus_pelatihan` (integer) |
| Jamaah & Demografi | `jamaah_salat_lima_waktu` (integer), `jamaah_jumat` (integer), `jamaah_laki_laki` (integer), `jamaah_perempuan` (integer), `jumlah_majelis_taklim` (integer), `jumlah_komunitas_binaan` (integer) |
| Dakwah & Pendidikan | `jadwal_kajian_rutin` (text), `jumlah_ustaz` (integer), `ada_tpa_tpq` (boolean), `jumlah_santri_tpa` (integer), `ada_rumah_tahfiz` (boolean), `program_dakwah` (multiselect) |
| Sosial & Kemanusiaan | `santunan_per_bulan` (currency), `layanan_kesehatan` (boolean), `ada_ambulans` (boolean), `ada_dapur_sosial` (boolean), `penerima_manfaat_per_bulan` (integer) |
| Ekonomi & Kemandirian | `ada_koperasi_masjid` (boolean), `jumlah_umkm_binaan` (integer), `ada_bmt` (boolean), `ada_wakaf_produktif` (boolean), `omzet_unit_usaha_bulanan` (currency) |
| Aset & Infrastruktur | `kondisi_bangunan` (select: baik/rusak_ringan/rusak_sedang/rusak_berat), `sumber_air_bersih` (boolean), `sanitasi_layak` (boolean), `ada_perpustakaan` (boolean), `ada_multimedia` (boolean), `akses_disabilitas` (boolean), `butuh_renovasi` (boolean) |
| Keuangan & Pembiayaan | `penerimaan_infak_bulanan` (currency), `pengeluaran_bulanan` (currency), `dana_pembangunan` (currency), `ada_laporan_keuangan_berkala` (boolean), `diaudit` (boolean) |
| Digitalisasi & Komunikasi | `punya_website` (boolean), `punya_media_sosial` (text), `punya_database_jamaah` (boolean), `punya_sistem_keuangan_digital` (boolean), `dokumentasi_digital` (boolean) |
| Jejaring & Kemitraan | `mitra_pemerintah` (boolean), `mitra_ormas` (text), `mitra_pendidikan` (boolean), `mitra_usahawan` (boolean), `kerja_sama_antarwilayah` (boolean) |
| Kinerja & Dampak | `jumlah_kegiatan_per_tahun` (integer), `penerima_manfaat_per_tahun` (integer), `indeks_kemandirian` (number 0–100), `program_diikuti` (multiselect 8 gerakan) |
| IPMI (8 Dimensi) | `ipmi_kelembagaan`, `ipmi_sdm`, `ipmi_dakwah_pendidikan`, `ipmi_partisipasi_jamaah`, `ipmi_sosial`, `ipmi_ekonomi`, `ipmi_aset`, `ipmi_digitalisasi` — semua `integer` 1–5, validasi `min=1,max=5` |

> Catatan: `jumlah_*` dan `penerimaan_*` adalah data **agregat**, bukan data pribadi. Field yang isinya data pribadi (nomor HP pengurus, nama jamaah, dsb.) tidak dibuat tanpa dasar hukum/consent.

## 5. Bila Nanti Levelisasi Dipaksakan (penalaran lanjut, belum diimplementasikan)

Bila pilot menunjukkan instrumen IPMI sudah final, tambahan minimum yang terukur (tanpa merombak skema):

```sql
-- Konsep, BUKAN bagian PR-1
CREATE TABLE assessment_instruments (id, code, name, version, effective_from, effective_to, is_active);
CREATE TABLE assessment_dimensions (id, instrument_id, code, name, weight_pct, sort_order);
CREATE TABLE assessment_scores (
    location_id BIGINT REFERENCES locations(id) ON DELETE CASCADE,
    dimension_id BIGINT REFERENCES assessment_dimensions(id),
    period_id BIGINT,               -- mis. tahunan/kuartalan
    score SMALLINT NOT NULL CHECK (score BETWEEN 1 AND 5),
    evidence_url TEXT, assessed_by BIGINT, assessed_at TIMESTAMPTZ,
    PRIMARY KEY (location_id, dimension_id, period_id)
);
-- Skor akhir = Σ(score/5 × weight_pct) × 100 → level 1..5; MV mv_ipmi_wilayah untuk agregat.
```

Sampai dibutuhkan, skor 8 dimensi cukup disimpan sebagai field dinamis bertipe `integer`, dan rekapnya memakai statistik field dinamis (`SUM`/`AVG` per wilayah). Bila nanti tabel di atas dibuat, data field dinamis IPMI bisa dimigrasikan.
