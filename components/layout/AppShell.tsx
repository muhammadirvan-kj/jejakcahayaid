"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  MapPin,
  SlidersHorizontal,
  Target,
  Users,
  Menu,
  X,
  Sun,
  Moon,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_GROUPS = [
  {
    title: "Utama",
    items: [
      { href: "/", label: "Ringkasan Nasional", icon: LayoutDashboard },
    ],
  },
  {
    title: "Spasial & Direktori",
    items: [
      { href: "/direktori/mosque", label: "Direktori Masjid", icon: Building2 },
      { href: "/peta", label: "Peta Sebaran", icon: MapPin },
    ],
  },
  {
    title: "Tata Kelola",
    items: [
      { href: "/pengaturan/field-dinamis", label: "Field Dinamis", icon: SlidersHorizontal },
      { href: "/okr", label: "OKR & Target 2027", icon: Target },
      { href: "/pengguna", label: "Akun Workspace", icon: Users },
    ],
  },
];

const PAGE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/": {
    title: "Ringkasan Nasional",
    subtitle: "Pantauan basis data wilayah, masjid SIMAS, dan kesiapan program",
  },
  "/direktori/mosque": {
    title: "Direktori Masjid (SIMAS)",
    subtitle: "320.293 data staging dengan filter wilayah bertingkat & preview foto",
  },
  "/peta": {
    title: "Peta Sebaran Spasial",
    subtitle: "Visualisasi koordinat hasil pengayaan API detail SIMAS",
  },
  "/pengaturan/field-dinamis": {
    title: "Field Dinamis & IPMI",
    subtitle: "Skema atribut khusus per segmen, levelisasi 5 level, dan 8 dimensi IPMI",
  },
  "/okr": {
    title: "OKR & Target Wilayah 2027",
    subtitle: "Periode tahunan & kuartalan tertaut ke indikator field dinamis",
  },
  "/pengguna": {
    title: "Akun Google Workspace",
    subtitle: "Daftar seed admin provinsi, kab/kota (Jabar & Jatim), dan superadmin",
  },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
  };

  const pageMeta = PAGE_TITLES[pathname] ?? {
    title: "Jejak Cahaya",
    subtitle: "Pemetaan Spasial Nasional",
  };

  return (
    <div className="flex min-h-screen bg-[var(--bg-main)] text-[var(--text-main)]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar (dark gradient in both themes, matching prototype) */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[272px] flex-col border-r border-slate-800/80 bg-gradient-to-b from-[#0F172A] to-[#090E1A] text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-[68px] items-center justify-between border-b border-slate-800/80 px-5">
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

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {group.title}
              </div>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setSidebarOpen(false)}
                        className={cn(
                          "flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[14px] font-medium transition-colors",
                          active
                            ? "bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
                            : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          <div className="flex items-center gap-2.5 rounded-xl bg-slate-800/50 px-3 py-2.5 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <div className="truncate font-semibold text-white">
                Mode Superadmin
              </div>
              <div className="truncate text-[11px] text-slate-400">
                Fase 2 (stub auth aktif)
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)] lg:hidden"
              aria-label="Buka menu"
            >
              <Menu className="h-5 w-5" />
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
            <span className="hidden rounded-full border border-indigo-500/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-300 sm:inline-flex">
              Superadmin
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
