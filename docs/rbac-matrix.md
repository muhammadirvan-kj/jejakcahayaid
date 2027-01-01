# RBAC Matrix — Jejak Cahaya (SPSN)

Sumber otorisasi: `lib/permissions.ts` (satu-satunya sumber aturan role/scope, dipakai server, `proxy.ts`, dan UI). Dokumen ini menurunkan matriks akses halaman & endpoint dari `docs/prd.md` §6 dan `docs/api-contract.md`.

## 1. Role

| Role | Cakupan data | Keterangan |
|------|--------------|-----------|
| `superadmin` | Nasional | Akses penuh termasuk hapus permanen & konfigurasi sistem |
| `admin_nasional` | Nasional | Semua kecuali hapus permanen |
| `admin_provinsi` | 1 provinsi (`users.region_code` level 1) | Hanya data dalam provinsinya + turunan |
| `admin_kabkota` | 1 kab/kota (`users.region_code` level 2) | Hanya data dalam kab/kotanya + turunan |
| `kontributor` | Wilayah tugas (`users.region_code`, biasanya kecamatan/desa) | Tambah & edit lokasi (miliknya), tanpa verifikasi/AI BI/export |
| `viewer` | Nasional (read-only) | Peta & direktori saja |

**Aturan scope wilayah:** `user.region_code = null` untuk role nasional (tanpa batas). Untuk role lain: `target.region_code = user.region_code OR target.region_code LIKE user.region_code || '.%'`. Untuk `kontributor` edit/hapus foto: hanya lokasi dengan `created_by = user.id`.

## 2. Matriks Aksi (ringkas, sesuai PRD §6.2)

| Aksi | superadmin | admin_nasional | admin_provinsi | admin_kabkota | kontributor | viewer |
|------|:---------:|:--------------:|:--------------:|:-------------:|:-----------:|:------:|
| Lihat peta semua wilayah | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ✅ | ✅ |
| Lihat direktori & detail | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ✅ | ✅ |
| Lihat data pending/rejected | ✅ | ✅ | ✅ (scope) | ✅ (scope) | miliknya | ❌ |
| Tambah lokasi | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Edit lokasi | ✅ | ✅ | ✅ (scope) | ✅ (scope) | miliknya, status pending/needs_revision | ❌ |
| Verifikasi lokasi | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| Hapus permanen lokasi | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Upload/hapus foto | ✅ | ✅ | ✅ (scope) | ✅ (scope) | miliknya | ❌ |
| AI BI | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Dashboard agregat | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| Deep-dive wilayah | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| Export data | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| Import bulk | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Kelola pengguna | ✅ | ✅ | ✅ (bawahannya, scope) | ✅ (bawahannya, scope) | ❌ | ❌ |
| Log aktivitas | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| Lihat definisi field dinamis aktif | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Kelola definisi field dinamis (buat/ubah/nonaktifkan) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Hapus permanen definisi field (tanpa nilai) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Isi nilai field dinamis pada lokasi | ✅ | ✅ | ✅ (scope) | ✅ (scope) | miliknya | ❌ |
| Rekap/statistik & export field dinamis | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| Kelola periode, objective, key result, target & breakdown OKR | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Isi progress OKR | ✅ (semua) | ✅ (semua) | ✅ (hanya provinsinya, level provinsi) | ✅ (hanya kab/kotanya, level kabkota) | ❌ | ❌ |
| Lihat leaderboard OKR (provinsi & kab/kota) | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Refresh leaderboard OKR | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Export OKR | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |

## 3. Matriks Halaman (UI + akses langsung via URL)

Semua halaman terautentikasi berada di route group `(app)`; `proxy.ts` redirect ke `/login` bila tanpa sesi valid, dan server component memvalidasi role (redirect `403`/halaman pertama yang diizinkan bila melanggar).

| Rute | superadmin | admin_nasional | admin_provinsi | admin_kabkota | kontributor | viewer |
|------|:---------:|:--------------:|:--------------:|:-------------:|:-----------:|:------:|
| `/login` | tamu | tamu | tamu | tamu | tamu | tamu |
| `/peta/{type}` (6 tipe) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/deep-dive/nasional` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `/deep-dive/provinsi` | ✅ | ✅ | ✅ (hanya provinsinya) | ❌ | ❌ | ❌ |
| `/deep-dive/kabkota` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/deep-dive/kecamatan` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/deep-dive/desa` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/direktori/{type}` (6 tipe) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/kontribusi/tambah` | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `/kontribusi/edit` (direktori mode edit) | ✅ | ✅ | ✅ | ✅ | ✅ (miliknya) | ❌ |
| `/kontribusi/antrian` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/ai-bi/tanya` | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `/analitik/agregat` | ✅ | ✅ | ❌* | ❌* | ❌ | ❌ |
| `/analitik/wilayah` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/analitik/trend` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/analitik/export` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/pengguna/daftar` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/pengguna/undang` | ✅ | ✅ | ✅ (bawahannya) | ✅ (bawahannya) | ❌ | ❌ |
| `/pengguna/log` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/pengaturan/profil` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/pengaturan/notifikasi` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/pengaturan/sistem` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `/pengaturan/field-dinamis` (kelola definisi field) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `/okr` (ringkasan OKR wilayah sendiri) | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/okr/kelola` (periode, objective, KR, breakdown) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `/okr/progress` (isi capaian) | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |
| `/okr/leaderboard` | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `/okr/export` | ✅ | ✅ | ✅ (scope) | ✅ (scope) | ❌ | ❌ |

\* Di prototype, `Dashboard Agregat` hanya untuk level nasional; admin wilayah memakai `Statistik Wilayah` (scope-nya). Bila admin wilayah membuka `/analitik/agregat` → redirect ke `/analitik/wilayah`.

**Default redirect setelah login / akses terlarang:** cari halaman pertama yang diizinkan dengan urutan: `/peta/masjid` (semua role), lalu `/direktori/masjid`. Role yang dilarang mengakses halaman → redirect ke `/peta/masjid` (prototype: viewer → peta, kontributor → tambah, admin wilayah → deep-dive/wilayah).

**Route handler non-halaman:** `proxy.ts` tidak memblokir `/api/*` selain memastikan cookie ada untuk endpoint non-publik; otorisasi penuh (role + scope) dilakukan di tiap route handler via `requireUser`, `requireRole`, `assertRegionScope`.

## 4. Aturan Kelola Pengguna (hierarki)

| Aktor | Boleh membuat/mengubah role | Scope wilayah yang boleh diberikan |
|-------|-----------------------------|-------------------------------------|
| `superadmin` | Semua role | Semua wilayah |
| `admin_nasional` | Semua kecuali `superadmin` | Semua wilayah |
| `admin_provinsi` | `admin_kabkota`, `kontributor`, `viewer` | Hanya di dalam provinsinya |
| `admin_kabkota` | `kontributor`, `viewer` | Hanya di dalam kab/kotanya |
| lainnya | – | – |

- Tidak boleh mengubah/menonaktifkan akun dengan level ≥ level sendiri (kecuali `superadmin`).
- Nonaktifkan akun (`isActive=false`) langsung membatalkan sesi aktif (lookup sesi mengecek `users.is_active`).
- Email unik (lowercase). Semua undangan/invite tercatat di `activity_logs`.

## 5. Aturan Verifikasi

- Verifikator: `admin_kabkota` ke atas, hanya lokasi dalam scope-nya.
- `kontributor` tidak boleh memverifikasi lokasi sendiri (tidak punya akses endpoint verify).
- `needs_revision` / `rejected` wajib `note`; status `verified` mengisi `verified_by` & `verified_at`.
- `superadmin` dapat mengoreksi lokasi `verified` → `rejected`/`needs_revision`.

## 6. Catatan Implementasi

- `lib/permissions.ts` mengekspor: `ROLE_LEVEL`, `can(role, action)`, `menuForRole(role)`, `canAccessPath(role, path)`, `canManageUser(actor, target)`, `canAssignRole(actorRole, targetRole)`, `scopeFilter(user)` (mengembalikan `{ national: boolean, regionCode: string | null }`), `isWithinScope(user, regionCode)`.
- UI memakai `menuForRole(role)` untuk menyaring Sidebar (perilaku sama dengan prototype: `Sidebar.tsx`) dan `allowedActions` dari API untuk tombol aksi.
- **Server tetap sumber kebenaran**: setiap route handler memanggil helper di atas; menyembunyikan menu/tombol bukan kontrol keamanan.
- Test RBAC wajib ada untuk setiap pasangan role × endpoint (lihat `docs/testing-qa.md` §4).
- **Field dinamis:** definisi field hanya dikelola `superadmin`/`admin_nasional`; semua role boleh membaca definisi aktif (untuk form); mengisi nilai field mengikuti aturan edit lokasi (kontributor hanya miliknya, admin wilayah dalam scope). Rekap/statistik mengikuti `scopeFilter(user)`. Lihat `docs/dynamic-fields.md` §6.
- **OKR:** definisi/target hanya pusat. `admin_provinsi` hanya boleh `PUT /api/okr/progress` dengan `region_code` = provinsinya untuk KR level `provinsi`; `admin_kabkota` hanya `region_code` = kab/kotanya untuk KR level `kabkota`. Leaderboard boleh dilihat semua admin wilayah (agregat); halaman detail progress tetap ter-scope. Lihat `docs/okr.md` §8.
