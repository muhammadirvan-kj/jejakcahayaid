-- 0006_status_tanah_dropdown.sql
-- Ubah field dinamis status_tanah menjadi dropdown (select) dengan opsi standar

UPDATE field_definitions
SET
  field_type = 'select',
  options = '[
    "Wakaf (Bersertifikat / AIW)",
    "Wakaf (Belum Bersertifikat)",
    "SHM / Hak Milik",
    "HGB / Hak Guna Bangunan",
    "Girik / Letter C / Adat",
    "Tanah Kas Desa / Pemda",
    "Fasum / Fasos Perumahan",
    "Pinjam Pakai / Sewa",
    "Lainnya"
  ]'::jsonb,
  updated_at = NOW()
WHERE key = 'status_tanah';
