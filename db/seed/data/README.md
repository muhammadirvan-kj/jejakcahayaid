# Data Seed Wilayah

Data master wilayah Indonesia untuk tabel `regions` — **satu sumber kode** untuk seluruh `region_code` aplikasi (users, locations, photos) dan pemetaan dataset masjid SIMAS.

| File | Isi |
|------|-----|
| `regions.csv.gz` | 91.599 baris: 38 provinsi, 514 kabupaten/kota, 7.285 kecamatan, 83.762 desa/kelurahan |
| `simas-region-aliases.csv` | Alias ejaan nama wilayah SIMAS → kode Kemendagri (6 entri; sisanya tercakup normalisasi) |
| `manifest.json` | Jumlah baris, SHA-256 file, sumber, tanggal build |
| `workspace-accounts.csv` | 110 akun Google Workspace `@jejakcahaya.id`: 38 `admin_provinsi` (semua provinsi), 65 `admin_kabkota` (27 Jawa Barat + 38 Jawa Timur), 7 `superadmin` — dipetakan ke kode Kemendagri; sumber: spreadsheet pusat 1 Jan 2027; detail `docs/akun-workspace.md` |
| `../../../scripts/regions/build-dataset.mjs` | Generator deterministik (unduh sumber → jalankan → commit hasil) |

## Format `regions.csv` (kolom)

```
code,parent_code,name,level,type,lat,lng,population
11,,Aceh,1,provinsi,5.5705470,95.3408085,5623479
11.01,11,Kabupaten Aceh Selatan,2,kabupaten,3.2548016,97.1741123,239629
34.04.15,34.04,Turi,3,kecamatan,,,
34.04.15.2001,34.04.15,Bangunkerto,4,desa,,,
```

- `code`: kode Kemendagri bertitik (`11`, `11.01`, `11.01.01`, `11.01.01.2001`).
- `parent_code`: kosong hanya untuk level 1; selalu prefix dari `code`.
- `type`: `provinsi` | `kabupaten` | `kota` | `kecamatan` | `desa` | `kelurahan` (level 4 digit segmen pertama `1` = kelurahan, `2` = desa).
- `lat`, `lng`, `population`: tersedia untuk level 1–2 (centroid & jumlah penduduk); kosong untuk level 3–4.

## Sumber & Lisensi

- **Sumber:** [cahyadsn/wilayah](https://github.com/cahyadsn/wilayah) — `db/wilayah.sql` dan `db/wilayah_level_1_2.sql`, lisensi **MIT**.
- **Acuan:** Kepmendagri No. 300.2.2-2430 Tahun 2025 (Kode dan Data Wilayah Administrasi Pemerintahan).
- Sumber mentah tidak di-commit; hanya hasil olahan (`regions.csv.gz`, ~820 KB).

## Membangun ulang

```bash
curl -L -o /tmp/wilayah.sql https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql
curl -L -o /tmp/wilayah_level_1_2.sql https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah_level_1_2.sql
node scripts/regions/build-dataset.mjs --wilayah /tmp/wilayah.sql --level12 /tmp/wilayah_level_1_2.sql --out db/seed/data
```

Script memvalidasi: setiap `parent_code` ada, prefix kode konsisten, dan jumlah baris per level.

## Pemakaian saat Seed (`npm run db:seed`)

`db/seed/regions.ts` membaca gzip CSV ini secara streaming, lalu batch `INSERT INTO regions (code, parent_code, name, level, type, lat, lng, population) ... ON CONFLICT (code) DO UPDATE SET ...` (5.000 baris per batch). Idempotent — aman diulang.
