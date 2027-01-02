"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  GraduationCap,
  BookOpen,
  School,
  Store,
  HeartHandshake,
  Map,
  MapPin,
  PlusCircle,
  CheckSquare,
  Globe2,
  BarChart3,
  SlidersHorizontal,
  Target,
  Users,
  Menu,
  X,
  Sun,
  Moon,
  ShieldCheck,
  Settings,
  UserCircle,
  PanelLeftClose,
  PanelLeftOpen,
  UsersRound,
  Briefcase,
  Handshake,
  KeyRound,
  LogOut,
  UserCheck,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/ConfirmModal";

const SUPERADMIN_ONLY_PATHS = [
  "/pengaturan/field-dinamis",
  "/pengaturan/jabatan-sdm",
  "/pengaturan/wilayah",
  "/pengaturan/sistem",
  "/pengaturan/mcp",
];

const USER_MANAGE_PATHS = ["/pengguna"];

function isNationalAdminRole(role?: string | null): boolean {
  return role === "superadmin" || role === "admin_nasional";
}

function canManageUsersRole(role?: string | null): boolean {
  return isNationalAdminRole(role) || role === "admin_provinsi";
}

function formatRoleLabel(role?: string | null): string {
  switch (role) {
    case "superadmin":
      return "Superadmin";
    case "admin_nasional":
      return "Admin Nasional";
    case "admin_provinsi":
      return "Admin Provinsi";
    case "admin_kabkota":
      return "Admin Kab/Kota";
    case "kontributor":
      return "Kontributor";
    case "viewer":
      return "Viewer";
    default:
      return "Pengguna";
  }
}

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    superAdminOnly?: boolean;
    provAndAbove?: boolean;
  }>;
}> = [
  {
    title: "Utama",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
    ],
  },
  {
    title: "Peta Spasial",
    items: [
      { href: "/peta/mosque", label: "Peta Masjid", icon: MapPin },
      { href: "/peta/school", label: "Peta Sekolah", icon: GraduationCap },
      { href: "/peta/pesantren", label: "Peta Pesantren", icon: BookOpen },
      { href: "/peta/university", label: "Peta Kampus", icon: School },
      { href: "/peta/business", label: "Peta Bisnis", icon: Store },
      { href: "/peta/ngo", label: "Peta NGO", icon: HeartHandshake },
    ],
  },
  {
    title: "Direktori Data",
    items: [
      { href: "/direktori/mosque", label: "Direktori Masjid", icon: Building2 },
      { href: "/direktori/school", label: "Direktori Sekolah", icon: GraduationCap },
      { href: "/direktori/pesantren", label: "Direktori Pesantren", icon: BookOpen },
      { href: "/direktori/university", label: "Direktori Kampus", icon: School },
      { href: "/direktori/business", label: "Direktori Bisnis", icon: Store },
      { href: "/direktori/ngo", label: "Direktori NGO", icon: HeartHandshake },
    ],
  },
  {
    title: "Kontribusi",
    items: [
      { href: "/tugas/marking", label: "Tugas & Marking", icon: CheckSquare },
      { href: "/kontribusi/tambah", label: "Tambah Lokasi", icon: PlusCircle },
      { href: "/kontribusi/antrian", label: "Antrian Verifikasi", icon: CheckSquare },
      { href: "/sdm", label: "Data SDM Wilayah", icon: UsersRound },
      { href: "/kolaborasi", label: "Data Kolaborasi", icon: Handshake },
    ],
  },
  {
    title: "Analitik & Wilayah",
    items: [
      { href: "/deep-dive", label: "Deep-Dive Wilayah", icon: Globe2 },
      { href: "/analitik", label: "Analitik & Export", icon: BarChart3 },
      { href: "/okr", label: "OKR & Leaderboard", icon: Target },
    ],
  },
  {
    title: "Pengaturan",
    items: [
      { href: "/pengaturan/field-dinamis", label: "Field Dinamis", icon: SlidersHorizontal, superAdminOnly: true },
      { href: "/pengaturan/jabatan-sdm", label: "Master Jabatan SDM", icon: Briefcase, superAdminOnly: true },
      { href: "/pengaturan/wilayah", label: "Master Wilayah", icon: Map, superAdminOnly: true },
      { href: "/pengaturan/sistem", label: "Konfigurasi Sistem", icon: Settings, superAdminOnly: true },
      { href: "/pengaturan/mcp", label: "Akses MCP Partner", icon: KeyRound, superAdminOnly: true },
      { href: "/pengguna", label: "Akun Workspace", icon: Users, provAndAbove: true },
      { href: "/profil", label: "Profil Saya", icon: UserCircle },
    ],
  },
];

function resolvePageMeta(pathname: string): { title: string; subtitle: string } {
  if (pathname === "/") {
    return {
      title: "Dashboard",
      subtitle: "Statistik interaktif, scorecard, dan sebaran data sesuai cakupan wilayah",
    };
  }
  if (pathname.startsWith("/tugas/marking")) {
    return {
      title: "Tugas & Marking Levelisasi",
      subtitle: "Tandai masjid via tabel atau peta, lengkapi IPMI, dan pantau ketercapaian OKR",
    };
  }
  if (pathname.startsWith("/peta")) {
    return {
      title: "Peta Spasial",
      subtitle: "Sebaran koordinat & kesiapan data per segmen",
    };
  }
  if (pathname === "/direktori/mosque") {
    return {
      title: "Direktori Masjid",
      subtitle: "Data masjid utama (locations) & tab data staging SIMAS Kemenag",
    };
  }
  if (pathname.startsWith("/direktori/")) {
    return {
      title: "Direktori Segmen",
      subtitle: "Data lokasi dari tabel utama locations",
    };
  }
  if (pathname === "/kontribusi/tambah") {
    return {
      title: "Tambah Lokasi Baru",
      subtitle: "Input lokasi 6 segmen beserta atribut field dinamis",
    };
  }
  if (pathname === "/kontribusi/antrian") {
    return {
      title: "Antrian Verifikasi",
      subtitle: "Tinjau, setujui, minta revisi, atau tolak kontribusi lokasi",
    };
  }
  if (pathname === "/deep-dive") {
    return {
      title: "Deep-Dive Wilayah",
      subtitle: "Drill-down progres pendataan per provinsi & kabupaten/kota",
    };
  }
  if (pathname === "/analitik") {
    return {
      title: "Analitik & Export",
      subtitle: "Agregat tipologi masjid, progres koordinat, dan unduh Excel (.xlsx)",
    };
  }
  if (pathname === "/pengaturan/wilayah") {
    return {
      title: "Master Wilayah",
      subtitle: "Kelola data referensi wilayah Provinsi, Kab/Kota, Kecamatan, dan Desa/Kelurahan",
    };
  }
  if (pathname === "/pengaturan/field-dinamis") {
    return {
      title: "Field Dinamis & IPMI",
      subtitle: "Kelola field kustom per segmen tanpa ALTER TABLE",
    };
  }
  if (pathname === "/pengaturan/sistem") {
    return {
      title: "Konfigurasi Sistem",
      subtitle: "Status database, proteksi internal noindex, dan pengaturan platform",
    };
  }
  if (pathname === "/pengaturan/mcp") {
    return {
      title: "Akses MCP Partner",
      subtitle: "Kelola API key Remote MCP Server (read-only) dan audit log integrasi pihak luar",
    };
  }
  if (pathname === "/profil") {
    return {
      title: "Profil Saya",
      subtitle: "Informasi akun, peran RBAC, dan cakupan wilayah aktif",
    };
  }
  if (pathname === "/okr") {
    return {
      title: "OKR & Leaderboard 2027",
      subtitle: "Periode tahunan & kuartalan tertaut ke indikator field dinamis",
    };
  }
  if (pathname === "/pengguna") {
    return {
      title: "Akun Google Workspace",
      subtitle: "Seed admin provinsi, kab/kota (Jabar & Jatim), dan superadmin",
    };
  }
  if (pathname === "/sdm") {
    return {
      title: "Data SDM Wilayah",
      subtitle: "Pendataan SDM tingkat provinsi & kabupaten/kota by name, kontak, dan jabatan",
    };
  }
  if (pathname === "/kolaborasi") {
    return {
      title: "Data Kolaborasi",
      subtitle: "Pendataan mitra lembaga kolaborasi (KO / WA / MA) berjenjang Nasional, Provinsi, & Kota/Kabupaten",
    };
  }
  if (pathname === "/pengaturan/jabatan-sdm") {
    return {
      title: "Master Jabatan SDM",
      subtitle: "Atur daftar jabatan SDM seragam oleh Superadmin",
    };
  }
  if (pathname.startsWith("/lokasi/")) {
    return {
      title: "Detail Lokasi",
      subtitle: "Profil lengkap, level masjid, skor IPMI, field dinamis, dan galeri foto",
    };
  }
  return {
    title: "Jejak Cahaya",
    subtitle: "Pemetaan Spasial Nasional",
  };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const confirm = useConfirm();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [authUser, setAuthUser] = useState<{
    name: string;
    email: string;
    role: string;
    region_code: string | null;
    region_name?: string | null;
  } | null>(null);
  const [impersonator, setImpersonator] = useState<{
    id: number;
    name: string;
    email: string;
    role: string;
  } | null>(null);
  const [exitingImpersonate, setExitingImpersonate] = useState(false);

  useEffect(() => {
    if (pathname === "/login") return;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.user) setAuthUser(j.user);
        setImpersonator(j?.impersonator ?? null);
      })
      .catch(() => {});
  }, [pathname]);

  const handleExitImpersonate = async () => {
    setExitingImpersonate(true);
    try {
      const res = await fetch("/api/auth/impersonate", { method: "DELETE" });
      if (res.ok) {
        window.location.href = "/pengguna";
      }
    } finally {
      setExitingImpersonate(false);
    }
  };

  const handleLogout = async () => {
    const ok = await confirm({
      title: "Konfirmasi Keluar (Logout)",
      description: "Apakah Anda yakin ingin keluar dari sesi akun ini?",
      confirmLabel: "Ya, Keluar",
      cancelLabel: "Tidak",
      variant: "danger",
    });
    if (!ok) return;
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  };

  if (pathname === "/login") {
    return <>{children}</>;
  }

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
  };

  const pageMeta = resolvePageMeta(pathname);
  const canAccessSuperAdmin = isNationalAdminRole(authUser?.role);
  const canAccessUserManage = canManageUsersRole(authUser?.role);
  const isSuperAdminRoute = SUPERADMIN_ONLY_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
  const isUserManageRoute = USER_MANAGE_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
  const isBlockedRoute =
    Boolean(authUser) &&
    ((isSuperAdminRoute && !canAccessSuperAdmin) ||
      (isUserManageRoute && !canAccessUserManage));

  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.superAdminOnly) return canAccessSuperAdmin;
      if (item.provAndAbove) return canAccessUserManage;
      return true;
    }),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="flex min-h-screen bg-[var(--bg-main)] text-[var(--text-main)]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex h-screen w-[272px] shrink-0 flex-col border-r border-slate-800/80 bg-gradient-to-b from-[#0F172A] to-[#090E1A] text-slate-100 transition-all duration-200 lg:sticky lg:top-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          !desktopSidebarOpen && "lg:hidden"
        )}
      >
        <div className="flex h-[68px] shrink-0 items-center justify-between border-b border-slate-800/80 px-5">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#10B981] to-[#059669] text-sm font-bold text-white shadow-[0_2px_10px_rgba(16,185,129,0.35)]">
              JC
            </div>
            <div>
              <div className="font-[family-name:var(--font-cabin)] text-base font-bold leading-tight text-white">
                Jejak Cahaya
              </div>
              <div className="text-[11px] text-slate-400">
                Pemetaan Spasial Nasional
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {visibleNavGroups.map((group) => (
            <div key={group.title}>
              <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.title}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname === item.href ||
                        pathname.startsWith(`${item.href}/`);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setSidebarOpen(false)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13.5px] font-medium transition-colors",
                          active
                            ? "bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
                            : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-slate-800/80 p-3 space-y-2">
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-800/50 px-3 py-2 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-white">
                {authUser?.name || "Pengguna"}
              </div>
              <div className="truncate text-[10px] text-slate-400">
                {authUser?.email || "Sesi Aktif"}
              </div>
              {authUser?.region_name && (
                <div className="mt-0.5 truncate text-[10px] font-semibold text-emerald-400">
                  {formatRoleLabel(authUser.role)} · {authUser.region_name}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-800/40 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-red-500/20 hover:text-red-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30">
          {impersonator && authUser && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-700/40 bg-amber-600 px-4 py-2 text-xs text-white shadow-sm sm:px-6">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 shrink-0 text-amber-100" />
                <span>
                  Mode Impersonate: sedang masuk sebagai{" "}
                  <strong className="font-bold text-white">{authUser.name}</strong> (
                  {formatRoleLabel(authUser.role)}
                  {authUser.region_name ? ` · ${authUser.region_name}` : ""}) — akun
                  asli:{" "}
                  <strong className="font-bold text-white">
                    {impersonator.name}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                disabled={exitingImpersonate}
                onClick={() => void handleExitImpersonate()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1 text-xs font-semibold text-amber-900 shadow-sm transition hover:bg-amber-50 disabled:opacity-60"
              >
                <Undo2 className="h-3.5 w-3.5" />
                {exitingImpersonate ? "Kembali..." : "Kembali ke Akun Asli"}
              </button>
            </div>
          )}
          <header className="flex h-[68px] shrink-0 items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)] lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setDesktopSidebarOpen((v) => !v)}
              className="hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-2 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)] lg:inline-flex"
              aria-label={desktopSidebarOpen ? "Sembunyikan sidebar" : "Tampilkan sidebar"}
              title={desktopSidebarOpen ? "Sembunyikan sidebar" : "Tampilkan sidebar"}
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <PanelLeftOpen className="h-4 w-4" />
              )}
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold leading-tight sm:text-xl">
                {pageMeta.title}
              </h1>
              <p className="hidden truncate text-xs text-[var(--text-muted)] sm:block">
                {pageMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card-subtle)] text-[var(--text-main)] transition-colors hover:bg-[var(--bg-hover)]"
              aria-label="Ganti tema"
              title="Ganti tema terang/gelap"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <span className="inline-flex max-w-[260px] truncate rounded-full border border-indigo-500/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-500 dark:text-indigo-300">
              {formatRoleLabel(authUser?.role)}
              {authUser?.region_name ? ` · ${authUser.region_name}` : ""}
            </span>
          </div>
        </header>
        </div>

        <main className="flex-1 p-4 sm:p-6">
          {isBlockedRoute ? (
            <div className="mx-auto my-12 max-w-md rounded-2xl border border-red-500/30 bg-[var(--bg-card)] p-6 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-500">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-bold text-[var(--heading-text)]">
                Akses Ditolak (403)
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                Halaman ini hanya dapat diakses oleh Superadmin atau Admin Nasional.
              </p>
              <Link
                href="/"
                className="mt-4 inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                Kembali ke Beranda
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
