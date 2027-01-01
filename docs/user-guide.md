# Panduan Pengguna — Jejak Cahaya (SPSN)

Panduan singkat pemakaian aplikasi untuk pelatihan pilot. Aplikasi diakses di **https://jejakcahaya.id** melalui browser (desktop atau ponsel); tidak perlu memasang aplikasi.

---

## 1. Masuk ke Aplikasi (OTP)

Akun dibuat oleh admin melalui undangan — **tidak ada pendaftaran mandiri** dan **tidak ada kata sandi**.

1. Buka `https://jejakcahaya.id` → diarahkan ke halaman **Masuk**.
2. Isi email yang diundang → klik **Kirim Kode OTP**.
3. Buka inbox email (atau folder spam bila belum masuk) — Anda menerima kode **6 digit** yang berlaku 10 menit.
4. Masukkan kode → klik **Verifikasi & Masuk**.
5. Sesi berlaku **8 jam**. Setelah kedaluwarsa, ulangi langkah 1. Klik **Keluar** di menu pengguna bila memakai perangkat bersama.

> Demi keamanan, pesan "Jika email terdaftar, kode telah dikirim" selalu muncul — aplikasi tidak memberi tahu apakah sebuah email terdaftar. Jika tidak menerima email padahal terdaftar, periksa folder spam lalu minta kode baru setelah 60 detik.

---

## 2. Peran & Apa yang Bisa Dilakukan

| Peran | Untuk siapa | Yang bisa dilakukan |
|-------|-------------|---------------------|
| **Viewer** | Mitra/pengamat | Melihat peta & direktori (baca saja) |
| **Kontributor** | Petugas lapangan | Menambah lokasi, mengedit lokasi miliknya (saat `pending`/`needs_revision`), mengunggah foto |
| **Admin Kabupaten/Kota** | Admin tingkat kab/kota | Semua kontributor + verifikasi lokasi di wilayahnya, melihat antrian, statistik wilayah, export, kelola pengguna di bawahnya |
| **Admin Provinsi** | Admin tingkat provinsi | Sama seperti admin kab/kota untuk seluruh provinsinya; kelola admin kab/kota & kontributor di provinsinya |
| **Admin Nasional** | Pengelola pusat | Seluruh fitur nasional (kecuali konfigurasi sistem & hapus permanen) |
| **Superadmin** | Pemilik sistem | Akses penuh, termasuk hapus permanen lokasi & pengaturan sistem |

Menu di sidebar otomatis menyesuaikan peran — bila tidak melihat sebuah menu, peran Anda memang tidak memiliki akses ke sana.

---

## 3. Peta Spasial

Menu **Peta** tersedia untuk 6 tipe: Masjid, Sekolah, Pesantren, Universitas/Kampus, Lembaga Bisnis & UMK, NGO/LAZ.

1. Pilih menu peta sesuai tipe (mis. **Peta Spasial Masjid**).
2. Geser/zoom peta — titik dimuat otomatis untuk area yang terlihat (cluster angka bila bertumpuk; klik cluster untuk mendekat).
3. **Filter** di atas peta: cari nama, status, afiliasi ormas, filter atribut sesuai tipe (mis. jenjang sekolah, skala usaha), dan wilayah.
4. Klik marker → panel **detail** di kanan menampilkan nama, alamat, wilayah, status, atribut, afiliasi, dan foto.
5. Legenda status: hijau = terverifikasi, kuning = menunggu verifikasi, oranye = perlu perbaikan, merah = ditolak. Hanya lokasi **terverifikasi** yang tampil di peta publik.

> Data awal masjid dari Kemenag (SIMAS) yang belum memiliki koordinat **tidak tampil sebagai marker** sampai diverifikasi/geocoding; jumlahnya tetap terlihat di statistik wilayah.

---

## 4. Direktori

Menu **Direktori** per tipe menampilkan tabel lokasi dengan pencarian nama, filter wilayah, filter atribut, serta tab **Afiliasi**, **Korelasi**, dan **Statistik**.

- Klik baris untuk membuka detail.
- Tombol **Tambah Lokasi** tampil bila peran Anda boleh menambah.
- Halaman berpindah dengan tombol Sebelumnya/Berikutnya (keyset pagination, bukan nomor halaman).

---

## 5. Menambah Lokasi (Kontributor & Admin)

1. Menu **Tambah Lokasi**.
2. Pilih **tipe entitas** (6 pilihan) — field yang muncul menyesuaikan tipe.
3. Isi nama, wilayah (Provinsi → Kabupaten/Kota → Kecamatan → Desa/Kelurahan), alamat.
4. Tentukan titik lokasi: klik peta atau isi koordinat; pastikan pin tepat.
5. Lengkapi atribut (mis. sekolah: jenjang, sektor, akreditasi, NPSN) dan afiliasi ormas (bila diketahui; pilih tingkat keyakinan).
6. Tulis deskripsi bila perlu.
7. Unggah foto (opsional, maks 5 file, masing-masing ≤ 5 MB, format JPG/PNG/WEBP). Foto pertama menjadi foto utama; dapat diurutkan.
8. Klik **Simpan**. Lokasi tersimpan dengan status **Menunggu verifikasi** dan masuk antrian admin wilayah. Anda menerima notifikasi setelah admin memutuskan.

**Bila diminta revisi:** buka notifikasi → lokasi dengan status *Perlu perbaikan* → perbaiki sesuai catatan admin → simpan. Status kembali *Menunggu verifikasi*.

> Koordinat wajib berada dalam wilayah Indonesia; desa/kelurahan wajib dipilih sampai level 4.

---

## 6. Verifikasi Lokasi (Admin)

1. Menu **Antrian Verifikasi** — menampilkan lokasi `Menunggu verifikasi` dan `Perlu perbaikan` dalam wilayah Anda.
2. Pilih item di daftar kiri → panel kanan menampilkan detail, peta, foto, dan riwayat.
3. Periksa kelengkapan & kecocokan data (nama, wilayah, koordinat, atribut, foto).
4. Pilih aksi:
   - **Setujui** → status *Terverifikasi*, tampil di peta & direktori; kontributor mendapat notifikasi.
   - **Tolak** → wajib menulis catatan (min. 5 karakter) — alasan penolakan.
   - **Perlu Revisi** → wajib menulis catatan — hal yang harus diperbaiki kontributor.
5. Semua aksi tercatat di riwayat verifikasi & log aktivitas.

> Antrian default tidak memuat data import Kemenag (SIMAS) berjumlah besar; verifikasi data tersebut dilakukan lewat aksi **verifikasi massal per kecamatan** oleh admin wilayah.

---

## 7. Deep-Dive & Analitik

- **Deep-Dive** (menu *Analisis Wilayah*): telusuri angka dari Nasional → Provinsi → Kabupaten/Kota → Kecamatan → Desa. Kiri: daftar wilayah; kanan: kartu KPI per tipe, perbandingan wilayah anak, komposisi afiliasi. Admin wilayah hanya melihat dalam cakupannya.
- **Analitik → Agregat** (admin nasional): total & persentase verifikasi, distribusi 6 tipe, pangsa ormas, tren.
- **Analitik → Wilayah**: tabel/bar per wilayah.
- **Analitik → Tren**: pertumbuhan data per bulan.
- **Analitik → Export**: unduh data sesuai filter & peran dalam format CSV, XLSX, GeoJSON, atau PDF ringkasan.

Angka statistik berasal dari materialized view yang disegarkan otomatis setelah perubahan data (atau tombol **Segarkan Statistik** oleh admin) — bisa tertunda maksimal ±15 menit.

---

## 8. AI Business Intelligence (Admin)

Menu **Tanya AI BI**: tulis pertanyaan dalam bahasa Indonesia tentang data (contoh: *"Berapa total masjid di Jawa Barat yang belum terverifikasi?"*). Jawaban berisi narasi, tabel, dan grafik. Pertanyaan yang menyentuh data pengguna/rahasia ditolak; riwayat pertanyaan tersimpan di halaman yang sama. Batas 10 pertanyaan per menit.

---

## 9. Pengguna & Undangan (Admin)

1. Menu **Pengguna → Undang**: isi nama, email, peran, wilayah, telepon → kirim. Undangan dikirim lewat email; pengguna langsung bisa login OTP (tanpa kata sandi).
2. **Daftar Pengguna**: cari/filter berdasarkan peran & status; ubah data atau nonaktifkan akun. Menonaktifkan akun langsung memutus sesi aktifnya.
3. **Log Aktivitas**: jejak audit aksi pengguna dalam wilayah Anda.
4. Batas hierarki: admin provinsi hanya dapat membuat/mengubah admin kab/kota, kontributor, viewer di provinsinya; admin kab/kota hanya kontributor & viewer di kab/kotanya; tidak ada yang dapat mengubah akun setingkat/lebih tinggi (kecuali superadmin).

---

## 10. Pengaturan & Notifikasi

- **Profil**: ubah nama & nomor telepon; lihat peran & wilayah.
- **Notifikasi**: lonceng di topbar menampilkan notifikasi (lokasi disetujui/ditolak/perlu revisi, undangan, dll).
- **Tema**: tombol terang/gelap di topbar (preferensi tersimpan di browser).
- **Sistem** (khusus superadmin): informasi konfigurasi non-rahasia & status layanan.

---

## 11. Pertanyaan Umum

| Pertanyaan | Jawaban |
|------------|---------|
| Lupa kata sandi? | Tidak ada kata sandi — login selalu dengan kode OTP ke email terdaftar. |
| Kode OTP tidak masuk? | Tunggu 60 detik lalu minta kode baru; cek spam; pastikan email terdaftar (hubungi admin). |
| Email saya belum terdaftar? | Minta admin wilayah mengundang email Anda. |
| Mengapa lokasi tidak muncul di peta? | Status belum *Terverifikasi* atau koordinat belum diisi. |
| Foto gagal diunggah? | Pastikan ukuran ≤ 5 MB, format JPG/PNG/WEBP, maksimal 5 foto per lokasi, dan koneksi stabil. |
| Angka dashboard berbeda dengan data terbaru? | Statistik disegarkan berkala setelah perubahan; tunggu ±15 menit atau minta admin menekan **Segarkan Statistik**. |
| Data saya hilang? | Hubungi admin wilayah; penghapusan permanen hanya oleh superadmin dan tercatat di log aktivitas. |
