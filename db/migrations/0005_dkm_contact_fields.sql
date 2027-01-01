-- Migration: 0005_dkm_contact_fields.sql
-- Menambahkan field dinamis Nama Pengurus / Ketua DKM dan Nomor Kontak / WA DKM pada segmen masjid.

INSERT INTO field_definitions (
  key,
  label,
  description,
  field_type,
  is_required,
  is_active,
  applies_to,
  group_label,
  sort_order
)
VALUES
  (
    'nama_kontak_dkm',
    'Nama Pengurus / Ketua DKM',
    'Nama lengkap Ketua DKM atau pengurus masjid yang bisa dihubungi',
    'text',
    false,
    true,
    ARRAY['mosque']::text[],
    'Kontak DKM & Pengurus',
    5
  ),
  (
    'nomor_kontak_dkm',
    'Nomor Kontak / WA DKM',
    'Nomor telepon atau WhatsApp aktif DKM / pengurus masjid',
    'text',
    false,
    true,
    ARRAY['mosque']::text[],
    'Kontak DKM & Pengurus',
    6
  )
ON CONFLICT (key) DO UPDATE SET
  label = EXCLUDED.label,
  description = EXCLUDED.description,
  is_active = true,
  group_label = EXCLUDED.group_label,
  sort_order = EXCLUDED.sort_order;
