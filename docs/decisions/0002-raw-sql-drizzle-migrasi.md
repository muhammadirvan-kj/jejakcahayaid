# ADR-0002 — Raw SQL di `db/queries`, Drizzle Hanya Migrasi & Seed

- **Status:** Diterima
- **Konteks:** Aplikasi high-traffic dengan query spasial/agregasi yang perlu dikontrol penuh (bbox + index parsial, MV, `UNNEST` batch). ORM query builder menambah abstraksi dan risiko N+1.

## Keputusan
- Semua SQL runtime ditulis **raw** dengan tagged template `sql` dari `@neondatabase/serverless` (parameterized) di `db/queries/*.ts`; route handler tipis `app/api/{model}/route.ts` memanggil `db/services/*`.
- **Drizzle hanya** untuk definisi skema (`db/schema.ts`), generate migrasi (`drizzle-kit generate`), dan seed idempotent; `drizzle-orm` tidak diimpor di `app/`, `components/`, `lib/`. Ditegakkan ESLint `no-restricted-imports`.
- Migrasi forward-only; dilarang `drizzle-kit push` ke production; migrasi tidak dijalankan otomatis saat build.

## Konsekuensi
- Positif: performa & `EXPLAIN` terkendali, query kompleks (MV, keyset, spatial) langsung terlihat.
- Negatif: keamanan bergantung pada disiplin parameterized query (tidak boleh interpolasi string); perubahan skema harus disiplin lewat file migrasi.
