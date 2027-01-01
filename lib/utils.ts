import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number | string | null | undefined): string {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) return "0";
  return new Intl.NumberFormat("id-ID").format(num);
}

/**
 * Mengubah path relatif foto SIMAS Kemenag (mis. `masjid-image/...`)
 * menjadi URL absolut `https://simas.kemenag.go.id/api/img/...`.
 */
export function resolveImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) {
    return trimmed;
  }
  const cleaned = trimmed
    .replace(/^\/?(image|storage)\//i, "")
    .replace(/^\/+/, "");
  return `https://simas.kemenag.go.id/api/img/${cleaned}`;
}
