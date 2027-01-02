/**
 * Sinkronisasi 1x URL Foto Valid dari SIMAS Kemenag (Masjid & Mushalla) ke location_photos
 * sekaligus membersihkan locations.has_photo = false untuk yang tidak punya foto.
 *
 * Berjalan 10-shard paralel di GitHub Actions (~8-10 menit untuk seluruh Indonesia).
 */
import pg from "pg";

const { Pool } = pg;

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("DATABASE_URL wajib diisi.");
  process.exit(1);
}

const SHARD_INDEX = Number(process.env.SHARD_INDEX || 0);
const SHARD_TOTAL = Number(process.env.SHARD_TOTAL || 10);
const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY || 6));
const PER_PAGE = 36;
const MAX_MINUTES = Number(process.env.MAX_MINUTES || 60);
const DEADLINE = Date.now() + MAX_MINUTES * 60_000;

const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 4,
  idleTimeoutMillis: 30_000,
});

function isValidImageUrl(img) {
  if (!img || typeof img !== "string") return false;
  const s = img.trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  if (lower.includes("no-image") || lower.includes("default") || lower.includes("placeholder")) {
    return false;
  }
  return true;
}

async function fetchPage(endpoint, page) {
  const url = `https://simas.kemenag.go.id/api/simas/wilayah/profil/${endpoint}?page=${page}&perPage=${PER_PAGE}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "User-Agent": "JejakCahaya-PhotoSync/1.0",
        },
      });
      clearTimeout(timer);
      if (res.ok) {
        return await res.json();
      }
      if (res.status >= 500 || res.status === 429) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
        continue;
      }
      return null;
    } catch {
      clearTimeout(timer);
      if (attempt < 3) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
      }
    }
  }
  return null;
}

async function processBatch(withPhoto, withoutPhoto) {
  let inserted = 0;
  let cleared = 0;

  if (withPhoto.length > 0) {
    const cards = withPhoto.map((x) => x.card);
    const urls = withPhoto.map((x) => x.url);

    // Insert ke location_photos bagi yang belum punya foto
    const ins = await pool.query(
      `WITH input AS (
         SELECT UNNEST($1::text[]) AS card, UNNEST($2::text[]) AS url
       )
       INSERT INTO location_photos (location_id, url, caption, sort_order)
       SELECT l.id, i.url, 'Foto utama (SIMAS Kemenag)', 0
       FROM input i
       JOIN locations l ON l.external_ref = i.card
       WHERE NOT EXISTS (
         SELECT 1 FROM location_photos lp WHERE lp.location_id = l.id
       )`,
      [cards, urls]
    );
    inserted = ins.rowCount || 0;

    // Pastikan has_photo = true
    await pool.query(
      `UPDATE locations
       SET has_photo = true
       WHERE external_ref = ANY($1::text[]) AND COALESCE(has_photo, false) = false`,
      [cards]
    );
  }

  if (withoutPhoto.length > 0) {
    const upd = await pool.query(
      `UPDATE locations l
       SET has_photo = false
       WHERE l.external_ref = ANY($1::text[])
         AND l.has_photo = true
         AND NOT EXISTS (
           SELECT 1 FROM location_photos lp WHERE lp.location_id = l.id
         )`,
      [withoutPhoto]
    );
    cleared = upd.rowCount || 0;
  }

  return { inserted, cleared };
}

async function syncEndpoint(endpoint) {
  const first = await fetchPage(endpoint, 1);
  const lastPage =
    first?.meta?.last_page ||
    first?.last_page ||
    Math.ceil((first?.meta?.total || first?.total || 0) / PER_PAGE);

  if (!lastPage || lastPage < 1) {
    console.error(`[${endpoint}] Gagal membaca total halaman.`);
    return;
  }

  const pages = [];
  for (let p = 1; p <= lastPage; p++) {
    if ((p - 1) % SHARD_TOTAL === SHARD_INDEX) {
      pages.push(p);
    }
  }

  console.log(
    `[shard ${SHARD_INDEX}/${SHARD_TOTAL}] [${endpoint}] total=${lastPage} halaman, tugas shard ini=${pages.length} halaman.`
  );

  let idx = 0;
  let totalInserted = 0;
  let totalCleared = 0;
  let donePages = 0;

  async function worker() {
    while (idx < pages.length) {
      if (Date.now() > DEADLINE) return;
      const page = pages[idx++];
      const json = page === 1 && first ? first : await fetchPage(endpoint, page);
      const rows = Array.isArray(json?.data) ? json.data : [];

      const withPhoto = [];
      const withoutPhoto = [];
      for (const item of rows) {
        if (!item?.card) continue;
        if (isValidImageUrl(item.image)) {
          withPhoto.push({ card: String(item.card).trim(), url: String(item.image).trim() });
        } else {
          withoutPhoto.push(String(item.card).trim());
        }
      }

      if (withPhoto.length > 0 || withoutPhoto.length > 0) {
        try {
          const { inserted, cleared } = await processBatch(withPhoto, withoutPhoto);
          totalInserted += inserted;
          totalCleared += cleared;
        } catch (err) {
          console.error(`[${endpoint} p=${page}] DB error:`, err.message);
        }
      }

      donePages++;
      if (donePages % 100 === 0 || donePages === pages.length) {
        console.log(
          `[shard ${SHARD_INDEX}] [${endpoint}] ${donePages}/${pages.length} hal | +${totalInserted} foto | -${totalCleared} has_photo=false`
        );
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(
    `[shard ${SHARD_INDEX}] [${endpoint}] SELESAI: ${donePages}/${pages.length} hal | +${totalInserted} foto | -${totalCleared} has_photo=false`
  );
}

async function main() {
  console.log(
    `Mulai SIMAS Photo Sync shard ${SHARD_INDEX}/${SHARD_TOTAL} (concurrency=${CONCURRENCY})`
  );
  await syncEndpoint("masjid");
  await syncEndpoint("mushalla");
  await pool.end();
  console.log(`[shard ${SHARD_INDEX}] Semua selesai.`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
