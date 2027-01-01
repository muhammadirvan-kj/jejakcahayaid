#!/usr/bin/env node
/**
 * Pengayaan detail & koordinat SIMAS Kemenag (gratis, resumable).
 * Sumber: GET https://simas.kemenag.go.id/api/simas/wilayah/profil/masjid/{card}
 *
 * Env:
 *   DATABASE_URL   (wajib) Connection string Postgres (Neon)
 *   PROV_CODE      (opsional) Filter kode provinsi Kemendagri, mis. "32" (Jabar)
 *   BATCH_SIZE     (default: 40000) Maksimal kartu yang diambil per run
 *   CONCURRENCY    (default: 4) Jumlah worker paralel
 *   RATE_PER_SEC   (default: 2.5) Batas request global per detik
 *   MAX_MINUTES    (default: 270) Berhenti dengan aman sebelum timeout CI (menit)
 *   FETCH_TIMEOUT  (default: 15000) Timeout HTTP per request (ms)
 */

import pg from "pg";

const { Pool } = pg;

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("Error: DATABASE_URL wajib diisi.");
  process.exit(1);
}

const PROV_CODE = (process.env.PROV_CODE || "").trim() || null;
const BATCH_SIZE = Number(process.env.BATCH_SIZE || 40000);
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY || 4));
const RATE_PER_SEC = Math.max(0.5, Number(process.env.RATE_PER_SEC || 2.5));
const MAX_MINUTES = Math.max(1, Number(process.env.MAX_MINUTES || 270));
const FETCH_TIMEOUT = Math.max(3000, Number(process.env.FETCH_TIMEOUT || 15000));
const SHARD_TOTAL = Math.max(1, Number(process.env.SHARD_TOTAL || 1));
const SHARD_INDEX = Math.max(0, Math.min(SHARD_TOTAL - 1, Number(process.env.SHARD_INDEX || 0)));

const API_BASE = "https://simas.kemenag.go.id/api/simas/wilayah/profil/masjid";
const MIN_INTERVAL_MS = Math.ceil(1000 / RATE_PER_SEC);
const DEADLINE_MS = Date.now() + MAX_MINUTES * 60 * 1000;

let stopRequested = false;
process.on("SIGTERM", () => {
  console.log("SIGTERM diterima, menyelesaikan request aktif...");
  stopRequested = true;
});
process.on("SIGINT", () => {
  console.log("SIGINT diterima, menyelesaikan request aktif...");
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

function toInt(val) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number.parseInt(String(val).replace(/[^\d-]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
}

function toCoord(val) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number.parseFloat(String(val).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function toTextArray(val) {
  if (!Array.isArray(val)) return null;
  const arr = val
    .map((x) => (typeof x === "string" ? x.trim() : x?.name || x?.nama || ""))
    .filter(Boolean);
  return arr.length > 0 ? arr : null;
}

function classifyCoord(lat, lng) {
  if (lat === null || lng === null) return "missing";
  if (lat >= -11.5 && lat <= 6.5 && lng >= 94.5 && lng <= 141.5) return "ok";
  return "out_of_bounds";
}

function trunc(val, max) {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s ? s.slice(0, max) : null;
}

async function fetchDetail(card) {
  const url = `${API_BASE}/${encodeURIComponent(card)}`;
  let lastErr = null;

  for (let attempt = 1; attempt <= 3; attempt++) {
    await waitRateSlot();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json", "User-Agent": "jejakcahayaid-enrich/1.0" },
      });
      clearTimeout(timer);

      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`);
        await sleep(1500 * attempt);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      return json?.data ?? json;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < 3) await sleep(1000 * attempt);
    }
  }
  throw lastErr;
}

async function main() {
  const pool = new Pool({ connectionString: DATABASE_URL, max: Math.min(6, Math.max(3, CONCURRENCY)) });

  try {
    const queryParams = [];
    let where = "detail_fetched_at IS NULL";
    if (PROV_CODE) {
      queryParams.push(PROV_CODE);
      where += ` AND prov_code = $${queryParams.length}`;
    }
    if (SHARD_TOTAL > 1) {
      queryParams.push(SHARD_TOTAL, SHARD_INDEX);
      where += ` AND mod(abs(hashtext(card)), $${queryParams.length - 1}) = $${queryParams.length}`;
    }
    queryParams.push(BATCH_SIZE);

    const { rows: todo } = await pool.query(
      `SELECT card FROM simas_masjid WHERE ${where} ORDER BY prov_code, card LIMIT $${queryParams.length}`,
      queryParams
    );

    if (todo.length === 0) {
      console.log(`Shard ${SHARD_INDEX + 1}/${SHARD_TOTAL}: Tidak ada kartu tersisa untuk diproses. Selesai.`);
      return;
    }

    console.log(
      `Mulai batch shard ${SHARD_INDEX + 1}/${SHARD_TOTAL}: ${todo.length} kartu | prov=${PROV_CODE ?? "ALL"} | concurrency=${CONCURRENCY} | rate=${RATE_PER_SEC}/s | max=${MAX_MINUTES}m`
    );

    let idx = 0;
    let okCount = 0;
    let errCount = 0;
    const started = Date.now();

    async function worker() {
      while (!stopRequested && Date.now() < DEADLINE_MS) {
        const current = idx++;
        if (current >= todo.length) break;
        const { card } = todo[current];

        try {
          const d = await fetchDetail(card);
          const lat = toCoord(d?.lat ?? d?.latitude);
          const lng = toCoord(d?.lng ?? d?.longitude);
          const coordQuality = classifyCoord(lat, lng);

          await pool.query(
            `UPDATE simas_masjid SET
               card_new = $2,
               lat = $3,
               lng = $4,
               coord_quality = $5,
               phone = $6,
               email = $7,
               website = $8,
               tahun = $9,
               pengurus = $10,
               imam = $11,
               khatib = $12,
               muazin = $13,
               remaja = $14,
               tanah_name = $15,
               fasilitas = $16,
               kegiatan = $17,
               detail_fetched_at = NOW(),
               detail_error = NULL,
               updated_at = NOW()
             WHERE card = $1`,
            [
              card,
              trunc(d?.card_new, 40),
              lat,
              lng,
              coordQuality,
              trunc(d?.phone ?? d?.telp, 30),
              trunc(d?.email, 255),
              trunc(d?.website, 255),
              toInt(d?.tahun),
              toInt(d?.pengurus),
              toInt(d?.imam),
              toInt(d?.khatib),
              toInt(d?.muazin),
              toInt(d?.remaja),
              trunc(d?.tanah_name, 80),
              toTextArray(d?.fasilitas),
              toTextArray(d?.kegiatan),
            ]
          );
          okCount++;
        } catch (err) {
          errCount++;
          const msg = trunc(err?.message || String(err), 500);
          await pool.query(
            `UPDATE simas_masjid SET detail_error = $2, updated_at = NOW() WHERE card = $1`,
            [card, msg]
          );
        }

        const total = okCount + errCount;
        if (total % 250 === 0) {
          const elapsedSec = (Date.now() - started) / 1000;
          const rps = (total / Math.max(1, elapsedSec)).toFixed(2);
          console.log(`Progress: ${total}/${todo.length} (ok=${okCount}, err=${errCount}, ${rps} req/s)`);
        }
      }
    }

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

    const elapsedMin = ((Date.now() - started) / 60000).toFixed(1);
    console.log(
      `Batch selesai: ok=${okCount}, err=${errCount}, durasi=${elapsedMin}m, stop=${stopRequested}, deadline=${Date.now() >= DEADLINE_MS}`
    );
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
