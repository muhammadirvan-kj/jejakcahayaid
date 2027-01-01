#!/usr/bin/env node
/**
 * Build dataset seed wilayah (Kemendagri) dari repo cahyadsn/wilayah (MIT).
 *
 * Sumber (unduh manual, tidak di-commit):
 *   https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql
 *   https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah_level_1_2.sql
 *
 * Pemakaian:
 *   node scripts/regions/build-dataset.mjs --wilayah /path/wilayah.sql \
 *     --level12 /path/wilayah_level_1_2.sql --out db/seed/data
 *
 * Output (deterministik, aman di-commit):
 *   regions.csv.gz           code,parent_code,name,level,type,lat,lng,population
 *   simas-region-aliases.csv pemetaan nama wilayah SIMAS Kemenag -> kode Kemendagri
 *   manifest.json            jumlah baris, sha256, sumber, tanggal build
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import path from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith("--")) acc.push([cur.slice(2), arr[i + 1]]);
    return acc;
  }, []),
);
const ROOT = path.resolve(import.meta.dirname, "../..");
const wilayahPath = args.wilayah ?? path.join(ROOT, ".cache/wilayah.sql");
const level12Path = args.level12 ?? path.join(ROOT, ".cache/wilayah_level_1_2.sql");
const outDir = path.resolve(args.out ?? path.join(ROOT, "db/seed/data"));
mkdirSync(outDir, { recursive: true });

// ---------- 1. Parse wilayah.sql (kode, nama) ----------
const sql = readFileSync(wilayahPath, "utf8");
// Nama dengan apostrof ditulis ter-escape ganda: 'Ma''u' -> Ma'u
const rowRe = /\('([0-9.]+)','((?:[^']|'')*)'\)/g;
/** @type {{code:string,name:string,level:number,parent:string|null}[]} */
const regions = [];
for (const m of sql.matchAll(rowRe)) {
  const code = m[1];
  const name = m[2].replace(/''/g, "'").trim();
  const parts = code.split(".");
  if (parts.length > 4) continue;
  regions.push({ code, name, level: parts.length, parent: parts.length === 1 ? null : code.slice(0, code.lastIndexOf(".")) });
}

// ---------- 2. Parse wilayah_level_1_2.sql (lat/lng/penduduk) ----------
const latLng = new Map();
const l12Re = /^\('([^']+)','((?:[^'\\]|\\.)*)','((?:[^'\\]|\\.)*)',\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+),\s*(NULL|[-\d.]+),\s*(NULL|[-\d.]+),/;
for (const line of readFileSync(level12Path, "utf8").split("\n")) {
  const m = line.match(l12Re);
  if (!m) continue;
  // Sumber ini hanya memuat provinsi & kab/kota (level 1–2); abaikan baris lain.
  if (m[1].split(".").length > 2) continue;
  latLng.set(m[1], {
    lat: Number(m[4]).toFixed(7),
    lng: Number(m[5]).toFixed(7),
    population: m[9] === "NULL" ? "" : String(Math.round(Number(m[9]))),
  });
}

// ---------- 3. Tipe wilayah ----------
function typeOf(r) {
  if (r.level === 1) return "provinsi";
  if (r.level === 2) return /^kota\b/i.test(r.name) ? "kota" : "kabupaten";
  if (r.level === 3) return "kecamatan";
  // level 4: digit pertama segmen terakhir 1 = kelurahan, 2 = desa
  const last = r.code.split(".")[3];
  return last.startsWith("1") ? "kelurahan" : "desa";
}

// ---------- 4. Validasi integritas ----------
const byCode = new Map(regions.map((r) => [r.code, r]));
for (const r of regions) {
  if (r.parent && !byCode.has(r.parent)) throw new Error(`parent tidak ada: ${r.code} -> ${r.parent}`);
  if (r.parent && !r.code.startsWith(r.parent + ".")) throw new Error(`prefix kode salah: ${r.code}`);
}
const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
for (const r of regions) counts[r.level]++;
const typeCounts = {};
for (const r of regions) typeCounts[typeOf(r)] = (typeCounts[typeOf(r)] ?? 0) + 1;

// ---------- 5. Tulis regions.csv.gz (urut kode) ----------
regions.sort((a, b) => a.code.localeCompare(b.code, "en", { numeric: true }));
const csvEscape = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const header = "code,parent_code,name,level,type,lat,lng,population";
const lines = [header];
for (const r of regions) {
  const g = latLng.get(r.code);
  lines.push([r.code, r.parent ?? "", csvEscape(r.name), r.level, typeOf(r), g?.lat ?? "", g?.lng ?? "", g?.population ?? ""].join(","));
}
const csvPath = path.join(outDir, "regions.csv.gz");
writeFileSync(csvPath, gzipSync(Buffer.from(lines.join("\n") + "\n", "utf8"), { level: 9 }));

// ---------- 6. Alias nama wilayah SIMAS (Kemenag) -> kode Kemendagri ----------
// Hanya untuk perbedaan ejaan/penamaan yang terverifikasi; pencocokan normal
// (lowercase, buang kata Kabupaten/Kota/Kecamatan, buang tanda baca) sudah otomatis.
// Kolom: kind (provinsi|kabkota|kecamatan|desa), simas_name, parent_hint, kode, nama_kemendagri, note
const aliases = [
  ["kecamatan", "Tanjung Pandan", "Kabupaten Belitung", "19.02.01", "Tanjungpandan", "ejaan tanpa spasi"],
  ["kecamatan", "Muntok", "Kabupaten Bangka Barat", "19.05.01", "Mentok", "ejaan lama"],
  ["kecamatan", "Dompelas", "Kabupaten Donggala", "72.03.06", "Dampelas", "typo SIMAS"],
  ["kecamatan", "Air Gegas", "Kabupaten Bangka Selatan", "19.03.03", "Airgegas", "ejaan tanpa spasi"],
  ["kecamatan", "nam Lingkuang", "Kabupaten Padang Pariaman", "13.05.17", "Anam Lingkuang", "typo SIMAS (bukan 13.05.04 '2 x 11 Anam Lingkuang')"],
  ["kecamatan", "Geuruedong Pase", "Kabupaten Aceh Utara", "11.08.25", "Geureudong Pase", "typo SIMAS"],
];
const aliasCsv = ["kind,simas_name,parent_hint,kode,nama_kemendagri,note", ...aliases.map((a) => a.map(csvEscape).join(","))].join("\n") + "\n";
writeFileSync(path.join(outDir, "simas-region-aliases.csv"), aliasCsv);

// ---------- 7. Manifest ----------
const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const manifest = {
  generatedAt: new Date().toISOString(),
  source: {
    name: "cahyadsn/wilayah",
    url: "https://github.com/cahyadsn/wilayah",
    license: "MIT",
    regulation: "Kepmendagri No. 300.2.2-2430 Tahun 2025",
    files: ["db/wilayah.sql", "db/wilayah_level_1_2.sql"],
  },
  counts: { total: regions.length, level1: counts[1], level2: counts[2], level3: counts[3], level4: counts[4], byType: typeCounts },
  files: {
    "regions.csv.gz": { sha256: sha256(csvPath), bytes: readFileSync(csvPath).length },
    "simas-region-aliases.csv": { sha256: sha256(path.join(outDir, "simas-region-aliases.csv")), aliases: aliases.length },
  },
};
writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(JSON.stringify(manifest.counts));
console.log("written:", outDir);
