# API Contract — Jejak Cahaya (SPSN)

Kontrak HTTP untuk seluruh route handler di `app/api/**`. Aturan implementasi umum ada di `docs/trd.md` §6; otorisasi per role di `docs/rbac-matrix.md`.

- **Base URL:** `https://jejakcahaya.id`
- **Auth:** cookie sesi `__Host-jc_session` (HttpOnly, Secure, SameSite=Lax). Semua endpoint kecuali `POST /api/auth/otp`, `POST /api/auth/otp/verify`, `GET /api/health`, dan `GET /api/cron/*` (pakai `CRON_SECRET`) membutuhkan sesi valid → tanpa sesi `401`.
- **Content-Type:** JSON (`application/json`) untuk request/response kecuali upload (presigned PUT langsung ke R2) dan export/download (binary stream).
- **Envelope sukses:** `{ "data": ... }` atau untuk list `{ "data": [...], "nextCursor": "..." | null }`.
- **Envelope error:** `{ "error": { "code": "...", "message": "...", "details"?: ... } }`.

## 0. Kode Error Standar

| HTTP | `error.code` | Kapan |
|------|--------------|-------|
| 400 | `VALIDATION_ERROR` | Body/query tidak lolos zod (`details` = daftar field error) |
| 401 | `UNAUTHENTICATED` | Tanpa sesi / sesi kedaluwarsa / dicabut |
| 401 | `OTP_INVALID` | Kode OTP salah / kedaluwarsa / sudah dipakai (pesan generik) |
| 403 | `FORBIDDEN` | Role tidak diizinkan |
| 403 | `OUT_OF_SCOPE` | Wilayah target di luar scope user |
| 404 | `NOT_FOUND` | Resource tidak ada (atau di luar scope → 404 agar tidak membocorkan) |
| 409 | `CONFLICT` | Duplikat (mis. email sudah terdaftar, OSM ID ganda) |
| 413 | `PAYLOAD_TOO_LARGE` | Upload > batas |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | MIME bukan JPEG/PNG/WEBP |
| 429 | `RATE_LIMITED` | Kena rate limit; header `Retry-After` (detik) |
| 500 | `INTERNAL_ERROR` | Error tak terduga (detail hanya di log server) |

## 1. Tipe Bersama

```ts
type Role = "superadmin" | "admin_nasional" | "admin_provinsi" | "admin_kabkota" | "kontributor" | "viewer";
type LocationType = "mosque" | "school" | "pesantren" | "university" | "business" | "ngo";
type LocationStatus = "pending" | "verified" | "rejected" | "needs_revision";

interface SessionUser {
  id: number; email: string; name: string; role: Role;
  regionCode: string | null; regionName: string | null; phone: string | null;
}

interface LocationSummary {
  id: number; regionCode: string; type: LocationType; name: string;
  address: string | null;
  lat: number | null; lng: number | null;        // NULL untuk data import yang belum di-geocode
  geoPrecision: "exact" | "kecamatan" | "unknown";
  status: LocationStatus;
  source: string; hasPhoto: boolean; primaryPhotoUrl: string | null;
  ormas: string[]; createdAt: string; // ISO 8601
}

interface LocationDetail extends LocationSummary {
  externalRef: string | null; phone: string | null; email: string | null;
  website: string | null; capacity: number | null; yearEstablished: number | null;
  description: string | null; // HTML tersanitasi
  createdBy: number; creatorName: string; verifiedBy: number | null;
  verifierName: string | null; verifiedAt: string | null; rejectionNote: string | null;
  updatedAt: string;
  affiliations: { id: number; ormas: string; subOrmas: string | null; networkTag: string | null; confidence: string }[];
  attributes: { key: string; value: string }[];
  photos: { id: number; url: string; thumbnailUrl: string | null; caption: string | null; isPrimary: boolean; sortOrder: number }[];
  allowedActions?: { canEdit: boolean; canVerify: boolean; canDelete: boolean }; // dihitung server untuk user aktif
}
```

> `allowedActions` dihitung server dari role + kepemilikan + scope + status; UI memakainya untuk menampilkan/menyembunyikan tombol (bukan pengganti otorisasi server).

---

## 2. Auth (`app/api/auth/*`)

### `POST /api/auth/otp` — Kirim OTP
- **Auth:** publik (rate-limited).
- **Body:** `{ "email": "user@domain.id" }`
- **Sukses 200:** `{ "data": { "ok": true } }` — **selalu** respons ini bila format valid, baik email terdaftar maupun tidak.
- **Error:** `400 VALIDATION_ERROR`, `429 RATE_LIMITED` (jeda 60 dtk/email, 5/jam/email, 20/jam/IP).
- **Perilaku:** bila user ada & aktif → buat OTP 6 digit (hash HMAC), invalidasi OTP lama, kirim email via Resend.

### `POST /api/auth/otp/verify` — Verifikasi OTP → buat sesi
- **Auth:** publik (rate-limited).
- **Body:** `{ "email": "user@domain.id", "code": "123456" }`
- **Sukses 200:** `{ "data": { "user": SessionUser } }` + `Set-Cookie: __Host-jc_session=...; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800`
- **Error:** `400 VALIDATION_ERROR`, `401 OTP_INVALID` (salah/kedaluwarsa/terkunci), `429 RATE_LIMITED`.

### `POST /api/auth/logout` — Hapus sesi
- **Auth:** sesi (boleh juga tanpa sesi → tetap 200).
- **Sukses 200:** `{ "data": { "ok": true } }`, cookie dihapus, `sessions.revoked_at = now()`.

### `GET /api/auth/me` — Profil sesi aktif
- **Auth:** sesi.
- **Sukses 200:** `{ "data": SessionUser & { unreadNotifications: number } }`
- **Error:** `401 UNAUTHENTICATED`.

---

## 3. Wilayah (`app/api/regions`)

### `GET /api/regions` — Dropdown wilayah bertingkat
- **Auth:** sesi.
- **Query:** `parent` (kode wilayah induk; kosong = provinsi), `level` (1–4, opsional), `q` (cari nama, opsional).
- **Sukses 200:** `{ "data": { "code": string; "name": string; "level": 1|2|3|4; "type": string }[] }`
- **Cache:** data master → `"use cache"` + tag `regions`.

---

## 4. Lokasi (`app/api/locations`)

### `GET /api/locations` — List / BBOX / Direktori / Antrian
- **Auth:** sesi.
- **Query:**

| Param | Tipe | Keterangan |
|-------|------|-----------|
| `bbox` | `west,south,east,north` | Mode peta: hanya titik di dalam bbox; **limit maks 5000**; default `status=verified` (kecuali user internal memilih status lain) |
| `type` | LocationType | filter tipe |
| `source` | string (boleh koma) | filter sumber; **default antrian** `contributor,osm_import` (data `kemenag_import` dari SIMAS tidak membanjiri antrian; lihat `docs/masjid-simas.md`) |
| `status` | LocationStatus (boleh koma) | filter status, mis. `pending,needs_revision` untuk antrian |
| `region` | kode wilayah | filter wilayah + turunannya; otomatis dipersempit ke scope user |
| `q` | string | cari nama (min 2 karakter, prefix/ILIKE) |
| `ormas` | string | filter afiliasi |
| `attr` | `key:value` (boleh berulang) | filter EAV, mis. `jenjang:sma`, `skala_usaha:mikro` |
| `sort` | `name` \| `-createdAt` \| `-updatedAt` | default `name` (direktori) / `-createdAt` (antrian) |
| `cursor` | string opaque | keyset pagination |
| `limit` | int 1–100 (direktori) | default 25; untuk bbox diabaikan (maks 5000) |

- **Sukses 200:** `{ "data": LocationSummary[], "nextCursor": string | null }`
- **Catatan:** `viewer`/`kontributor` hanya boleh `status` verified untuk bbox publik; `pending` hanya untuk role verifikator atau kontributor atas datanya sendiri. Mode `bbox` hanya mengembalikan lokasi dengan `lat/lng` terisi (data SIMAS yang belum di-geocode tidak tampil di peta, tetapi tetap dihitung pada `/api/stats/*`).
- **Catatan wilayah:** `region_code` lokasi bisa level 4 (desa/kelurahan) atau level 3 (kecamatan, untuk import yang belum diketahui desanya). Filter `region` memakai prefix kode sehingga keduanya tercakup.

### `POST /api/locations` — Tambah lokasi
- **Auth:** `superadmin`, `admin_nasional`, `admin_provinsi`, `admin_kabkota`, `kontributor`.
- **Body:**
  ```json
  {
    "type": "school",
    "name": "SMA Islam Al-Khairaat",
    "regionCode": "34.04.15.2001",
    "address": "Jl. ...",
    "lat": -7.7698, "lng": 110.4071,
    "capacity": 360, "yearEstablished": 1998,
    "phone": "+628...", "email": null, "website": null, "externalRef": "NPSN-20412678",
    "description": "<p>...</p>",
    "attributes": { "jenjang": "sma", "sektor": "swasta", "akreditasi": "A", "npsn": "20412678" },
    "affiliations": [{ "ormas": "Muhammadiyah", "subOrmas": null, "networkTag": "JSIT", "confidence": "indicative" }]
  }
  ```
- **Validasi:** field umum + key EAV wajib per tipe (lihat `docs/data-dictionary.md` §3); `regionCode` harus level 4 & dalam scope user.
- **Perilaku:** `status='pending'`, `source='contributor'`, `created_by=user.id`; log `submitted` di `verification_logs`, `location.create` di `activity_logs`, notifikasi in-app + email ke admin wilayah (role `admin_kabkota`/`admin_provinsi`/`admin_nasional` sesuai region).
- **Sukses 201:** `{ "data": LocationDetail }`
- **Error:** `400`, `403 OUT_OF_SCOPE`, `409 CONFLICT` (duplikat `external_ref`/`osm_id`), `429`.

### `GET /api/locations/{id}` — Detail lokasi
- **Auth:** sesi.
- **Sukses 200:** `{ "data": LocationDetail }`
- **Aturan:** lokasi di luar scope user (non-nasional) → `404 NOT_FOUND`; `viewer`/`kontributor` tidak boleh melihat `rejected` milik orang lain.

### `PATCH /api/locations/{id}` — Edit lokasi
- **Auth:** `superadmin`, `admin_nasional`, admin wilayah dalam scope, `kontributor` (hanya lokasi `created_by` dirinya & status `pending`/`needs_revision`).
- **Body:** subset field `CreateLocationInput` (partial). Perubahan `regionCode`/`type` divalidasi ulang.
- **Perilaku:** update `updated_at`; log `edited` di `verification_logs` (old/new status sama) + `location.edit` di `activity_logs` (payload diff). Jika sebelumnya `needs_revision` dan diedit kontributor → status kembali `pending` (log `revised`).
- **Sukses 200:** `{ "data": LocationDetail }`

### `DELETE /api/locations/{id}` — Hapus permanen
- **Auth:** `superadmin` saja.
- **Perilaku:** hapus row (cascade affiliations/attributes/photos/logs), hapus objek R2 terkait best-effort, catat `location.delete` di `activity_logs`.
- **Sukses 200:** `{ "data": { "ok": true } }`

### `POST /api/locations/{id}/verify` — Verifikasi
- **Auth:** `superadmin`, `admin_nasional`, `admin_provinsi`, `admin_kabkota` (dalam scope).
- **Body:** `{ "action": "approved" | "rejected" | "needs_revision", "note"?: string }`
  - `note` **wajib** untuk `rejected` dan `needs_revision` (min 5 karakter).
- **Transisi yang diizinkan:** dari `pending` atau `needs_revision` → `verified`/`rejected`/`needs_revision`. Dari `verified` → `rejected`/`needs_revision` (koreksi). `rejected` hanya bisa dibuka kembali lewat edit (→ pending) atau aksi superadmin.
- **Perilaku (satu transaksi batch):** update `locations.status/verified_by/verified_at/rejection_note`; insert `verification_logs` (`approved|rejected|needs_revision`); notifikasi in-app + email ke `created_by`; `activity_logs` `location.verify`.
- **Sukses 200:** `{ "data": LocationDetail }`
- **Error:** `400` (note kosong), `403`, `404`, `409 INVALID_TRANSITION`.

### `GET /api/locations/{id}/history` — Riwayat verifikasi
- **Auth:** admin ke atas (scope) atau kontributor pemilik.
- **Sukses 200:** `{ "data": { id, action, oldStatus, newStatus, note, actorName, createdAt }[] }`

### Foto

| Method & Path | Auth | Body / Query | Sukses |
|---|---|---|---|
| `POST /api/uploads/presign` | kontributor+ | `{ locationId?: number, filename: string, contentType: "image/jpeg"\|"image/png"\|"image/webp", size: number }` | `200 { data: { uploadUrl, key, expiresIn } }`; `413` jika > 5MB; `415` jika tipe salah; `429` bila > 20 presign/menit/user |
| `POST /api/locations/{id}/photos` | kontributor+ (scope/pemilik) | `{ storageKey, caption?, isPrimary?, widthPx?, heightPx?, fileSizeKb? }` | `201 { data: Photo }` — server cek objek ada di R2; maks 5 foto/lokasi → `409 PHOTO_LIMIT` |
| `PATCH /api/locations/{id}/photos/{photoId}` | kontributor+ (scope/pemilik) | `{ caption?, isPrimary?, sortOrder? }` | `200 { data: Photo }` — set `isPrimary:true` menurunkan yang lain |
| `DELETE /api/locations/{id}/photos/{photoId}` | kontributor+ (pemilik) / admin scope | – | `200 { data: { ok: true } }` — hapus row + objek R2; sinkronkan `has_photo` |

---

## 5. Statistik (`app/api/stats`)

### `GET /api/stats/summary` — Kartu ringkasan (dashboard/agregat)
- **Auth:** `superadmin`, `admin_nasional`, `admin_provinsi`, `admin_kabkota`.
- **Query:** `region` (opsional; default scope user), `type` (opsional).
- **Sukses 200:**
  ```json
  { "data": {
      "total": 1234, "verified": 900, "pending": 300, "needsRevision": 20, "rejected": 14,
      "verifiedPct": 72.9,
      "byType": { "mosque": { "total": 0, "verified": 0, "pending": 0 }, "...": {} },
      "byOrmas": [{ "ormas": "NU", "count": 400 }],
      "byStatusTrend": [{ "month": "2026-12", "count": 120 }]
  } }
  ```

### `GET /api/stats/regions` — Statistik per wilayah (deep-dive)
- **Auth:** admin ke atas (scope).
- **Query:** `parent` (kode wilayah; kosong = nasional/provinsi sesuai scope), `level` (2–4; default level anak dari `parent`), `type` (opsional), `cursor`, `limit` (default 25, maks 100).
- **Sukses 200:** `{ "data": { code, name, level, totals: { total, verified, pending, mosque, school, pesantren, university, business, ngo } }[], "nextCursor": ... }` — dibaca dari `mv_stats_kecamatan` (dikelompokkan ke level yang diminta).

### `GET /api/stats/coverage` — Coverage desa terpetakan (opsional, dashboard)
- **Auth:** admin ke atas. **Sukses 200:** `{ "data": { villagesTotal, villagesWithData, pct } }`.

---

## 6. Pengguna & Audit (`app/api/users`, `app/api/activity-logs`)

### `GET /api/users` — Daftar pengguna
- **Auth:** `superadmin`, `admin_nasional`, `admin_provinsi`, `admin_kabkota` (hanya user dalam scope-nya).
- **Query:** `q` (nama/email), `role`, `isActive`, `cursor`, `limit` (default 25).
- **Sukses 200:** `{ "data": { id, email, name, role, regionCode, regionName, phone, isActive, lastLoginAt, createdAt }[], "nextCursor": ... }`

### `POST /api/users/invite` — Undang pengguna
- **Auth:** admin ke atas; hanya boleh membuat role **di bawah** levelnya dan wilayah dalam scope-nya (lihat `rbac-matrix.md` §4).
- **Body:** `{ "email": "orang@domain.id", "name": "Nama Lengkap", "role": "kontributor", "regionCode": "34.04.15", "phone"?: "+62..." }`
- **Perilaku:** insert `users` (`is_active=true`, `invited_by=user.id`), kirim email undangan via Resend (info akun + cara login OTP), notifikasi in-app ke admin terkait, `activity_logs user.invite`.
- **Sukses 201:** `{ "data": User }`
- **Error:** `409 CONFLICT` (email sudah ada), `403 FORBIDDEN` (role ≥ level sendiri atau region di luar scope).

### `PATCH /api/users/{id}` — Ubah pengguna
- **Auth:** admin ke atas (aturan level & scope sama).
- **Body:** `{ name?, phone?, role?, regionCode?, isActive? }` — `isActive:false` = nonaktifkan (sesi aktif otomatis tidak valid karena `users.is_active` dicek di lookup sesi).
- **Sukses 200:** `{ "data": User }`

### `GET /api/activity-logs` — Log aktivitas
- **Auth:** admin ke atas (scope: user dalam wilayahnya; nasional: semua).
- **Query:** `userId`, `action`, `entityType`, `from`, `to` (ISO date), `cursor`, `limit`.
- **Sukses 200:** `{ "data": { id, userName, action, entityType, entityId, payload, createdAt }[], "nextCursor": ... }`

---

## 7. Notifikasi (`app/api/notifications`)

| Method & Path | Auth | Body / Query | Sukses |
|---|---|---|---|
| `GET /api/notifications` | sesi | `unread=1`, `cursor`, `limit` (default 20) | `200 { data: Notification[], nextCursor, unreadCount }` |
| `PATCH /api/notifications/{id}` | pemilik | `{ isRead: boolean }` | `200 { data: Notification }` |
| `POST /api/notifications/read-all` | sesi | – | `200 { data: { updated: number } }` |

---

## 8. Export (`app/api/exports`)

### `GET /api/exports`
- **Auth:** `superadmin`, `admin_nasional`, `admin_provinsi`, `admin_kabkota` (scope).
- **Query:** `format=csv|xlsx|geojson|pdf`, `type` (opsional, filter tipe lokasi), `status` (opsional), `region` (opsional), `scope=locations|stats` (default locations; `pdf` gunakan `stats`).
- **Sukses 200:** stream file dengan `Content-Disposition: attachment; filename="jejakcahaya-<scope>-<tanggal>.<ext>"`.
  - CSV: kolom lengkap lokasi + attributes (kolom per key) + afiliasi.
  - XLSX: sheet `Lokasi` + sheet `Ringkasan`.
  - GeoJSON: `FeatureCollection` titik (koordinat `[lng, lat]`, properties ringkas + status).
  - PDF: ringkasan wilayah (peta statis opsional, tabel jumlah per tipe/status).
- **Error:** `400` format tidak dikenal, `403`.

---

## 9. AI BI (`app/api/ai-bi`)

### `POST /api/ai-bi`
- **Auth:** admin ke atas (`superadmin`, `admin_nasional`, `admin_provinsi`, `admin_kabkota`).
- **Body:** `{ "question": "Berapa total masjid di Jawa Barat yang belum terverifikasi?" }` (3–500 karakter).
- **Rate limit:** 10 request/menit/user → `429 RATE_LIMITED`.
- **Sukses 200:**
  ```json
  { "data": {
      "answerText": "Terdapat 12.341 masjid ...",
      "table": { "columns": ["kabkota", "jumlah"], "rows": [["Bogor", 1234]] },
      "chart": { "type": "bar", "xKey": "kabkota", "series": [{ "key": "jumlah", "label": "Jumlah" }], "data": [...] } | null,
      "sql": "SELECT ...", "cached": false, "executionMs": 245
  } }
  ```
- **Error:** `400` (termasuk pertanyaan ditolak validator), `429`, `503 AI_UNAVAILABLE`.

### `GET /api/ai-bi/history` — Riwayat pertanyaan user
- **Auth:** admin ke atas. **Query:** `cursor`, `limit`. **Sukses 200:** `{ data: { id, question, answerText, answerChart, createdAt }[], nextCursor }`.

---

## 9A. Field Dinamis (`app/api/fields`, `app/api/stats/fields`)

Konsep, skema, dan contoh query: `docs/dynamic-fields.md`. Ringkasan endpoint:

| Method & Path | Auth | Keterangan |
|---|---|---|
| `GET /api/fields` | sesi | Daftar definisi. Query `?active=1` (default form), `?type=mosque`, `?includeInactive=1` (admin). |
| `POST /api/fields` | admin_nasional+ | Buat definisi field. Body: `{ key?, label, description?, fieldType, isRequired?, isActive?, appliesTo?, options?, validation?, groupLabel?, sortOrder? }`. `409 CONFLICT` bila key sudah dipakai. |
| `PATCH /api/fields/{id}` | admin_nasional+ | Ubah label/deskripsi/wajib/aktif/opsi/validasi/urutan/`appliesTo`. Ganti `fieldType` bila sudah ada nilai → `409 FIELD_TYPE_IMMUTABLE`. |
| `DELETE /api/fields/{id}` | superadmin | Hapus permanen hanya bila belum ada nilai; selain itu `409 HAS_VALUES` (nonaktifkan). |
| `GET /api/locations/{id}/fields` | sesi + scope | `{ data: { definitions: [...], values: { key: value }, missing: ["key", ...] } }`. |
| `PUT /api/locations/{id}/fields` | kontributor (miliknya) / admin wilayah (scope) | Body `{ "values": { "<key>": <nilai> } }`. Nilai `null`/kosong menghapus nilai. Validasi tipe/opsi/validasi → `400 VALIDATION_ERROR`; field wajib belum ada → `422 FIELD_REQUIRED` (`details.missing`). |
| `POST /api/fields/{id}/files` | sesi + scope | Minta presigned PUT R2 untuk field `file`: body `{ locationId, name, size, mime }` → `{ data: { uploadUrl, key, expiresIn } }`. Batas 5 file, 5 MB, mime sesuai `validation.allowedMime`. |
| `GET /api/stats/fields` | admin wilayah+ | Rekap field dinamis. Query: `key` (boleh berulang), `agg=sum\|avg\|count\|distribution`, `groupBy=provinsi\|kabkota\|kecamatan\|none`, `type`, `region` (scope). Respons `{ data: { fields: [...], agg, rows: [{ regionCode, regionName, value, filled, total }] } }`. Field non-numerik hanya untuk `count`/`distribution`. |

Field dinamis juga diterima di payload `POST /api/locations` dan `PATCH /api/locations/{id}` melalui properti `fields: { "<key>": <nilai> }` (divalidasi sama). Kewajiban field wajib juga ditegakkan pada `POST /api/locations/{id}/verify` → `422 FIELD_REQUIRED` bila ada `missing`.

## 9B. OKR & Leaderboard (`app/api/okr/*`)

Konsep, rumus, dan MV: `docs/okr.md`.

| Method & Path | Auth | Keterangan |
|---|---|---|
| `GET /api/okr/periods` | admin wilayah+ | Daftar periode (`?year=`). |
| `POST /api/okr/periods` | admin_nasional+ | Body `{ year, quarter?, label, startsOn, endsOn }`. |
| `PATCH /api/okr/periods/{id}` | admin_nasional+ | Ubah label/tanggal atau status `draft → active → closed`. Aktivasi mengembalikan `{ ready, issues }`; periode `closed` menolak perubahan progress (`409 PERIOD_CLOSED`). |
| `GET /api/okr/objectives` | admin wilayah+ | Query `periodId`, `level`, `region`; hasil dibatasi scope user (admin wilayah hanya melihat progress wilayahnya; definisi tetap terlihat). |
| `POST /api/okr/objectives` | admin_nasional+ | Body `{ periodId, regionLevel, regionCode?, parentObjectiveId?, title, description?, weight?, sortOrder? }`. |
| `PATCH /api/okr/objectives/{id}` · `DELETE` | admin_nasional+ | Hapus ditolak bila sudah ada progress (`409 HAS_PROGRESS`), kecuali superadmin. |
| `POST /api/okr/objectives/{id}/key-results` | admin_nasional+ | Body `{ title, measureType, unit?, dataSource, fieldId?, annualKeyResultId?, baseline, target, direction, weight }`. |
| `PATCH /api/okr/key-results/{id}` · `DELETE` | admin_nasional+ | — |
| `PUT /api/okr/key-results/{id}/breakdown` | admin_nasional+ | Body `{ quarters: [{ quarter, target, weight?, note? }] }` → ganti seluruh breakdown KR tahunan; respons menyertakan `sumTarget`, `annualTarget`, `diff`. |
| `PUT /api/okr/progress` | admin wilayah (scope) / admin_nasional+ | Body `{ keyResultId, regionCode, currentValue, note?, evidenceUrl? }`. Server hitung `progressPct` & `status`. `403 OUT_OF_SCOPE`, `400 REGION_LEVEL_MISMATCH`, `409 PERIOD_CLOSED`. |
| `GET /api/okr/progress` | admin wilayah+ | Query `keyResultId` atau `periodId&region`. |
| `GET /api/okr/leaderboard` | admin wilayah+ | Query `periodId`, `level=provinsi\|kabkota`, `region?` (filter provinsi untuk papan kabkota), `limit?`. Respons `{ data: { period, level, refreshedAt, rows: [{ rank, regionCode, regionName, score, objectivesScored }] } }`. |
| `POST /api/okr/leaderboard/refresh` | superadmin / admin_nasional | `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_okr_leaderboard` → `{ data: { refreshedAt } }`. |

Contoh `PUT /api/okr/progress`:

```json
{ "keyResultId": 42, "regionCode": "32.04", "currentValue": 180, "note": "Data per 31 Maret", "evidenceUrl": "https://.../bukti.pdf" }
```

Respons: `{ "data": { "keyResultId": 42, "regionCode": "32.04", "currentValue": 180, "target": 200, "progressPct": 90, "status": "on_track", "updatedAt": "..." } }`.

Kode error tambahan (berlaku umum): `422 FIELD_REQUIRED`, `409 FIELD_TYPE_IMMUTABLE`, `409 HAS_VALUES`, `409 HAS_PROGRESS`, `409 PERIOD_CLOSED`, `400 REGION_LEVEL_MISMATCH`.

## 10. Utilitas Internal

| Method & Path | Auth | Keterangan |
|---|---|---|
| `GET /api/health` | publik | `{ data: { ok: true, db: "up", time } }` — `SELECT 1`; jangan bocorkan versi/stack |
| `POST /api/cron/refresh-stats` | `Authorization: Bearer ${CRON_SECRET}` atau sesi `superadmin` | **Opsional** — `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_stats_kecamatan` dan `mv_okr_leaderboard`; juga bisa dipicu otomatis pasca-mutasi (debounce) atau tombol admin "Segarkan Statistik"/"Segarkan Leaderboard" → `{ data: { refreshedAt } }`. Tanpa cron pun aplikasi tetap berjalan. |
| `GET /api/cron/cleanup` | `Authorization: Bearer ${CRON_SECRET}` | **Opsional** — hapus `otp_codes` kedaluwarsa > 24 jam, `sessions` expired > 7 hari, `login_rate_limits` window lama → `{ data: { deleted } }`. Tanpa ini, pembersihan dilakukan lazy saat query auth. |

---

## 11. Contoh Pemanggilan (Client Component)

```ts
// peta: ambil titik dalam viewport
const res = await fetch(`/api/locations?bbox=${w},${s},${e},${n}&type=mosque`, { credentials: "same-origin" });
const { data, error } = await res.json();
if (error) throw new Error(error.message);
```

```ts
// tambah lokasi
const res = await fetch("/api/locations", {
  method: "POST", headers: { "Content-Type": "application/json" },
  credentials: "same-origin",
  body: JSON.stringify(input),
});
if (res.status === 400) { const { error } = await res.json(); /* tampilkan error.details */ }
```
