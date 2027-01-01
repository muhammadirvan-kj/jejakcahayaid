#!/usr/bin/env node
/**
 * Promosi bertahap simas_masjid -> locations + location_field_values.
 * Aman dijalankan berulang kali (idempotent, hanya memproses promotion_status = 'unpromoted').
 *
 * Env:
 *   DATABASE_URL (wajib)
 *   PROMOTE_LIMIT (default: 5000) Maksimal baris dipromosikan per run
 */
import pg from "pg";

const { Pool } = pg;
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("Error: DATABASE_URL wajib diisi.");
  process.exit(1);
}

const PROMOTE_LIMIT = Math.max(1, Number(process.env.PROMOTE_LIMIT || 5000));

async function main() {
  const pool = new Pool({ connectionString: DATABASE_URL, max: 4 });
  const client = await pool.connect();

  try {
    // Load superadmin id for created_by
    const uRes = await client.query(
      `SELECT id FROM users WHERE role = 'superadmin' ORDER BY id ASC LIMIT 1`
    );
    const createdBy = uRes.rows[0]?.id;
    if (!createdBy) throw new Error("Tidak ada user superadmin di tabel users.");

    // Load field_definition ids for mosque fields
    const fdRes = await client.query(
      `SELECT id, key FROM field_definitions WHERE 'mosque' = ANY(applies_to)`
    );
    const fd = new Map(fdRes.rows.map((r) => [r.key, r.id]));

    const todoRes = await client.query(
      `SELECT s.*, r.lat AS kec_lat, r.lng AS kec_lng
       FROM simas_masjid s
       LEFT JOIN regions r ON r.code = s.kec_code
       WHERE s.detail_fetched_at IS NOT NULL
         AND s.promotion_status = 'unpromoted'
       ORDER BY s.detail_fetched_at ASC
       LIMIT $1`,
      [PROMOTE_LIMIT]
    );

    if (todoRes.rows.length === 0) {
      console.log("Tidak ada baris simas_masjid baru untuk dipromosikan.");
      return;
    }

    console.log(`Mempromosikan ${todoRes.rows.length} masjid ke locations...`);
    let promoted = 0;

    for (const s of todoRes.rows) {
      const isExact = s.coord_quality === "ok" && s.lat !== null && s.lng !== null;
      const lat = isExact ? s.lat : s.kec_lat;
      const lng = isExact ? s.lng : s.kec_lng;
      const geoPrecision = isExact ? "exact" : lat !== null && lng !== null ? "kecamatan" : "unknown";
      const regionCode = s.desa_code || s.kec_code;

      await client.query("BEGIN");
      try {
        const locRes = await client.query(
          `INSERT INTO locations (
             region_code, type, name, address, lat, lng, geo_precision,
             status, source, external_ref, phone, email, website,
             year_established, has_photo, created_by
           ) VALUES ($1,'mosque',$2,$3,$4,$5,$6,'pending','kemenag_import',$7,$8,$9,$10,$11,$12,$13)
           ON CONFLICT (type, external_ref) DO UPDATE SET
             lat = EXCLUDED.lat,
             lng = EXCLUDED.lng,
             geo_precision = EXCLUDED.geo_precision,
             phone = COALESCE(EXCLUDED.phone, locations.phone),
             email = COALESCE(EXCLUDED.email, locations.email),
             website = COALESCE(EXCLUDED.website, locations.website),
             updated_at = NOW()
           RETURNING id`,
          [
            regionCode,
            s.name,
            s.address,
            lat,
            lng,
            geoPrecision,
            s.card,
            s.phone,
            s.email,
            s.website,
            s.tahun,
            Boolean(s.image_url),
            createdBy,
          ]
        );
        const locationId = locRes.rows[0].id;

        const upsertText = async (key, val) => {
          const id = fd.get(key);
          if (!id || val === null || val === undefined || String(val).trim() === "") return;
          await client.query(
            `INSERT INTO location_field_values (location_id, field_id, value_text)
             VALUES ($1,$2,$3)
             ON CONFLICT (location_id, field_id) DO UPDATE SET value_text = EXCLUDED.value_text, updated_at = NOW()`,
            [locationId, id, String(val).trim()]
          );
        };
        const upsertInt = async (key, val) => {
          const id = fd.get(key);
          if (!id || val === null || val === undefined) return;
          await client.query(
            `INSERT INTO location_field_values (location_id, field_id, value_number)
             VALUES ($1,$2,$3)
             ON CONFLICT (location_id, field_id) DO UPDATE SET value_number = EXCLUDED.value_number, updated_at = NOW()`,
            [locationId, id, Number(val)]
          );
        };
        const upsertJson = async (key, val) => {
          const id = fd.get(key);
          if (!id || !Array.isArray(val) || val.length === 0) return;
          await client.query(
            `INSERT INTO location_field_values (location_id, field_id, value_json)
             VALUES ($1,$2,$3::jsonb)
             ON CONFLICT (location_id, field_id) DO UPDATE SET value_json = EXCLUDED.value_json, updated_at = NOW()`,
            [locationId, id, JSON.stringify(val)]
          );
        };

        await upsertText("typologi_masjid", s.typologi);
        await upsertText("nomor_registrasi_simas", s.card_new);
        await upsertText("status_tanah", s.tanah_name);
        await upsertInt("jumlah_pengurus", s.pengurus);
        await upsertInt("jumlah_imam", s.imam);
        await upsertInt("jumlah_khatib", s.khatib);
        await upsertInt("jumlah_muazin", s.muazin);
        await upsertInt("jumlah_remaja", s.remaja);
        await upsertJson("fasilitas", s.fasilitas);
        await upsertJson("kegiatan", s.kegiatan);

        await client.query(
          `UPDATE simas_masjid SET promotion_status = 'promoted', location_id = $2, updated_at = NOW() WHERE card = $1`,
          [s.card, locationId]
        );
        await client.query("COMMIT");
        promoted++;
      } catch (err) {
        await client.query("ROLLBACK");
        console.error(`Gagal promosi ${s.card}:`, err.message);
      }
    }

    console.log(`Promosi selesai: ${promoted}/${todoRes.rows.length} masjid.`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
