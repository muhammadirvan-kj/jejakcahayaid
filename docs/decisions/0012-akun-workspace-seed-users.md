# ADR-0012 — Akun Google Workspace sebagai Daftar Seed `users` (Login Tetap OTP)

- **Status:** Diterima (1 Januari 2027)
- **Konteks:** Tim lain membuat email Google Workspace `@jejakcahaya.id` untuk seluruh provinsi (38) dan kab/kota pilot (Jawa Barat 27, Jawa Timur 38) + 7 superadmin. Semua wilayah akan memakai email tersebut; aplikasi tetap login dengan OTP via Resend (ADR-0003) dan invite-only.

## Keputusan
1. Spreadsheet pusat dipetakan ke kode Kemendagri `regions` → **`db/seed/data/workspace-accounts.csv`** (110 akun: 38 `admin_provinsi`, 65 `admin_kabkota`, 7 `superadmin`; 0 tidak cocok).
2. Daftar ini menjadi **seed `users`** (email, name, role, region_code, is_active). Tidak ada tabel/kredensial Workspace di DB dan tidak ada login Google/OAuth.
3. Seed idempotent: `ON CONFLICT (email)` memperbarui name/role/region_code; `is_active` tidak diaktifkan ulang otomatis (penonaktifan lewat aplikasi dihormati).
4. Penambahan 449 kab/kota lain mengikuti format CSV yang sama (nama resmi dari `regions.csv.gz`, email dari Google Admin Console).

## Konsekuensi
- Positif: sosialisasi 5 Jan 2027 bisa langsung memakai akun yang sudah dipetakan; tidak ada perubahan autentikasi.
- Negatif: daftar Workspace & `users` bisa tidak sinkron bila akun dibuat/dihapus tanpa memperbarui CSV; perlu proses operasional (checklist di `docs/akun-workspace.md`). Detail: `docs/akun-workspace.md`.
