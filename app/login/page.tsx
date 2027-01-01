"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, KeyRound, Mail, RefreshCw, ShieldCheck } from "lucide-react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";

  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal mengirim kode OTP.");
        return;
      }
      setStep("otp");
      setCooldown(60);
      setInfo(
        `Jika email ${email.trim()} terdaftar dan aktif, kode OTP 6 digit telah dikirim. Cek kotak masuk atau folder spam.`
      );
    } catch {
      setError("Terjadi kesalahan jaringan. Coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length !== 6) {
      setError("Masukkan 6 digit kode OTP.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Kode OTP tidak valid.");
        return;
      }
      router.replace(nextPath.startsWith("/") ? nextPath : "/");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan saat verifikasi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-body)] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-7 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#10B981] to-[#059669] text-base font-extrabold text-white shadow-md">
            JC
          </div>
          <div>
            <h1 className="font-[family-name:var(--font-cabin)] text-xl font-bold text-[var(--heading-text)]">
              Jejak Cahaya
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Sistem Pemetaan Spasial Nasional (SPSN)
            </p>
          </div>
        </div>

        <div className="mb-5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            Login Aman Tanpa Password (Email OTP)
          </div>
          <p className="mt-1 opacity-90">
            Khusus akun internal yang terdaftar. Masukkan email Anda untuk menerima kode verifikasi 6 digit.
          </p>
        </div>

        {step === "email" ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-muted)]">
                Alamat Email Terdaftar
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@domain.id"
                  className="h-11 w-full rounded-xl border border-[var(--border-color)] bg-[var(--input-bg)] pl-10 pr-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-sm font-semibold text-white shadow-[0_4px_14px_rgba(16,185,129,0.3)] transition hover:opacity-95 disabled:opacity-50"
            >
              {loading ? "Mengirim OTP..." : "Kirim Kode OTP"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            {info && (
              <div className="flex items-start gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2.5 text-xs text-sky-700 dark:text-sky-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{info}</span>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-muted)]">
                Kode OTP 6 Digit
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  autoFocus
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="123456"
                  className="h-12 w-full rounded-xl border border-[var(--border-color)] bg-[var(--input-bg)] pl-10 pr-3 text-center text-xl font-bold tracking-[0.4em] text-[var(--heading-text)] outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] text-sm font-semibold text-white shadow-[0_4px_14px_rgba(16,185,129,0.3)] transition hover:opacity-95 disabled:opacity-50"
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
                }}
                className="font-medium text-[var(--text-muted)] hover:text-[var(--heading-text)]"
              >
                ← Ganti Email
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={(e) => void handleRequestOtp(e)}
                className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline disabled:opacity-50 dark:text-emerald-400"
              >
                <RefreshCw className="h-3 w-3" />
                {cooldown > 0 ? `Kirim ulang (${cooldown}d)` : "Kirim Ulang OTP"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-body)]" />}>
      <LoginForm />
    </Suspense>
  );
}
