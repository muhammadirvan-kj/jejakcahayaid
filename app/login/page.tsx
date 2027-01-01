"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

const TAGLINES = [
  "Menyalakan peradaban dari masjid dan lembaga umat menuju Indonesia Emas 2045.",
  "Setiap langkah kecil hari ini adalah pondasi generasi unggul dan berdaya untuk negeri.",
  "Dari Sabang sampai Merauke, bersama membangun ekosistem umat yang mandiri dan berkemajuan.",
  "Bukan sekadar peta dan angka — ini adalah ikhtiar nyata merajut masa depan Indonesia yang gemilang.",
  "Sinergi kebaikan di setiap wilayah, mengantarkan Indonesia melompat lebih jauh di 2045.",
];

/**
 * Validasi ketat parameter `next` agar kebal terhadap Open Redirect / Phishing.
 * Hanya mengizinkan path relatif internal yang diawali `/` tunggal.
 */
function getSafeNextPath(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /^\/[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    return "/";
  }
  return trimmed;
}

function useTypewriter(phrases: string[]) {
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [displayed, setDisplayed] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const current = phrases[phraseIndex] || "";
    let timeoutMs = isDeleting ? 22 : 42;

    if (!isDeleting && displayed === current) {
      timeoutMs = 2600;
      const timer = setTimeout(() => setIsDeleting(true), timeoutMs);
      return () => clearTimeout(timer);
    }

    if (isDeleting && displayed === "") {
      const timer = setTimeout(() => {
        setIsDeleting(false);
        setPhraseIndex((prev) => (prev + 1) % phrases.length);
      }, 350);
      return () => clearTimeout(timer);
    }

    const timer = setTimeout(() => {
      const nextLength = isDeleting
        ? displayed.length - 1
        : displayed.length + 1;
      setDisplayed(current.slice(0, nextLength));
    }, timeoutMs);

    return () => clearTimeout(timer);
  }, [displayed, isDeleting, phraseIndex, phrases]);

  return displayed;
}

/**
 * Ekstrak code & message secara aman dari response error API
 * (mendukung bentuk { error: { code, message } } maupun { error: string }).
 */
function parseApiError(
  json: unknown,
  fallback: string
): { code?: string; message: string } {
  if (json && typeof json === "object") {
    const obj = json as Record<string, unknown>;
    if (obj.error && typeof obj.error === "object") {
      const errObj = obj.error as Record<string, unknown>;
      return {
        code: typeof errObj.code === "string" ? errObj.code : undefined,
        message:
          typeof errObj.message === "string" && errObj.message.trim()
            ? errObj.message
            : fallback,
      };
    }
    if (typeof obj.error === "string" && obj.error.trim()) {
      return {
        code: typeof obj.code === "string" ? obj.code : undefined,
        message: obj.error,
      };
    }
    if (typeof obj.message === "string" && obj.message.trim()) {
      return {
        code: typeof obj.code === "string" ? obj.code : undefined,
        message: obj.message,
      };
    }
  }
  return { message: fallback };
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeNextPath = getSafeNextPath(searchParams.get("next"));
  const typedCaption = useTypewriter(TAGLINES);

  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifyStage, setVerifyStage] = useState<"idle" | "verifying" | "redirecting">("idle");
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<{ code?: string; message: string } | null>(
    null
  );
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanedEmail }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(parseApiError(json, "Gagal mengirim kode OTP."));
        return;
      }
      setStep("otp");
      setCooldown(60);
      setInfo(
        `Kode OTP 6 digit telah dikirim ke ${cleanedEmail}. Periksa kotak masuk atau folder spam Anda (berlaku 10 menit).`
      );
    } catch {
      setError({
        message:
          "Terjadi kesalahan jaringan. Periksa koneksi Anda lalu coba lagi.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = code.trim();
    if (cleanedCode.length !== 6) {
      setError({
        message: "Masukkan 6 digit kode OTP yang dikirim ke email Anda.",
      });
      return;
    }
    setLoading(true);
    setVerifyStage("verifying");
    setError(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: cleanedCode,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(parseApiError(json, "Kode OTP tidak valid."));
        setLoading(false);
        setVerifyStage("idle");
        return;
      }
      // Keep loading & show redirecting progress until browser navigates to homepage
      setVerifyStage("redirecting");
      window.location.assign(safeNextPath);
    } catch {
      setError({
        message: "Terjadi kesalahan jaringan saat memverifikasi kode OTP.",
      });
      setLoading(false);
      setVerifyStage("idle");
    }
  };

  const isNotRegistered =
    error?.code === "EMAIL_NOT_REGISTERED" || error?.code === "ACCOUNT_INACTIVE";

  return (
    <div className="relative grid min-h-screen w-full grid-cols-1 overflow-hidden bg-[#065F46] lg:grid-cols-12">
      <style>{`
        @keyframes jcFloatSlow {
          0%, 100% { transform: translateY(0px) translateX(0px); }
          50% { transform: translateY(-10px) translateX(4px); }
        }
        @keyframes jcFloatReverse {
          0%, 100% { transform: translateY(0px) translateX(0px); }
          50% { transform: translateY(8px) translateX(-5px); }
        }
        @keyframes jcOrbitSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes jcDashFlow {
          to { stroke-dashoffset: -40; }
        }
        @keyframes jcCursorBlink {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0; }
        }
        .jc-float-slow { animation: jcFloatSlow 6s ease-in-out infinite; }
        .jc-float-reverse { animation: jcFloatReverse 7.5s ease-in-out infinite; }
        .jc-orbit-spin { transform-origin: 400px 180px; animation: jcOrbitSpin 48s linear infinite; }
        .jc-orbit-spin-rev { transform-origin: 400px 180px; animation: jcOrbitSpin 34s linear infinite reverse; }
        .jc-dash-flow { animation: jcDashFlow 3.5s linear infinite; }
        .jc-cursor { animation: jcCursorBlink 0.9s step-end infinite; }
      `}</style>

      {/* PANEL KIRI (Desktop) & FULL VIEW (Mobile) */}
      <div className="relative z-20 flex flex-col justify-between overflow-hidden bg-gradient-to-r from-[#047857] via-[#065F46] to-[#065F46] px-6 py-8 text-white sm:px-10 lg:col-span-5 lg:px-10 lg:py-10 xl:col-span-4">
        {/* Dekorasi lingkaran lembut bergerak */}
        <div className="jc-float-slow pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/[0.07]" />
        <div className="jc-float-reverse pointer-events-none absolute -bottom-24 -right-12 h-72 w-72 rounded-full bg-emerald-300/[0.08]" />
        <div className="jc-float-slow pointer-events-none absolute right-8 top-28 h-24 w-24 rounded-full bg-white/[0.06]" />

        {/* Header Brand */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-base font-black tracking-tight text-[#065F46] shadow-lg">
              JC
            </div>
            <div>
              <span
                className="block font-[family-name:var(--font-cabin)] text-lg font-extrabold tracking-tight"
                style={{ color: "#FFFFFF" }}
              >
                JEJAK CAHAYA
              </span>
              <span
                className="block text-[11px] font-medium tracking-wide"
                style={{ color: "rgba(255,255,255,0.88)" }}
              >
                Sistem Pemetaan Spasial Nasional
              </span>
            </div>
          </div>
          <span
            className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-semibold backdrop-blur-sm"
            style={{ color: "#FFFFFF" }}
          >
            <Lock className="h-3 w-3" />
            Internal
          </span>
        </div>

        {/* Form Container */}
        <div className="relative z-10 mx-auto my-8 w-full max-w-md lg:my-0">
          <div className="mb-6 text-center lg:text-left">
            <h1
              className="font-[family-name:var(--font-cabin)] text-2xl font-extrabold tracking-tight sm:text-3xl"
              style={{ color: "#FFFFFF" }}
            >
              Selamat Datang
            </h1>
            <p
              className="mt-1.5 text-sm leading-relaxed"
              style={{ color: "rgba(255,255,255,0.92)" }}
            >
              Masuk ke portal SPSN menggunakan verifikasi{" "}
              <span className="font-bold" style={{ color: "#FFFFFF" }}>
                Email OTP
              </span>{" "}
              tanpa password.
            </p>
          </div>

          {/* Kartu Form Putih Solid — Kontras 100% Tajam */}
          <div className="rounded-2xl bg-white p-6 text-slate-900 shadow-2xl ring-1 ring-black/5">
            {/* Info Box Kontras Tinggi */}
            <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                Login Aman Tanpa Password (Email OTP)
              </div>
              <p className="mt-1 text-xs leading-relaxed text-emerald-800">
                Khusus akun internal yang terdaftar. Masukkan email Anda untuk
                menerima kode verifikasi 6 digit sekali pakai.
              </p>
            </div>

            {step === "email" ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Alamat Email Terdaftar
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      autoFocus
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="nama@domain.id"
                      className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs leading-relaxed ${
                      isNotRegistered
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-red-300 bg-red-50 text-red-900"
                    }`}
                  >
                    <AlertCircle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isNotRegistered ? "text-amber-600" : "text-red-600"
                      }`}
                    />
                    <div>
                      <p className="font-bold">
                        {isNotRegistered
                          ? "Email Belum Terdaftar / Nonaktif"
                          : "Gagal Mengirim OTP"}
                      </p>
                      <p className="mt-0.5 font-medium">{error.message}</p>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-50"
                >
                  {loading ? "Mengirim Kode OTP..." : "Kirim Kode OTP"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                {info && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-xs leading-relaxed text-sky-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                    <span className="font-medium">{info}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-otp"
                    className="mb-1.5 block text-xs font-bold text-slate-700"
                  >
                    Kode OTP 6 Digit
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      autoFocus
                      value={code}
                      onChange={(e) => {
                        setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                        if (error) setError(null);
                      }}
                      placeholder="123456"
                      className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-center text-xl font-extrabold tracking-[0.45em] text-slate-900 placeholder:text-slate-300 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 px-3.5 py-3 text-xs font-medium text-red-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{error.message}</span>
                  </div>
                )}

                {verifyStage !== "idle" && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                      <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                      <span>
                        {verifyStage === "verifying"
                          ? "Memverifikasi kode OTP..."
                          : "OTP valid! Menyiapkan sesi & membuka Dashboard..."}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-emerald-200/80">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all duration-700 ease-out"
                        style={{
                          width: verifyStage === "verifying" ? "48%" : "92%",
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] font-medium text-emerald-800/90">
                      {verifyStage === "verifying"
                        ? "Mohon tunggu sebentar, sedang mencocokkan kode keamanan."
                        : "Halaman utama sedang dimuat, mohon jangan tutup tab ini."}
                    </p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {verifyStage === "redirecting"
                        ? "Membuka Dashboard..."
                        : "Memverifikasi OTP..."}
                    </>
                  ) : (
                    <>
                      Masuk ke Aplikasi
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setCode("");
                      setError(null);
                      setInfo(null);
                    }}
                    className="font-semibold text-slate-600 transition hover:text-slate-900"
                  >
                    ← Ganti Email
                  </button>
                  <button
                    type="button"
                    disabled={cooldown > 0 || loading}
                    onClick={(e) => void handleRequestOtp(e)}
                    className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" />
                    {cooldown > 0
                      ? `Kirim ulang (${cooldown}d)`
                      : "Kirim Ulang OTP"}
                  </button>
                </div>
              </form>
            )}
          </div>

          <p
            className="mt-4 text-center text-xs"
            style={{ color: "rgba(255,255,255,0.9)" }}
          >
            Belum memiliki akun atau mengalami kendala akses?{" "}
            <span className="font-bold" style={{ color: "#FFFFFF" }}>
              Hubungi Administrator SPSN.
            </span>
          </p>

          {/* MOBILE ONLY: Ornamen animasi bergerak + Auto-typing caption Indonesia Emas 2045 */}
          <div className="mt-8 flex flex-col items-center lg:hidden">
            <div
              className="mb-4 flex items-center justify-center gap-8"
              style={{ color: "rgba(255,255,255,0.82)" }}
            >
              <div className="jc-float-slow flex flex-col items-center gap-1">
                <MapPin className="h-6 w-6 stroke-[1.5]" />
                <span className="text-[10px] font-mono tracking-wider">
                  38 PROV
                </span>
              </div>
              <div className="jc-float-reverse flex flex-col items-center gap-1">
                <Compass className="h-6 w-6 stroke-[1.5]" />
                <span className="text-[10px] font-mono tracking-wider">
                  2045
                </span>
              </div>
              <div className="jc-float-slow flex flex-col items-center gap-1">
                <BarChart3 className="h-6 w-6 stroke-[1.5]" />
                <span className="text-[10px] font-mono tracking-wider">
                  IPMI
                </span>
              </div>
            </div>
            <p
              className="min-h-[3.25rem] max-w-xs text-center text-sm font-semibold leading-snug"
              style={{ color: "#FFFFFF" }}
            >
              {typedCaption}
              <span
                className="jc-cursor ml-0.5 inline-block font-normal"
                style={{ color: "#A7F3D0" }}
              >
                |
              </span>
            </p>
          </div>
        </div>

        {/* Footer */}
        <div
          className="relative z-10 flex items-center justify-center text-[11px] lg:justify-between"
          style={{ color: "rgba(255,255,255,0.82)" }}
        >
          <span>© 2027 Jejak Cahaya · SPSN</span>
          <span className="hidden lg:inline">Menuju Indonesia Emas 2045</span>
        </div>
      </div>

      {/* PANEL KANAN: Desktop Photo Hero + Gradasi Kiri-ke-Kanan + Animasi Spasial + Auto-Typing */}
      <div className="relative hidden overflow-hidden lg:col-span-7 lg:flex lg:flex-col lg:justify-between xl:col-span-8">
        {/* Foto Editorial Asli */}
        <img
          src="/images/login-hero.jpg"
          alt="Masjid modern Indonesia bermandikan cahaya pagi menuju Indonesia Emas 2045"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />

        {/* Gradasi Menyatu Kiri-ke-Kanan (Seamless Blend dari panel Emerald kiri ke foto kanan) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, #065F46 0%, rgba(6,95,70,0.82) 14%, rgba(6,95,70,0.38) 38%, rgba(6,78,59,0.22) 72%, rgba(4,47,46,0.45) 100%)",
          }}
        />
        {/* Gradasi Bawah untuk Keterbacaan Caption Putih 100% */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(6,78,59,0.35) 0%, rgba(6,78,59,0.05) 45%, rgba(4,47,46,0.82) 100%)",
          }}
        />

        {/* Top Badge */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-8 pt-8 text-xs font-mono xl:px-10 xl:pt-10">
          <div
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-white/25 bg-black/25 px-3.5 py-1.5 backdrop-blur-md"
            style={{ color: "#FFFFFF" }}
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
            <span>INDONESIA EMAS 2045 · 38 PROVINSI</span>
          </div>
          <div
            className="hidden shrink-0 items-center gap-3 whitespace-nowrap rounded-full border border-white/20 bg-black/20 px-3.5 py-1.5 text-[11px] backdrop-blur-md xl:inline-flex"
            style={{ color: "rgba(255,255,255,0.9)" }}
          >
            <span>LAT -6.9175° S</span>
            <span>LNG 107.6191° E</span>
          </div>
        </div>

        {/* Center Subtle Animated Spatial Vector Overlay (Tanpa 3 Card) */}
        <div className="pointer-events-none relative z-10 flex flex-1 items-center justify-center px-10">
          <svg
            viewBox="0 0 800 360"
            className="w-full max-w-2xl opacity-75 drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)]"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <circle
              cx="400"
              cy="180"
              r="145"
              stroke="rgba(255,255,255,0.28)"
              strokeDasharray="8 8"
              className="jc-orbit-spin"
            />
            <circle
              cx="400"
              cy="180"
              r="95"
              stroke="rgba(167,243,208,0.35)"
              strokeDasharray="5 7"
              className="jc-orbit-spin-rev"
            />

            <path
              d="M95 110 L175 165 L265 215 L360 225 L455 185 L555 160 L690 195"
              stroke="rgba(255,255,255,0.75)"
              strokeWidth="1.75"
              strokeDasharray="6 6"
              className="jc-dash-flow"
            />
            <path
              d="M175 165 L315 130 L455 185 L520 115 L635 140"
              stroke="rgba(167,243,208,0.65)"
              strokeWidth="1.25"
              strokeDasharray="4 6"
              className="jc-dash-flow"
            />

            {[
              { x: 95, y: 110, r: 5 },
              { x: 175, y: 165, r: 6 },
              { x: 265, y: 215, r: 7 },
              { x: 360, y: 225, r: 6 },
              { x: 315, y: 130, r: 5 },
              { x: 455, y: 185, r: 6 },
              { x: 555, y: 160, r: 5 },
              { x: 690, y: 195, r: 6 },
            ].map((node, idx) => (
              <g
                key={idx}
                className={idx % 2 === 0 ? "jc-float-slow" : "jc-float-reverse"}
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r + 9}
                  fill="rgba(255,255,255,0.18)"
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.r}
                  fill="#FFFFFF"
                  stroke="#34D399"
                  strokeWidth="2"
                />
              </g>
            ))}
          </svg>
        </div>

        {/* Bottom Auto-Typing Tagline (100% Putih & Tajam) */}
        <div className="relative z-10 px-10 pb-10">
          <div
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest"
            style={{ color: "#A7F3D0" }}
          >
            <Compass className="h-3.5 w-3.5" />
            Jejak Cahaya · Indonesia Emas 2045
          </div>
          <h2
            className="min-h-[4.5rem] max-w-2xl font-[family-name:var(--font-cabin)] text-2xl font-extrabold leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)] xl:text-3xl"
            style={{ color: "#FFFFFF" }}
          >
            {typedCaption}
            <span
              className="jc-cursor ml-1 inline-block font-light"
              style={{ color: "#A7F3D0" }}
            >
              |
            </span>
          </h2>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-r from-[#047857] to-[#065F46]" />
      }
    >
      <LoginForm />
    </Suspense>
  );
}
