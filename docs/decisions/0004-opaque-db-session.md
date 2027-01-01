# ADR-0004 — Sesi Opaque DB 8 Jam + Cookie `__Host-jc_session`

- **Status:** Diterima
- **Konteks:** Sesi harus mudah diimplementasikan, cepat (lookup ter-index), aman, dan bisa dicabut seketika (user dinonaktifkan / logout paksa).

## Keputusan
- Token acak 256-bit (base64url) di cookie `__Host-jc_session` — `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, `Max-Age=28800` (8 jam). Tidak ada data user di dalam cookie.
- DB menyimpan **SHA-256(token)** di `sessions.token_hash` (UNIQUE), `expires_at`, `revoked_at`, `ip_address`, `user_agent`, `last_seen_at`.
- Lookup sesi = satu query join `sessions` + `users` dengan syarat `revoked_at IS NULL`, `expires_at > NOW()`, `users.is_active = true`; di-cache per request dengan React `cache()`. `last_seen_at` diperbarui throttled (mis. ≥ 5 menit sejak terakhir) agar tidak menulis di setiap request.
- Logout mengisi `revoked_at`; nonaktifkan user langsung memutus semua sesi.

## Konsekuensi
- Positif: revocable, aman dari XSS (HttpOnly; token bukan JWT), implementasi sederhana, satu query ter-index.
- Negatif: setiap request terautentikasi menyentuh DB (cepat karena PK/unique index; region Neon dekat dengan Vercel).
