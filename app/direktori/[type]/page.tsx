import Link from "next/link";
import { notFound } from "next/navigation";
import { PlusCircle, MapPin } from "lucide-react";
import { query } from "@/lib/db";
import {
  ENTITY_CONFIG,
  STATUS_BADGE,
  type LocationType,
} from "@/lib/constants";

export const dynamic = "force-dynamic";

interface LocationRow {
  id: string;
  name: string;
  region_name: string | null;
  region_code: string;
  status: string;
  source: string;
  lat: string | null;
  lng: string | null;
}

export default async function DirektoriTypePage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  const meta = ENTITY_CONFIG[type as LocationType];
  if (!meta) notFound();

  let rows: LocationRow[] = [];
  try {
    const res = await query<LocationRow>(
      `SELECT l.id, l.name, r.name AS region_name, l.region_code, l.status, l.source, l.lat, l.lng
       FROM locations l
       LEFT JOIN regions r ON r.code = l.region_code
       WHERE l.type = $1
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 100`,
      [type]
    );
    rows = res.rows;
  } catch (err) {
    console.error("Direktori type error:", err);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div>
          <h2 className="text-base font-bold">Direktori {meta.plural}</h2>
          <p className="text-xs text-[var(--text-muted)]">{meta.shortDesc}</p>
        </div>
        <Link
          href={`/kontribusi/tambah?type=${type}`}
          className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <PlusCircle className="h-4 w-4" />
          Tambah {meta.label}
        </Link>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3">Nama</th>
                <th className="px-5 py-3">Wilayah</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Koordinat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                  >
                    Belum ada data {meta.label.toLowerCase()} di tabel{" "}
                    <code>locations</code>. Tambahkan lewat tombol{" "}
                    <strong>Tambah {meta.label}</strong>.
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const badge = STATUS_BADGE[r.status] ?? {
                  label: r.status,
                  className: "bg-slate-500/15 text-slate-300",
                };
                return (
                  <tr key={r.id} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-5 py-3 font-semibold text-[var(--heading-text)]">
                      {r.name}
                    </td>
                    <td className="px-5 py-3 text-[var(--text-muted)]">
                      {r.region_name ?? r.region_code}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-[var(--text-muted)]">
                      {r.lat && r.lng ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {Number(r.lat).toFixed(4)}, {Number(r.lng).toFixed(4)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
