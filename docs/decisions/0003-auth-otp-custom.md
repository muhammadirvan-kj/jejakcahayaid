# ADR-0003 — Auth OTP Custom via Resend (Invite-Only), Bukan Neon Auth

- **Status:** Diterima
- **Konteks:** Aplikasi internal dengan pengguna terbatas (admin, kontributor, viewer). Vercel/Neon Marketplace sudah menyediakan `NEON_AUTH_*`, tetapi alur invite-only + OTP email sederhana lebih mudah dikontrol dan diaudit.

## Keputusan
Auth custom:
- **Tanpa password.** Pengguna dibuat lewat undangan admin (`POST /api/users/invite`, `is_active = true`, `is_active` dicek saat login & lookup sesi).
- `POST /api/auth/otp` membuat OTP 6 digit (acak kriptografis, disimpan sebagai HMAC-SHA256 dengan `OTP_SECRET`, berlaku 10 menit, sekali pakai, attempts maks 5, kode lama diinvalidasi), kirim via **Resend**. Respons selalu `{ ok: true }` untuk email valid (tidak membocorkan keberadaan akun).
- Rate limit di tabel `login_rate_limits` (per email & IP).
- Env `NEON_AUTH_*` dibiarkan tetapi tidak dipakai aplikasi.

## Konsekuensi
- Positif: kendali penuh alur undangan, audit, rate limit; tidak bergantung pada SDK auth eksternal.
- Negatif: kami memiliki seluruh permukaan keamanan (hash, expiry, rate limit, sesi) — wajib unit test & review; deliverability email bergantung domain Resend yang terverifikasi.
