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
  Layers,
  Lock,
  Mail,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

const TAGLINES = [
  "Satu titik data yang kamu verifikasi hari ini, menjadi jalan kebaikan bagi ribuan umat esok hari.",
  "Langkah kecil di wilayahmu adalah bagian besar dari kebangkitan ekosistem umat di seluruh nusantara.",
  "Terus menyalakan jejak cahaya — setiap masjid dan lembaga yang terpetakan membawa manfaat nyata.",
  "Data yang akurat lahir dari kepedulian. Terima kasih sudah menjaga amanah pemetaan ini.",
  "Bersama dari pusat hingga daerah, kita wujudkan pembinaan yang lebih terarah dan berdampak.",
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
      timeoutMs = 2400;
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

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeNextPath = getSafeNextPath(searchParams.get("next"));
  const typedCaption = useTypewriter(TAGLINES);

  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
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
      const json = await res.json();
      if (!res.ok) {
        setError({
          code: json.code,
          message: json.error || "Gagal mengirim kode OTP.",
        });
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
      const json = await res.json();
      if (!res.ok) {
        setError({
          code: json.code,
          message: json.error || "Kode OTP tidak valid.",
        });
        return;
      }
      router.replace(safeNextPath);
      router.refresh();
    } catch {
      setError({
        message: "Terjadi kesalahan jaringan saat memverifikasi kode OTP.",
      });
    } finally {
      setLoading(false);
    }
  };

  const isNotRegistered =
    error?.code === "EMAIL_NOT_REGISTERED" || error?.code === "ACCOUNT_INACTIVE";

  return (
    <div className="grid min-h-screen w-full grid-cols-1 lg:grid-cols-12">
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
      <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#047857] via-[#065F46] to-[#064E3B] px-6 py-8 text-white sm:px-10 lg:col-span-5 lg:px-10 lg:py-10 xl:col-span-4">
        {/* Dekorasi lingkaran lembut bergerak */}
        <div className="jc-float-slow pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-white/[0.06]" />
        <div className="jc-float-reverse pointer-events-none absolute -bottom-24 -right-12 h-72 w-72 rounded-full bg-emerald-300/[0.08]" />
        <div className="jc-float-slow pointer-events-none absolute right-8 top-28 h-24 w-24 rounded-full bg-white/[0.05]" />

        {/* Header Brand */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-base font-black tracking-tight text-[#065F46] shadow-lg">
              JC
            </div>
            <div>
              <span className="block font-[family-name:var(--font-cabin)] text-lg font-extrabold tracking-tight text-white">
                JEJAK CAHAYA
              </span>
              <span className="block text-[11px] font-medium tracking-wide text-emerald-100">
                Sistem Pemetaan Spasial Nasional
              </span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
            <Lock className="h-3 w-3" />
            Internal
          </span>
        </div>

        {/* Form Container */}
        <div className="relative z-10 mx-auto my-8 w-full max-w-md lg:my-0">
          <div className="mb-6 text-center lg:text-left">
            <h1 className="font-[family-name:var(--font-cabin)] text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Selamat Datang
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-emerald-50">
              Masuk ke portal SPSN menggunakan verifikasi{" "}
              <span className="font-semibold text-white">Email OTP</span> tanpa
              password.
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

                <button
                  type="submit"
                  disabled={loading || code.length !== 6}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-50"
                >
                  {loading ? "Memverifikasi..." : "Masuk ke Aplikasi"}
                  <ArrowRight className="h-4 w-4" />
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

          <p className="mt-4 text-center text-xs text-emerald-100/90">
            Belum memiliki akun atau mengalami kendala akses?{" "}
            <span className="font-semibold text-white">
              Hubungi Administrator SPSN.
            </span>
          </p>

          {/* MOBILE ONLY: Ornamen animasi bergerak + Auto-typing caption (seperti referensi mobile) */}
          <div className="mt-8 flex flex-col items-center lg:hidden">
            <div className="mb-4 flex items-center justify-center gap-8 text-emerald-100/70">
              <div className="jc-float-slow flex flex-col items-center gap-1">
                <MapPin className="h-6 w-6 stroke-[1.5]" />
                <span className="text-[10px] font-mono tracking-wider">
                  38 PROV
                </span>
              </div>
              <div className="jc-float-reverse flex flex-col items-center gap-1">
                <Compass className="h-6 w-6 stroke-[1.5]" />
                <span className="text-[10px] font-mono tracking-wider">
                  SPASIAL
                </span>
              </div>
              <div className="jc-float-slow flex flex-col items-center gap-1">
                <BarChart3 className="h-6 w-6 stroke-[1.5]" />
                <span className="text-[10px] font-mono tracking-wider">
                  IPMI
                </span>
              </div>
            </div>
            <p className="min-h-[2.75rem] max-w-xs text-center text-sm font-semibold leading-snug text-white">
              {typedCaption}
              <span className="jc-cursor ml-0.5 inline-block font-normal text-emerald-200">
                |
              </span>
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 flex items-center justify-center text-[11px] text-emerald-100/80 lg:justify-between">
          <span>© 2027 Jejak Cahaya · SPSN</span>
          <span className="hidden lg:inline">Dilindungi Enkripsi & OTP</span>
        </div>
      </div>

      {/* PANEL KANAN: Desktop Visual Hero Showcase dengan Animasi & Auto-Typing */}
      <div className="relative hidden overflow-hidden bg-[#0B192C] lg:col-span-7 lg:flex lg:flex-col lg:justify-between xl:col-span-8">
        {/* Background gradient & spatial grid */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, rgba(16,185,129,0.28) 0%, transparent 45%), radial-gradient(circle at 80% 75%, rgba(14,165,233,0.22) 0%, transparent 50%), linear-gradient(135deg, #07131F 0%, #0D2538 50%, #062C2B 100%)",
          }}
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.25) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.25) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />

        {/* Top Coordinates Bar */}
        <div className="relative z-10 flex items-center justify-between px-10 pt-10 text-xs font-mono text-emerald-200/80">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-white/[0.05] px-3.5 py-1.5 backdrop-blur-md">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span>SPSN LIVE · 38 PROVINSI INDONESIA</span>
          </div>
          <div className="hidden items-center gap-4 xl:flex">
            <span>LAT -6.9175° S</span>
            <span>LNG 107.6191° E</span>
          </div>
        </div>

        {/* Center Spatial Network Graphic (Animated) */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-10">
          <div className="relative w-full max-w-2xl">
            {/* Vector Spatial Constellation & Nusantara Nodes */}
            <svg
              viewBox="0 0 800 360"
              className="w-full drop-shadow-[0_0_24px_rgba(16,185,129,0.25)]"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              {/* Orbit / Radar rings berputar lembut */}
              <circle
                cx="400"
                cy="180"
                r="145"
                stroke="rgba(52,211,153,0.22)"
                strokeDasharray="8 8"
                className="jc-orbit-spin"
              />
              <circle
                cx="400"
                cy="180"
                r="95"
                stroke="rgba(56,189,248,0.22)"
                strokeDasharray="5 7"
                className="jc-orbit-spin-rev"
              />

              {/* Garis koneksi antar titik spasial Nusantara (mengalir) */}
              <path
                d="M95 110 L175 165 L265 215 L360 225 L455 185 L555 160 L690 195"
                stroke="url(#jcLine)"
                strokeWidth="2"
                strokeDasharray="6 6"
                className="jc-dash-flow"
              />
              <path
                d="M175 165 L315 130 L455 185 L520 115 L635 140"
                stroke="rgba(56,189,248,0.45)"
                strokeWidth="1.5"
                strokeDasharray="4 6"
                className="jc-dash-flow"
              />
              <path
                d="M265 215 L315 130 L360 225 L490 250 L555 160"
                stroke="rgba(16,185,129,0.4)"
                strokeWidth="1.5"
              />

              {/* Titik-titik cahaya utama Nusantara */}
              {[
                { x: 95, y: 110, r: 6, label: "Aceh" },
                { x: 175, y: 165, r: 7, label: "Sumatera" },
                { x: 265, y: 215, r: 9, label: "Jawa Barat" },
                { x: 360, y: 225, r: 7, label: "Jawa Tengah & Timur" },
                { x: 315, y: 130, r: 6, label: "Kalimantan" },
                { x: 455, y: 185, r: 7, label: "Sulawesi" },
                { x: 490, y: 250, r: 5, label: "Bali & Nusra" },
                { x: 555, y: 160, r: 6, label: "Maluku" },
                { x: 690, y: 195, r: 7, label: "Papua" },
              ].map((node, idx) => (
                <g
                  key={node.label}
                  className={idx % 2 === 0 ? "jc-float-slow" : "jc-float-reverse"}
                >
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={node.r + 10}
                    fill="rgba(16,185,129,0.18)"
                  />
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={node.r}
                    fill="#34D399"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                </g>
              ))}

              <defs>
                <linearGradient id="jcLine" x1="95" y1="110" x2="690" y2="195">
                  <stop stopColor="#34D399" />
                  <stop offset="0.5" stopColor="#38BDF8" />
                  <stop offset="1" stopColor="#34D399" />
                </linearGradient>
              </defs>
            </svg>

            {/* 3 Feature Highlight Cards */}
            <div className="mt-4 grid grid-cols-3 gap-3.5">
              <div className="rounded-2xl border border-white/15 bg-white/[0.07] p-4 text-white backdrop-blur-md transition hover:bg-white/[0.11]">
                <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/20 text-emerald-300">
                  <MapPin className="h-4 w-4" />
                </div>
                <p className="text-sm font-bold">Peta Spasial Akurat</p>
                <p className="mt-0.5 text-xs text-slate-300">
                  Validasi koordinat 38 provinsi & 6 segmen entitas.
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/[0.07] p-4 text-white backdrop-blur-md transition hover:bg-white/[0.11]">
                <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-sky-400/20 text-sky-300">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <p className="text-sm font-bold">IPMI & OKR Wilayah</p>
                <p className="mt-0.5 text-xs text-slate-300">
                  Skor objektif 8 dimensi & leaderboard capaian real-time.
                </p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/[0.07] p-4 text-white backdrop-blur-md transition hover:bg-white/[0.11]">
                <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-violet-400/20 text-violet-300">
                  <Layers className="h-4 w-4" />
                </div>
                <p className="text-sm font-bold">Akses Berbasis Wilayah</p>
                <p className="mt-0.5 text-xs text-slate-300">
                  Kontrol peran Nasional, Provinsi, hingga Kab/Kota.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Auto-Typing Tagline (Mirip gaya referensi gambar 2) */}
        <div className="relative z-10 px-10 pb-10">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-emerald-300">
            <Compass className="h-3.5 w-3.5" />
            Jejak Cahaya Indonesia
          </div>
          <h2 className="min-h-[4.25rem] max-w-2xl font-[family-name:var(--font-cabin)] text-2xl font-bold leading-snug text-white xl:text-3xl">
            {typedCaption}
            <span className="jc-cursor ml-1 inline-block font-light text-emerald-300">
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
        <div className="min-h-screen bg-gradient-to-br from-[#047857] to-[#064E3B]" />
      }
    >
      <LoginForm />
    </Suspense>
  );
}
