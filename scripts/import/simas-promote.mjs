#!/usr/bin/env node
/**
 * Promosi bertahap simas_masjid -> locations + location_field_values (bulk chunked).
 * Aman dijalankan berulang kali (idempotent, hanya memproses promotion_status = 'unpromoted').
 *
 * Env:
 *   DATABASE_URL  (wajib)
 *   PROMOTE_LIMIT (default: 400000) Maksimal baris dipromosikan per run
 *   CHUNK_SIZE    (default: 250) Jumlah baris per batch transaksi SQL
 */
import pg from "pg";

const { Pool } = pg;
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("Error: DATABASE_URL wajib diisi.");
  process.exit(1);
}

const PROMOTE_LIMIT = Math.max(1, Number(process.env.PROMOTE_LIMIT || 400000));
const CHUNK_SIZE = Math.max(50, Math.min(1000, Number(process.env.CHUNK_SIZE || 250)));

async function main() {
  const pool = new Pool({ connectionString: DATABASE_URL, max: 4 });
  const client = await pool.connect();

  try {
    const uRes = await client.query(
      `SELECT id FROM users WHERE role = 'superadmin' ORDER BY id ASC LIMIT 1`
    );
    const createdBy = uRes.rows[0]?.id;
    if (!createdBy) throw new Error("Tidak ada user superadmin di tabel users.");

    const fdRes = await client.query(
      `SELECT id, key FROM field_definitions WHERE 'mosque' = ANY(applies_to)`
    );
    const fd = new Map(fdRes.rows.map((r) => [r.key, r.id]));

    let totalPromoted = 0;
    const started = Date.now();

    while (totalPromoted < PROMOTE_LIMIT) {
      const fetchLimit = Math.min(CHUNK_SIZE, PROMOTE_LIMIT - totalPromoted);
      const todoRes = await client.query(
        `SELECT s.*, r.lat AS kec_lat, r.lng AS kec_lng
         FROM simas_masjid s
         LEFT JOIN regions r ON r.code = s.kec_code
         WHERE s.detail_fetched_at IS NOT NULL
           AND s.promotion_status = 'unpromoted'
         ORDER BY s.detail_fetched_at ASC
         LIMIT $1`,
        [fetchLimit]
      );

      if (todoRes.rows.length === 0) break;

      const rows = todoRes.rows;
      const regionCodes = [];
      const names = [];
      const addresses = [];
      const lats = [];
      const lngs = [];
      const geoPrecisions = [];
      const externalRefs = [];
      const phones = [];
      const emails = [];
      const websites = [];
      const years = [];
      const hasPhotos = [];

      for (const s of rows) {
        const isExact = s.coord_quality === "ok" && s.lat !== null && s.lng !== null;
        const lat = isExact ? s.lat : s.kec_lat;
        const lng = isExact ? s.lng : s.kec_lng;
        const geoPrecision = isExact ? "exact" : lat !== null && lng !== null ? "kecamatan" : "unknown";
        regionCodes.push(s.desa_code || s.kec_code);
        names.push(s.name);
        addresses.push(s.address);
        lats.push(lat);
        lngs.push(lng);
        geoPrecisions.push(geoPrecision);
        externalRefs.push(s.card);
        phones.push(s.phone);
        emails.push(s.email);
        websites.push(s.website);
        years.push(s.tahun);
        hasPhotos.push(Boolean(s.image_url));
      }

      await client.query("BEGIN");
      try {
        const locRes = await client.query(
          `INSERT INTO locations (
             region_code, type, name, address, lat, lng, geo_precision,
             status, source, external_ref, phone, email, website,
             year_established, has_photo, created_by
           )
           SELECT
             u.region_code, 'mosque', u.name, u.address, u.lat, u.lng, u.geo_precision,
             'pending', 'kemenag_import', u.external_ref, u.phone, u.email, u.website,
             u.year_established, u.has_photo, $13
           FROM unnest(
             $1::text[], $2::text[], $3::text[], $4::double precision[], $5::double precision[],
             $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::int[], $12::boolean[]
           ) AS u(
             region_code, name, address, lat, lng, geo_precision,
             external_ref, phone, email, website, year_established, has_photo
           )
           ON CONFLICT (type, external_ref) DO UPDATE SET
             lat = EXCLUDED.lat,
             lng = EXCLUDED.lng,
             geo_precision = EXCLUDED.geo_precision,
             phone = COALESCE(EXCLUDED.phone, locations.phone),
             email = COALESCE(EXCLUDED.email, locations.email),
             website = COALESCE(EXCLUDED.website, locations.website),
             updated_at = NOW()
           RETURNING id, external_ref`,
          [
            regionCodes,
            names,
            addresses,
            lats,
            lngs,
            geoPrecisions,
            externalRefs,
            phones,
            emails,
            websites,
            years,
            hasPhotos,
            createdBy,
          ]
        );

        const locIdByCard = new Map(locRes.rows.map((r) => [r.external_ref, r.id]));

        // Prepare bulk location_field_values
        const fvLocIds = [];
        const fvFieldIds = [];
        const fvTexts = [];
        const fvNums = [];
        const fvJsons = [];

        const pushText = (locId, key, val) => {
          const fid = fd.get(key);
          if (!fid || val === null || val === undefined || String(val).trim() === "") return;
          fvLocIds.push(locId);
          fvFieldIds.push(fid);
          fvTexts.push(String(val).trim());
          fvNums.push(null);
          fvJsons.push(null);
        };
        const pushInt = (locId, key, val) => {
          const fid = fd.get(key);
          if (!fid || val === null || val === undefined) return;
          fvLocIds.push(locId);
          fvFieldIds.push(fid);
          fvTexts.push(null);
          fvNums.push(Number(val));
          fvJsons.push(null);
        };
        const pushJson = (locId, key, val) => {
          const fid = fd.get(key);
          if (!fid || !Array.isArray(val) || val.length === 0) return;
          fvLocIds.push(locId);
          fvFieldIds.push(fid);
          fvTexts.push(null);
          fvNums.push(null);
          fvJsons.push(JSON.stringify(val));
        };

        const promotedCards = [];
        const promotedLocIds = [];

        for (const s of rows) {
          const locId = locIdByCard.get(s.card);
          if (!locId) continue;
          promotedCards.push(s.card);
          promotedLocIds.push(locId);

          pushText(locId, "typologi_masjid", s.typologi);
          pushText(locId, "nomor_registrasi_simas", s.card_new);
          pushText(locId, "status_tanah", s.tanah_name);
          pushInt(locId, "jumlah_pengurus", s.pengurus);
          pushInt(locId, "jumlah_imam", s.imam);
          pushInt(locId, "jumlah_khatib", s.khatib);
          pushInt(locId, "jumlah_muazin", s.muazin);
          pushInt(locId, "jumlah_remaja", s.remaja);
          pushJson(locId, "fasilitas", s.fasilitas);
          pushJson(locId, "kegiatan", s.kegiatan);
        }

        if (fvLocIds.length > 0) {
          await client.query(
            `INSERT INTO location_field_values (location_id, field_id, value_text, value_number, value_json)
             SELECT u.location_id, u.field_id, u.value_text, u.value_number, u.value_json
             FROM unnest($1::bigint[], $2::int[], $3::text[], $4::numeric[], $5::jsonb[])
               AS u(location_id, field_id, value_text, value_number, value_json)
             ON CONFLICT (location_id, field_id) DO UPDATE SET
               value_text = COALESCE(EXCLUDED.value_text, location_field_values.value_text),
               value_number = COALESCE(EXCLUDED.value_number, location_field_values.value_number),
               value_json = COALESCE(EXCLUDED.value_json, location_field_values.value_json),
               updated_at = NOW()`,
            [fvLocIds, fvFieldIds, fvTexts, fvNums, fvJsons]
          );
        }

        if (promotedCards.length > 0) {
          await client.query(
            `UPDATE simas_masjid AS s
             SET promotion_status = 'promoted', location_id = v.location_id, updated_at = NOW()
             FROM unnest($1::text[], $2::bigint[]) AS v(card, location_id)
             WHERE s.card = v.card`,
            [promotedCards, promotedLocIds]
          );
        }

        await client.query("COMMIT");
        totalPromoted += promotedCards.length;
        if (totalPromoted % 2500 === 0 || rows.length < fetchLimit) {
          const sec = ((Date.now() - started) / 1000).toFixed(1);
          console.log(`Promosi progres: ${totalPromoted} masjid (${sec}s)`);
        }
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    const totalSec = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`Promosi selesai: ${totalPromoted} masjid dalam ${totalSec}s.`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
