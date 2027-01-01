# ADR-0010 — Field Dinamis per Segmen: Definisi + EAV Bertipe (tanpa ALTER TABLE)

- **Status:** Diterima (1 Januari 2027)
- **Konteks:** Pusat akan terus meminta field tambahan untuk data masjid (brief pimpinan: 12 kelompok data) dan segmen lain. Data sudah akan banyak (320.293 masjid SIMAS); menambah kolom via migrasi setiap permintaan tidak layak. Field juga harus bisa direkap (`SUM`/`COUNT`/`GROUP BY`) dan berlaku ke semua segmen.

## Keputusan
1. **`field_definitions`** menyimpan metadata field yang dibuat admin pusat: `key` stabil, `label`, `field_type` (text, textarea, number, integer, date, boolean, select, multiselect, file, url, email, phone), `is_required`, `is_active`, `applies_to` (default 6 tipe entitas), `options`, `validation`, `group_label`, `sort_order`.
2. **`location_field_values`** menyimpan nilai per `(location_id, field_id)` di kolom bertipe: `value_text`, `value_number`, `value_boolean`, `value_date`, `value_json` (multiselect & file). Index per kolom nilai + GIN untuk JSONB.
3. **Bukan JSONB tunggal per lokasi** dan **bukan `location_attributes`** (tabel lama tetap untuk metadata sistem/impor). Alasan: agregasi lintas field murah dan ter-index.
4. **Perubahan lewat aplikasi, instan:** definisi aktif di-cache dengan tag `field-definitions` dan di-`revalidateTag` saat mutasi. Tidak ada deploy/DDL untuk field baru. Tipe field tidak boleh diubah bila sudah ada nilai; nonaktifkan, bukan hapus.
5. **Kewajiban (wajib/opsional) divalidasi server** saat simpan/verifikasi; field wajib baru tidak membatalkan data lama, hanya menandai "belum lengkap".
6. Statistik & export membaca `location_field_values` dengan query parameterized di `db/queries/fields.ts`; file disimpan di R2 (prefix `fields/`).

## Konsekuensi
- Positif: kebutuhan field baru langsung terpenuhi; rekap & filter konsisten; tidak ada risiko lock/ALTER TABLE pada tabel besar.
- Negatif: query statistik sedikit lebih kompleks (join definisi + pivot untuk export); form dinamis perlu validasi generik; kedisiplinan `key` & tipe wajib dijaga admin pusat. Detail: `docs/dynamic-fields.md`.
