import { ShieldCheck, Mail, Globe2, UserCircle, KeyRound } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ROLE_LABELS: Record<string, string> = {
  superadmin: "Superadmin Nasional",
  admin_nasional: "Admin Nasional",
  admin_provinsi: "Admin Provinsi",
  admin_kabkota: "Admin Kab/Kota",
  kontributor: "Kontributor Lapangan",
  viewer: "Viewer (Read-Only)",
};

export default async function ProfilSayaPage() {
  const user = await getCurrentUser();

  return (
    <div className="space-y-6">
      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
            <UserCircle className="h-9 w-9" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[var(--heading-text)]">
              {user.name}
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
              {ROLE_LABELS[user.role] ?? user.role}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
              <Mail className="h-4 w-4 text-emerald-500" />
              Email Akun
            </div>
            <p className="mt-2 text-sm font-semibold text-[var(--heading-text)]">
              {user.email}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
              <ShieldCheck className="h-4 w-4 text-sky-500" />
              Peran (RBAC)
            </div>
            <p className="mt-2 text-sm font-semibold text-[var(--heading-text)]">
              {user.role}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
              <Globe2 className="h-4 w-4 text-indigo-500" />
              Cakupan Wilayah
            </div>
            <p className="mt-2 text-sm font-semibold text-[var(--heading-text)]">
              {user.region_code ?? "Seluruh Indonesia (Nasional)"}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-emerald-500" />
          <h3 className="text-base font-bold text-[var(--heading-text)]">
            Keamanan &amp; Sesi Autentikasi
          </h3>
        </div>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Saat ini aplikasi berjalan dalam{" "}
          <strong className="text-[var(--heading-text)]">
            Mode Superadmin Fase 2 (tanpa login)
          </strong>{" "}
          untuk memudahkan audit dan pengisian data awal. Pada Fase 4, sesi akan
          menggunakan OTP 6 digit via Resend (invite-only) dengan cookie{" "}
          <code>__Host-jc_session</code> (HttpOnly, Secure, 8 jam).
        </p>
      </section>
    </div>
  );
}
