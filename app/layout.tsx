import type { Metadata } from "next";
import { headers } from "next/headers";
import { Albert_Sans, Cabin } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { ConfirmProvider } from "@/components/ui/ConfirmModal";
import { Toaster } from "sonner";

const cabin = Cabin({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-cabin",
});

const albertSans = Albert_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-albert-sans",
});

export const metadata: Metadata = {
  title: "Jejak Cahaya — Pemetaan Spasial Nasional",
  description:
    "Platform pemetaan spasial nasional, levelisasi masjid, dan OKR wilayah Indonesia.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Membaca headers membuat semua halaman dirender dinamis sehingga nonce CSP
  // dari middleware selalu tersedia untuk inline script Next.js.
  await headers();
  return (
    <html
      lang="id"
      data-theme="light"
      className={`${cabin.variable} ${albertSans.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-[var(--bg-main)] text-[var(--text-main)]">
        <ConfirmProvider>
          <AppShell>{children}</AppShell>
          <Toaster position="top-right" richColors closeButton />
        </ConfirmProvider>
      </body>
    </html>
  );
}
