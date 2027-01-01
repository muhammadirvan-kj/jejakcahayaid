# Akun Google Workspace & Seed Pengguna

Status: data awal siap (`db/seed/data/workspace-accounts.csv`, ADR-0012). Login tetap **OTP via Resend** — Google Workspace hanya menyediakan alamat email `@jejakcahaya.id`, bukan login Google/OAuth.

## 1. Ringkasan Daftar Akun (spreadsheet pusat)

Sumber: spreadsheet Google Sheets `1flWQqwlO6xR0QClIkutyvHZoO4c1XodpKz759mvAvbs` (Sheet1, 110 baris akun + header), diekspor 1 Jan 2027. Semua email berdomain `@jejakcahaya.id`.

| Tingkat | Jumlah | Role aplikasi | `region_code` | Org Unit Workspace |
|---------|-------:|---------------|---------------|--------------------|
| Provinsi | 38 | `admin_provinsi` | kode provinsi (2 digit), mis. `11` Aceh | `/Provinsi` |
| Kabupaten/Kota — Jawa Barat | 27 (18 kab + 9 kota) | `admin_kabkota` | kode kab/kota (mis. `32.04`) | `/Kokab/Jawa Barat` |
| Kabupaten/Kota — Jawa Timur | 38 (29 kab + 9 kota) | `admin_kabkota` | kode kab/kota (mis. `35.26`) | `/Kokab/Jawa Timur` |
| Superadmin | 7 | `superadmin` | `NULL` (nasional) | — |
| **Total** | **110** | | | |

- **Semua 38 provinsi** sudah punya akun Workspace. Kab/kota baru tersedia untuk **Jawa Barat & Jawa Timur** (65 dari 514 kab/kota) — ini pilot sesuai rencana sosialisasi 5 Jan 2027. 449 kab/kota lain belum punya akun.
- Pola email: provinsi memakai singkatan (`aceh@`, `sumut@`, `sumbar@`, `kepri@`, `babel@`, `dki@`, `diy@`, `jateng@`, `jatim@`, `ntb@`, `ntt@`, `papuabarat@`, `papuabaratdaya@`, …); kab/kota memakai `kab.<nama>@jejakcahaya.id` atau `kota.<nama>@jejakcahaya.id` (47 kab + 18 kota). Tanda baca/spasi pada nama dinormalkan (mis. `kab.bangkalan@`, `kota.surabaya@`).
- Dataset hasil pemetaan: **`db/seed/data/workspace-accounts.csv`** — kolom `email,name,role,region_code,region_name,org_unit`. Seluruh 110 baris cocok dengan `regions.csv.gz` (0 tidak cocok). Nama tampilan untuk admin dibuat `Admin Provinsi <Nama>` / `Admin <Nama Kab/Kota>`; superadmin memakai nama dari spreadsheet (kosong → local-part email).

## 2. Hubungannya dengan `users`

| Kolom `users` | Nilai dari daftar Workspace |
|---------------|-----------------------------|
| `email` | email Workspace (lowercase, unik) |
| `name` | nama tampilan |
| `role` | `admin_provinsi` / `admin_kabkota` / `superadmin` |
| `region_code` | kode Kemendagri level 1 atau 2; `NULL` untuk superadmin |
| `is_active` | `TRUE` — akun langsung bisa login OTP |

- Tidak ada kolom/table baru untuk akun Workspace: daftar ini adalah **seed `users`** (idempotent `ON CONFLICT (lower(email)) DO UPDATE SET name, role, region_code`), bukan penyimpanan kredensial.
- Akun Workspace tidak bisa dipakai login sebelum emailnya ada di `users` & `is_active = true` (invite-only, respons OTP untuk email tak terdaftar selalu `{ok:true}` tanpa mengirim email).
- `verified`/sinkronisasi akun Workspace (siapa yang sudah aktivasi, kuota, dsb.) **tidak** diimpor otomatis ke DB; operasional akun Workspace tetap di Google Admin Console (tim lain).
- Perubahan daftar akun (mis. penambahan kab/kota baru) → perbarui `workspace-accounts.csv` lalu jalankan seed ulang, atau tambah lewat halaman `/pengguna/undang` oleh superadmin/admin_nasional.

## 3. Penambahan Akun Saat Rollout Kab/Kota Berikutnya

Pola yang sama dipakai untuk 449 kab/kota tersisa:

| Kolom CSV | Isi |
|-----------|-----|
| `email` | dari Google Admin Console (tim Workspace) |
| `name` | `Admin <Nama Kab/Kota>` sesuai `regions.name` |
| `role` | `admin_kabkota` |
| `region_code` | kode level 2, mis. `33.01` |
| `region_name` | nama resmi dari `regions.csv.gz` |
| `org_unit` | org unit Workspace, mis. `/Kokab/Jawa Tengah` |

Pencocokan nama: `regions.csv.gz` memakai nama resmi (`Kabupaten Bandung`, `Kota Bandung`, dst.); email Workspace dinormalkan (huruf kecil, tanpa spasi/tanda baca).

## 4. Seed (`db/seed/users.ts`)

Urutan seed: `regions` → `users` (dari `workspace-accounts.csv`) → tabel lain. Opsional `SEED_SUPERADMIN_EMAIL` tetap didukung untuk lingkungan tanpa daftar Workspace; bila kosong, superadmin diambil dari CSV.

```sql
INSERT INTO users (email, name, role, region_code, is_active)
VALUES ($1, $2, $3, NULLIF($4, ''), TRUE)
ON CONFLICT (email) DO UPDATE
SET name = EXCLUDED.name, role = EXCLUDED.role,
    region_code = EXCLUDED.region_code, is_active = TRUE, updated_at = NOW()
WHERE users.name IS DISTINCT FROM EXCLUDED.name
   OR users.role IS DISTINCT FROM EXCLUDED.role
   OR users.region_code IS DISTINCT FROM EXCLUDED.region_code
   OR users.is_active IS DISTINCT FROM TRUE;
```

- Seed tidak menimpa `is_active = false` yang sengaja dinonaktifkan admin setelah seed pertama? — Aturan: **baris yang sudah ada tidak diaktifkan ulang** oleh seed; `is_active` hanya diset `TRUE` saat insert (`ON CONFLICT` hanya memperbarui `name/role/region_code`). Nonaktifkan akun lewat aplikasi agar tidak hidup lagi saat seed dijalankan ulang.
- Email superadmin di CSV: lihat file (jangan dicetak di dokumen/log). 
- Acceptance: setelah seed, `SELECT role, COUNT(*) FROM users GROUP BY role` → `admin_provinsi 38`, `admin_kabkota 65`, `superadmin 7`; email unik 110; tidak ada `region_code` yang tidak ada di `regions`.

## 5. Sosialisasi 5 Jan 2027 & Checklist Ops

- [ ] Tim Workspace membuat/mengaktifkan 110 akun + memaksa ganti password saat login pertama (kolom spreadsheet `Change Password at Next Sign-In = TRUE` untuk admin wilayah).
- [ ] Seed `users` dijalankan di Neon (production) — setelah PR-1/PR-2 merges.
- [ ] `RESEND_FROM` terverifikasi (domain `jejakcahaya.id`) agar OTP sampai; cek limit Resend.
- [ ] Uji login OTP untuk 1 akun provinsi, 1 akun kab/kota Jabar, 1 akun kab/kota Jatim, 1 superadmin.
- [ ] Akun Workspace yang belum terdaftar di `users` tidak akan menerima OTP (sesuai desain invite-only); jika ada akun baru di luar CSV, tambahkan via seed/undangan sebelum sosialisasi.
