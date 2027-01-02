#!/usr/bin/env node
/**
 * Impor streaming SIMAS Mushalla (hemat storage, resumable, idempotent).
 * Tidak memakai staging besar: daftar (36/halaman) -> detail -> upsert langsung
 * ke `locations` (type='mosque', source='kemenag_import', external_ref=card 02.*)
 * + `location_field_values` (hanya typologi_masjid & status_tanah; tanpa
 * fasilitas/kegiatan/nomor registrasi) lalu halaman ditandai selesai.
 *
 * Sumber:
 *   GET https://simas.kemenag.go.id/api/simas/wilayah/profil/mushalla?perPage=36&page=N
 *   GET https://simas.kemenag.go.id/api/simas/wilayah/profil/mushalla/{card}
 *
 * Env:
 *   DATABASE_URL   (wajib)
 *   SHARD_TOTAL    (default 10) jumlah shard paralel
 *   SHARD_INDEX    (default 0)  indeks shard 0..SHARD_TOTAL-1
 *   CONCURRENCY    (default 8)  worker detail per runner
 *   RATE_PER_SEC   (default 4.5) batas request global per runner
 *   MAX_MINUTES    (default 220) berhenti aman sebelum timeout Actions
 *   FETCH_TIMEOUT  (default 20000) ms
 *   RETRY_BATCH    (default 500) maksimal retry detail per run
 */

import pg from "pg";

const { Pool } = pg;

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("Error: DATABASE_URL wajib diisi.");
  process.exit(1);
}

const SHARD_TOTAL = Math.max(1, Number(process.env.SHARD_TOTAL || 10));
const SHARD_INDEX = Math.max(0, Math.min(SHARD_TOTAL - 1, Number(process.env.SHARD_INDEX || 0)));
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY || 8));
const RATE_PER_SEC = Math.max(0.5, Number(process.env.RATE_PER_SEC || 4.5));
const MAX_MINUTES = Math.max(1, Number(process.env.MAX_MINUTES || 220));
const FETCH_TIMEOUT = Math.max(3000, Number(process.env.FETCH_TIMEOUT || 20000));
const RETRY_BATCH = Math.max(0, Number(process.env.RETRY_BATCH || 500));

const API_BASE = "https://simas.kemenag.go.id/api/simas/wilayah/profil/mushalla";
const PAGE_SIZE = 36;
const MIN_INTERVAL_MS = Math.ceil(1000 / RATE_PER_SEC);
const DEADLINE_MS = Date.now() + MAX_MINUTES * 60 * 1000;
const FALLBACK_TIPOLOGI = "Mushalla Lainnya / Belum Ditentukan";

let stopRequested = false;
process.on("SIGTERM", () => {
  console.log("SIGTERM diterima, menyelesaikan halaman aktif...");
  stopRequested = true;
});
process.on("SIGINT", () => {
  console.log("SIGINT diterima, menyelesaikan halaman aktif...");
  stopRequested = true;
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let nextSlot = Date.now();
async function waitRateSlot() {
  const now = Date.now();
  const scheduled = Math.max(now, nextSlot);
  nextSlot = scheduled + MIN_INTERVAL_MS;
  const wait = scheduled - now;
  if (wait > 0) await sleep(wait);
}

function trunc(val, max) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s ? s.slice(0, max) : null;
}

function toCoord(val) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number.parseFloat(String(val).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function classifyCoord(lat, lng) {
  if (lat === null || lng === null) return "missing";
  if (lat === 0 && lng === 0) return "out_of_bounds";
  if (lat >= -11.5 && lat <= 6.5 && lng >= 94.5 && lng <= 141.5) return "ok";
  return "out_of_bounds";
}

function canonicalTipologi(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.includes("pendidikan")) return "Mushalla Pendidikan";
  if (s.includes("perkantoran") || s.includes("kantor")) return "Mushalla Perkantoran";
  if (s.includes("perumahan")) return "Mushalla Perumahan";
  if (s.includes("publik") || s.includes("tempat umum")) return "Mushalla di Tempat Publik";
  return FALLBACK_TIPOLOGI;
}

function norm(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function stripPrefixes(s, prefixes) {
  for (const p of prefixes) {
    if (s.startsWith(p + " ")) return s.slice(p.length + 1).trim();
  }
  return s;
}

const KAB_PREFIXES = ["kabupaten", "kab", "kota", "kotamadya", "kodya"];
const KEC_PREFIXES = ["kecamatan", "kec", "distrik"];
const PROV_PREFIXES = ["provinsi", "prov"];

function nameVariants(raw, kind) {
  const base = norm(raw);
  if (!base) return [];
  const stripped = stripPrefixes(base, kind === "kab" ? KAB_PREFIXES : kind === "kec" ? KEC_PREFIXES : PROV_PREFIXES);
  return stripped && stripped !== base ? [base, stripped] : [base];
}

async function fetchJson(url, timeoutMs = FETCH_TIMEOUT) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    await waitRateSlot();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json", "User-Agent": "jejakcahayaid-enrich/1.0" },
      });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`);
        const retryAfter = Number(res.headers.get("retry-after") || 0);
        await sleep(Math.max(retryAfter * 1000, 1500 * attempt));
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < 3) await sleep(1000 * attempt);
    }
  }
  throw lastErr;
}

async function fetchList(page) {
  const url = `${API_BASE}?perPage=${PAGE_SIZE}&page=${page}`;
  const json = await fetchJson(url);
  return { rows: Array.isArray(json?.data) ? json.data : [], meta: json?.meta || {} };
}

async function fetchDetail(card) {
  const url = `${API_BASE}/${encodeURIComponent(card)}`;
  const json = await fetchJson(url);
  return json?.data ?? json;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let idx = 0;
  async function worker() {
    while (!stopRequested && Date.now() < DEADLINE_MS) {
      const i = idx++;
      if (i >= items.length) break;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

/* ---------- Peta wilayah (dari simas_region_targets + regions) ---------- */
function buildRegionMatcher(targetRows, regionRows) {
  const map3 = new Map();
  const map2 = new Map();
  const provMap = new Map();
  const kabMap = new Map();
  const add2 = (key, val) => {
    if (!map2.has(key)) map2.set(key, val);
    else if (map2.get(key) && map2.get(key).kec_code !== val.kec_code) map2.set(key, null);
  };

  for (const t of targetRows) {
    const val = { kec_code: t.kec_code, kab_code: t.kab_code, prov_code: t.prov_code };
    const pv = nameVariants(t.provinsi_raw, "prov");
    const kv = nameVariants(t.kabupaten_raw, "kab");
    const dv = nameVariants(t.kecamatan_raw, "kec");
    for (const p of pv) for (const k of kv) for (const d of dv) {
      map3.set(`${p}|${k}|${d}`, val);
      add2(`${k}|${d}`, val);
    }
  }

  // Fallback: regions Kemendagri (level 1-3) bila nama SIMAS tidak ada di targets.
  const regionsByCode = new Map(regionRows.map((r) => [r.code, r]));
  const provs = new Map();
  const kabs = new Map();
  for (const r of regionRows) {
    if (r.level === 1) provs.set(r.code, r);
    else if (r.level === 2) kabs.set(r.code, r);
  }
  const provNameV = new Map();
  for (const r of provs.values()) {
    for (const v of nameVariants(r.name, "prov")) {
      provNameV.set(v, r.code);
      if (!provMap.has(v)) provMap.set(v, r.code);
    }
  }
  const kabByNorm = new Map();
  for (const r of kabs.values()) {
    for (const v of nameVariants(r.name, "kab")) {
      if (!kabByNorm.has(v)) kabByNorm.set(v, []);
      kabByNorm.get(v).push(r.code);
    }
  }
  for (const r of regionRows) {
    if (r.level !== 3) continue;
    const kab = kabs.get(r.parent_code);
    const prov = kab ? provs.get(kab.parent_code) : null;
    if (!kab || !prov) continue;
    const val = { kec_code: r.code, kab_code: kab.code, prov_code: prov.code };
    const pv = nameVariants(prov.name, "prov");
    const kv = nameVariants(kab.name, "kab");
    const dv = nameVariants(r.name, "kec");
    for (const p of pv) for (const k of kv) for (const d of dv) {
      const key3 = `${p}|${k}|${d}`;
      if (!map3.has(key3)) map3.set(key3, val);
      const key2 = `${k}|${d}`;
      if (!map2.has(key2)) map2.set(key2, val);
    }
    for (const v of dv) {
      const existing = kabByNorm.get(v);
      if (!existing) kabByNorm.set(v, [r.code]);
      else if (!existing.includes(r.code)) existing.push(r.code);
    }
  }

  function match(provName, kabName, kecName) {
    const pv = nameVariants(provName, "prov");
    const kv = nameVariants(kabName, "kab");
    const dv = nameVariants(kecName, "kec");
    for (const p of pv) for (const k of kv) for (const d of dv) {
      const hit = map3.get(`${p}|${k}|${d}`);
      if (hit) return hit;
    }
    for (const k of kv) for (const d of dv) {
      const hit = map2.get(`${k}|${d}`);
      if (hit) return hit;
    }
    // Fallback terakhir: cocokkan nama kecamatan unik lintas kab (hanya jika tunggal)
    for (const d of dv) {
      const hit = kabByNorm.get(d);
      if (hit && hit.length === 1) {
        const code = hit[0];
        const parts = code.split(".");
        if (parts.length >= 3) {
          const provCode = parts[0].padStart(2, "0");
          const kabCode = `${parts[0]}.${parts[1]}`;
          const region = regionsByCode.get(code);
          if (region) return { kec_code: code, kab_code: kabCode, prov_code: provCode };
        }
      }
    }
    // Fallback paling akhir: provinsi saja
    for (const p of pv) {
      const code = provNameV.get(p);
      if (code) return { kec_code: code, kab_code: code, prov_code: code, only_prov: true };
    }
    return null;
  }

  // centroid: kecamatan -> kabupaten -> provinsi
  function centroid(region) {
    if (!region) return { lat: null, lng: null };
    const tryCodes = [region.kec_code, region.kab_code, region.prov_code];
    for (const code of tryCodes) {
      const r = regionsByCode.get(code);
      if (r && r.lat !== null && r.lat !== undefined && r.lng !== null && r.lng !== undefined) {
        return { lat: Number(r.lat), lng: Number(r.lng) };
      }
    }
    return { lat: null, lng: null };
  }

  return { match, centroid };
}

/* ---------- Retry detail yang gagal ---------- */
async function processRetries(pool, client, ctx) {
  if (RETRY_BATCH <= 0) return { ok: 0, err: 0 };
  const { rows } = await client.query(
    `SELECT card FROM simas_mushalla_retry
     WHERE next_retry_at <= NOW()
       AND mod(abs(hashtext(card)), $1) = $2
     ORDER BY next_retry_at ASC
     LIMIT $3`,
    [SHARD_TOTAL, SHARD_INDEX, RETRY_BATCH]
  );
  if (rows.length === 0) return { ok: 0, err: 0 };
  console.log(`[shard ${SHARD_INDEX + 1}/${SHARD_TOTAL}] Retry detail: ${rows.length} kartu`);

  let ok = 0;
  let err = 0;
  const results = await mapLimit(rows, CONCURRENCY, async ({ card }) => {
    try {
      const d = await fetchDetail(card);
      return { card, d };
    } catch (e) {
      return { card, d: null, error: trunc(e?.message || String(e), 300) };
    }
  });

  for (const r of results) {
    if (!r) continue;
    if (!r.d) {
      err++;
      await client.query(
        `UPDATE simas_mushalla_retry
         SET attempts = attempts + 1,
             last_error = $2,
             next_retry_at = NOW() + make_interval(mins => LEAST(attempts, 24) * 5),
             updated_at = NOW()
         WHERE card = $1`,
        [r.card, r.error || "unknown error"]
      );
      continue;
    }
    try {
      const d = r.d;
      const lat0 = toCoord(d?.lat ?? d?.latitude);
      const lng0 = toCoord(d?.lng ?? d?.longitude);
      const quality = classifyCoord(lat0, lng0);
      const isExact = quality === "ok";
      const tipologi = canonicalTipologi(d?.tipologi_name ?? d?.tipologi);
      const tanah = trunc(d?.tanah_name, 80);

      const upd = await client.query(
        `UPDATE locations SET
           lat = CASE WHEN $2::boolean THEN $3::numeric ELSE lat END,
           lng = CASE WHEN $2::boolean THEN $4::numeric ELSE lng END,
           geo_precision = CASE WHEN $2::boolean THEN 'exact' ELSE geo_precision END,
           updated_at = NOW()
         WHERE type = 'mosque' AND source = 'kemenag_import' AND external_ref = $1
         RETURNING id`,
        [r.card, isExact, lat0, lng0]
      );
      const locId = upd.rows[0]?.id;
      if (locId) {
        const typFid = ctx.fd.get("typologi_masjid");
        if (typFid) {
          await client.query(
            `INSERT INTO location_field_values (location_id, field_id, value_text)
             VALUES ($1, $2, $3)
             ON CONFLICT (location_id, field_id) DO UPDATE SET
               value_text = CASE
                 WHEN location_field_values.value_text IS NULL
                   OR location_field_values.value_text = $4
                 THEN EXCLUDED.value_text
                 ELSE location_field_values.value_text
               END,
               updated_at = NOW()`,
            [locId, typFid, tipologi, FALLBACK_TIPOLOGI]
          );
        }
        if (tanah) {
          const tanahFid = ctx.fd.get("status_tanah");
          if (tanahFid) {
            await client.query(
              `INSERT INTO location_field_values (location_id, field_id, value_text)
               VALUES ($1, $2, $3)
               ON CONFLICT (location_id, field_id) DO UPDATE SET
                 value_text = COALESCE(location_field_values.value_text, EXCLUDED.value_text),
                 updated_at = NOW()`,
              [locId, tanahFid, tanah]
            );
          }
        }
      }
      await client.query(`DELETE FROM simas_mushalla_retry WHERE card = $1`, [r.card]);
      ok++;
    } catch (e) {
      err++;
      await client.query(
        `UPDATE simas_mushalla_retry
         SET attempts = attempts + 1, last_error = $2,
             next_retry_at = NOW() + make_interval(mins => LEAST(attempts, 24) * 5),
             updated_at = NOW()
         WHERE card = $1`,
        [r.card, trunc(e?.message || String(e), 300)]
      );
    }
  }
  console.log(`[shard ${SHARD_INDEX + 1}/${SHARD_TOTAL}] Retry selesai: ok=${ok}, err=${err}`);
  return { ok, err };
}

/* ---------- Proses satu halaman daftar ---------- */
async function processPage(pool, client, ctx, page) {
  const { rows: listRows, meta } = await fetchList(page);
  const totalPages = Number(meta?.totalPages) || null;

  if (listRows.length === 0) {
    return { empty: true, totalPages, processed: 0 };
  }

  // Ambil detail paralel (rate-limited).
  const results = await mapLimit(listRows, CONCURRENCY, async (row) => {
    try {
      const d = await fetchDetail(row.card);
      return { row, d, error: null };
    } catch (e) {
      return { row, d: null, error: trunc(e?.message || String(e), 300) || "detail error" };
    }
  });
  if (stopRequested || Date.now() >= DEADLINE_MS) {
    // Jangan setengah halaman: batalkan halaman ini, akan diulang run berikutnya.
    return { aborted: true, totalPages, processed: 0 };
  }

  const regionCodes = [];
  const names = [];
  const addresses = [];
  const lats = [];
  const lngs = [];
  const geoPrecisions = [];
  const externalRefs = [];
  const hasPhotos = [];
  const rowMeta = []; // { card, locIdx, tipologi, tanah, tipologiRaw, failed }
  const targetAgg = new Map(); // kec_code -> { prov_code, kab_code, prov, kab, kec, count }
  let unmatched = 0;

  for (const item of results) {
    if (!item) continue;
    const { row, d, error } = item;
    const card = trunc(row?.card, 40);
    if (!card) continue;

    const provName = row?.provinsi_name || d?.provinsi_name || "";
    const kabName = row?.kabupaten_name || d?.kabupaten_name || "";
    const kecName = row?.kecamatan_name || d?.kecamatan_name || "";
    const region = ctx.matcher.match(provName, kabName, kecName);
    if (!region) {
      unmatched++;
      console.warn(`[shard ${SHARD_INDEX + 1}] Wilayah tidak dikenal: ${provName} | ${kabName} | ${kecName} (card ${card})`);
      continue;
    }

    const lat0 = d ? toCoord(d?.lat ?? d?.latitude) : null;
    const lng0 = d ? toCoord(d?.lng ?? d?.longitude) : null;
    const quality = classifyCoord(lat0, lng0);
    const isExact = quality === "ok";
    let lat = lat0;
    let lng = lng0;
    let geo = "exact";
    if (!isExact) {
      const c = ctx.matcher.centroid(region);
      if (c.lat !== null && c.lng !== null) {
        lat = c.lat;
        lng = c.lng;
        geo = "kecamatan";
      } else {
        lat = null;
        lng = null;
        geo = "unknown";
      }
    }

    const name = trunc(row?.name || d?.name || "Mushalla Tanpa Nama", 255) || "Mushalla Tanpa Nama";
    const address = trunc(d?.address || row?.address, 500);
    const tipologiRaw = d?.tipologi_name ?? row?.tipologi ?? null;
    const tipologi = canonicalTipologi(tipologiRaw);
    const tanah = trunc(d?.tanah_name, 80);

    regionCodes.push(region.kec_code);
    names.push(name);
    addresses.push(address);
    lats.push(lat);
    lngs.push(lng);
    geoPrecisions.push(geo);
    externalRefs.push(card);
    hasPhotos.push(Boolean(row?.image));

    const idx = externalRefs.length - 1;
    rowMeta.push({ idx, card, tipologi, tanah, failed: !d, detailError: error });

    const agg = targetAgg.get(region.kec_code) || {
      prov_code: region.prov_code,
      kab_code: region.kab_code,
      prov: provName || "Lainnya",
      kab: kabName || "Lainnya",
      kec: kecName || "Lainnya",
      count: 0,
    };
    agg.count++;
    targetAgg.set(region.kec_code, agg);
  }

  if (externalRefs.length === 0) {
    return { empty: false, totalPages, processed: 0, unmatched, noRows: true };
  }

  await client.query("BEGIN");
  try {
    // Klaim halaman; jika sudah pernah selesai (mis. balapan), batalkan.
    const claim = await client.query(
      `INSERT INTO simas_mushalla_pages (page, expected, row_count)
       VALUES ($1, $2, $3)
       ON CONFLICT (page) DO NOTHING
       RETURNING page`,
      [page, listRows.length, externalRefs.length]
    );
    if (claim.rows.length === 0) {
      await client.query("ROLLBACK");
      return { alreadyDone: true, totalPages, processed: 0 };
    }

    const locRes = await client.query(
      `INSERT INTO locations (
         region_code, type, name, address, lat, lng, geo_precision,
         status, source, external_ref, has_photo, created_by
       )
       SELECT
         u.region_code, 'mosque', u.name, u.address, u.lat, u.lng, u.geo_precision,
         'pending', 'kemenag_import', u.external_ref, u.has_photo, $9
       FROM unnest(
         $1::text[], $2::text[], $3::text[], $4::double precision[], $5::double precision[],
         $6::text[], $7::text[], $8::boolean[]
       ) AS u(region_code, name, address, lat, lng, geo_precision, external_ref, has_photo)
       ON CONFLICT (type, external_ref) DO UPDATE SET
         lat = EXCLUDED.lat,
         lng = EXCLUDED.lng,
         geo_precision = EXCLUDED.geo_precision,
         has_photo = locations.has_photo OR EXCLUDED.has_photo,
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
        hasPhotos,
        ctx.createdBy,
      ]
    );

    const locIdByCard = new Map(locRes.rows.map((r) => [r.external_ref, r.id]));
    const fvLocIds = [];
    const fvFieldIds = [];
    const fvTexts = [];
    const typFid = ctx.fd.get("typologi_masjid");
    const tanahFid = ctx.fd.get("status_tanah");

    for (const m of rowMeta) {
      const locId = locIdByCard.get(m.card);
      if (!locId) continue;
      if (typFid) {
        fvLocIds.push(locId);
        fvFieldIds.push(typFid);
        fvTexts.push(m.tipologi);
      }
      if (tanahFid && m.tanah) {
        fvLocIds.push(locId);
        fvFieldIds.push(tanahFid);
        fvTexts.push(m.tanah);
      }
    }

    if (fvLocIds.length > 0) {
      await client.query(
        `INSERT INTO location_field_values (location_id, field_id, value_text)
         SELECT u.location_id, u.field_id, u.value_text
         FROM unnest($1::bigint[], $2::bigint[], $3::text[]) AS u(location_id, field_id, value_text)
         ON CONFLICT (location_id, field_id) DO NOTHING`,
        [fvLocIds, fvFieldIds, fvTexts]
      );
    }

    // Akumulasi target per kecamatan (hanya sekali per halaman).
    const tCodes = [];
    const tProv = [];
    const tKab = [];
    const tProvName = [];
    const tKabName = [];
    const tKecName = [];
    const tMasjid = [];
    const tMushalla = [];
    for (const [kecCode, a] of targetAgg) {
      tCodes.push(kecCode);
      tProv.push(a.prov_code);
      tKab.push(a.kab_code);
      tProvName.push(trunc(a.prov, 150));
      tKabName.push(trunc(a.kab, 200));
      tKecName.push(trunc(a.kec, 200));
      tMasjid.push(0);
      tMushalla.push(a.count);
    }
    if (tCodes.length > 0) {
      await client.query(
        `INSERT INTO simas_region_targets
           (kec_code, prov_code, kab_code, provinsi_raw, kabupaten_raw, kecamatan_raw, masjid_total, mushalla_total, updated_at)
         SELECT u.kec_code, u.prov_code, u.kab_code, u.prov, u.kab, u.kec, u.masjid_total, u.mushalla_total, NOW()
         FROM unnest(
           $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::int[], $8::int[]
         ) AS u(kec_code, prov_code, kab_code, prov, kab, kec, masjid_total, mushalla_total)
         ON CONFLICT (kec_code) DO UPDATE SET
           mushalla_total = simas_region_targets.mushalla_total + EXCLUDED.mushalla_total,
           updated_at = NOW()`,
        [tCodes, tProv, tKab, tProvName, tKabName, tKecName, tMasjid, tMushalla]
      );
    }

    // Catat kartu yang detailnya gagal untuk diulang run berikutnya.
    const failed = rowMeta.filter((m) => m.failed);
    if (failed.length > 0) {
      await client.query(
        `INSERT INTO simas_mushalla_retry (card, attempts, last_error, next_retry_at)
         SELECT u.card, 1, u.err, NOW() + INTERVAL '5 minutes'
         FROM unnest($1::text[], $2::text[]) AS u(card, err)
         ON CONFLICT (card) DO UPDATE SET
           attempts = simas_mushalla_retry.attempts + 1,
           last_error = EXCLUDED.last_error,
           next_retry_at = NOW() + make_interval(mins => LEAST(simas_mushalla_retry.attempts + 1, 24) * 5),
           updated_at = NOW()`,
        [failed.map((m) => m.card), failed.map((m) => m.detailError || "detail error")]
      );
    }

    await client.query("COMMIT");
    return {
      totalPages,
      processed: externalRefs.length,
      listCount: listRows.length,
      failed: failed.length,
      unmatched,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

async function main() {
  const pool = new Pool({ connectionString: DATABASE_URL, max: 3 });
  const client = await pool.connect();
  const started = Date.now();

  try {
    const uRes = await client.query(
      `SELECT id FROM users WHERE role = 'superadmin' ORDER BY id ASC LIMIT 1`
    );
    const createdBy = uRes.rows[0]?.id;
    if (!createdBy) throw new Error("Tidak ada user superadmin di tabel users.");

    const fdRes = await client.query(
      `SELECT id, key FROM field_definitions WHERE key IN ('typologi_masjid','status_tanah')`
    );
    const fd = new Map(fdRes.rows.map((r) => [r.key, r.id]));

    const targetRows = (
      await client.query(
        `SELECT kec_code, prov_code, kab_code, provinsi_raw, kabupaten_raw, kecamatan_raw
         FROM simas_region_targets`
      )
    ).rows;
    const regionRows = (
      await client.query(`SELECT code, parent_code, name, level, lat, lng FROM regions WHERE level <= 3`)
    ).rows;
    const matcher = buildRegionMatcher(targetRows, regionRows);
    const ctx = { createdBy, fd, matcher };

    console.log(
      `[shard ${SHARD_INDEX + 1}/${SHARD_TOTAL}] Mulai | wilayah=${targetRows.length}/${regionRows.length} | concurrency=${CONCURRENCY} | rate=${RATE_PER_SEC}/s | max=${MAX_MINUTES}m`
    );

    // 1. Retry detail yang gagal lebih dulu.
    await processRetries(pool, client, ctx);

    // 2. Halaman daftar yang belum selesai untuk shard ini.
    const done = new Set(
      (await client.query(`SELECT page FROM simas_mushalla_pages`)).rows.map((r) => r.page)
    );

    let page = SHARD_INDEX;
    let totalPages = null;
    let pagesDoneThisRun = 0;
    let rowsDoneThisRun = 0;
    let failedRows = 0;
    let unmatchedRows = 0;

    while (!stopRequested && Date.now() < DEADLINE_MS) {
      while (page < (totalPages ?? Number.MAX_SAFE_INTEGER) && done.has(page)) page += SHARD_TOTAL;
      if (totalPages !== null && page >= totalPages) break;

      let res;
      try {
        res = await processPage(pool, client, ctx, page);
      } catch (err) {
        console.error(`[shard ${SHARD_INDEX + 1}] Halaman ${page} gagal: ${err?.message || err}`);
        await sleep(2000);
        // Coba halaman yang sama sekali lagi; jika terus gagal, script berhenti agar tidak looping.
        try {
          res = await processPage(pool, client, ctx, page);
        } catch (err2) {
          console.error(`[shard ${SHARD_INDEX + 1}] Halaman ${page} gagal 2x, lanjut halaman berikutnya.`);
          res = { totalPages, processed: 0, aborted: false, failedPage: true };
        }
      }
      if (res?.totalPages) totalPages = res.totalPages;

      if (res?.aborted) {
        console.log(`[shard ${SHARD_INDEX + 1}] Deadline/stop saat memproses halaman ${page}; belum ditandai selesai.`);
        break;
      }
      if (res?.empty) break;
      if (res?.alreadyDone) {
        done.add(page);
        page += SHARD_TOTAL;
        continue;
      }

      if (!res?.failedPage) done.add(page);
      pagesDoneThisRun++;
      rowsDoneThisRun += res?.processed || 0;
      failedRows += res?.failed || 0;
      unmatchedRows += res?.unmatched || 0;

      if (pagesDoneThisRun % 10 === 0 || res?.failedPage || (res?.failed || 0) > 0) {
        const sec = Math.max(1, (Date.now() - started) / 1000);
        console.log(
          `[shard ${SHARD_INDEX + 1}] page=${page}/${totalPages ?? "?"} pages=${pagesDoneThisRun} rows=${rowsDoneThisRun} failedDetail=${failedRows} unmatched=${unmatchedRows} elapsed=${sec.toFixed(0)}s`
        );
      }
      page += SHARD_TOTAL;
    }

    const elapsedMin = ((Date.now() - started) / 60000).toFixed(1);
    console.log(
      `[shard ${SHARD_INDEX + 1}/${SHARD_TOTAL}] Selesai: pages=${pagesDoneThisRun}, rows=${rowsDoneThisRun}, failedDetail=${failedRows}, unmatched=${unmatchedRows}, durasi=${elapsedMin}m, stop=${stopRequested}, deadline=${Date.now() >= DEADLINE_MS}`
    );
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
