import { redirect } from "next/navigation";
import {
  CheckCircle2,
  Database,
  Lock,
  Server,
  ShieldAlert,
} from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { isNationalAdmin } from "@/lib/permissions";
import { getOverviewStats } from "@/db/queries/stats";
import { getAutoVerifyNewLocations } from "@/db/queries/settings";
import { SystemPolicyCard } from "@/components/pengaturan/SystemPolicyCard";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function KonfigurasiSistemPage() {
  const user = await getSessionUser();
  if (!user || !isNationalAdmin(user)) {
    redirect("/");
  }
  let dbConnected = false;
  let autoVerifyNewLocations = true;
  let stats = {
    regions: 0,
    users: 0,
    simas_total: 0,
    locations_total: 0,
    field_definitions: 0,
    okr_objectives: 0,
  };

  try {
    const [overview, autoVer] = await Promise.all([
      getOverviewStats(),
      getAutoVerifyNewLocations(),
    ]);
    stats = overview.stats;
    autoVerifyNewLocations = autoVer;
    dbConnected = true;
  } catch (err) {
    console.error("KonfigurasiSistem DB check error:", err);
  }

  const securityChecks = [
    {
      label: "robots.txt (Disallow: /)",
      status: "Aktif",
      detail: "app/robots.ts memblokir semua crawler",
    },
    {
      label: "Header X-Robots-Tag",
      status: "Aktif",
      detail: "noindex, nofollow, noarchive di semua route",
    },
    {
      label: "Metadata Robots HTML",
      status: "Aktif",
      detail: "index: false, follow: false, nocache: true",
    },
    {
      label: "Raw SQL Terpusat & RBAC Scope",
      status: "Aktif",
      detail: "db/queries/*.ts (server-only) + assertRegionScope",
    },
  ];

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
            <Database className="h-4 w-4 text-emerald-500" />
            Database Neon Postgres
          </div>
          <p className="mt-2 text-lg font-bold text-[var(--heading-text)]">
            {dbConnected ? "Terhubung" : "Tidak Terhubung"}
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {formatNumber(stats.locations_total)} locations ·{" "}
            {formatNumber(stats.simas_total)} SIMAS staging
          </p>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
            <Lock className="h-4 w-4 text-sky-500" />
            Mode Autentikasi
          </div>
          <p className="mt-2 text-lg font-bold text-[var(--heading-text)]">
            Fase 2 (Tanpa Login)
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {formatNumber(stats.users)} akun Workspace siap untuk OTP Fase 4
          </p>
        </div>

        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase text-[var(--text-muted)]">
            <Server className="h-4 w-4 text-indigo-500" />
            Master Data &amp; Skema
          </div>
          <p className="mt-2 text-lg font-bold text-[var(--heading-text)]">
            {formatNumber(stats.regions)} Wilayah
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {formatNumber(stats.field_definitions)} field dinamis ·{" "}
            {formatNumber(stats.okr_objectives)} OKR aktif
          </p>
        </div>
      </section>

      <SystemPolicyCard initialAutoVerify={autoVerifyNewLocations} />

      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-emerald-500" />
          <h3 className="text-base font-bold text-[var(--heading-text)]">
            Status Proteksi Aplikasi Internal
          </h3>
        </div>
        <div className="mt-4 divide-y divide-[var(--table-border)]">
          {securityChecks.map((item) => (
            <div
              key={item.label}
              className="flex flex-wrap items-center justify-between gap-2 py-3"
            >
              <div>
                <p className="text-sm font-semibold text-[var(--heading-text)]">
                  {item.label}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {item.detail}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-500">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {item.status}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
