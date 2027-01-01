"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  Building2,
  MapPin,
} from "lucide-react";
import { STATUS_BADGE } from "@/lib/constants";
import { formatNumber } from "@/lib/utils";

interface RegionOption {
  code: string;
  name: string;
}

interface SimasRow {
  card: string;
  name: string;
  typologi: string;
  address: string | null;
  image_url: string | null;
  lat: string | null;
  lng: string | null;
  coord_quality: string;
  provinsi_raw: string;
  kabupaten_raw: string;
  kecamatan_raw: string;
  desa_code: string | null;
}

function MosqueThumb({ src, alt }: { src: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-card-subtle)] text-emerald-400/70">
        <Building2 className="h-5 w-5" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      loading="lazy"
      className="h-11 w-14 shrink-0 rounded-lg border border-[var(--border-color)] object-cover"
    />
  );
}

export default function SimasDirectoryPage() {
  const [rows, setRows] = useState<SimasRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [limit, setLimit] = useState(10);

  const [q, setQ] = useState("");
  const [provCode, setProvCode] = useState("");
  const [kabCode, setKabCode] = useState("");
  const [kecCode, setKecCode] = useState("");
  const [coordQuality, setCoordQuality] = useState("");

  const [provs, setProvs] = useState<RegionOption[]>([]);
  const [kabs, setKabs] = useState<RegionOption[]>([]);
  const [kecs, setKecs] = useState<RegionOption[]>([]);

  useEffect(() => {
    fetch("/api/regions")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setKabCode("");
    setKecCode("");
    setKabs([]);
    setKecs([]);
    if (!provCode) return;
    fetch(`/api/regions?parent=${encodeURIComponent(provCode)}`)
      .then((r) => r.json())
      .then((j) => setKabs(j.data ?? []))
      .catch(() => {});
  }, [provCode]);

  useEffect(() => {
    setKecCode("");
    setKecs([]);
    if (!kabCode) return;
    fetch(`/api/regions?parent=${encodeURIComponent(kabCode)}`)
      .then((r) => r.json())
      .then((j) => setKecs(j.data ?? []))
      .catch(() => {});
  }, [kabCode]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      sp.set("limit", String(limit));
      sp.set("offset", String(offset));
      if (q.trim()) sp.set("q", q.trim());
      if (provCode) sp.set("prov_code", provCode);
      if (kabCode) sp.set("kab_code", kabCode);
      if (kecCode) sp.set("kec_code", kecCode);
      if (coordQuality) sp.set("coord_quality", coordQuality);

      const res = await fetch(`/api/simas?${sp.toString()}`);
      const json = await res.json();
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [q, provCode, kabCode, kecCode, coordQuality, offset, limit]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 250);
    return () => clearTimeout(t);
  }, [loadData]);

  const selectClass =
    "h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="grid gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4 md:grid-cols-2 xl:grid-cols-5">
        <div className="relative xl:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-dim)]" />
          <input
            value={q}
            onChange={(e) => {
              setOffset(0);
              setQ(e.target.value);
            }}
            placeholder="Cari nama atau no. kartu..."
            className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] pl-9 pr-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
          />
        </div>

        <select
          value={provCode}
          onChange={(e) => {
            setOffset(0);
            setProvCode(e.target.value);
          }}
          className={selectClass}
        >
          <option value="">Semua Provinsi</option>
          {provs.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          value={kabCode}
          onChange={(e) => {
            setOffset(0);
            setKabCode(e.target.value);
          }}
          disabled={!provCode}
          className={`${selectClass} disabled:opacity-50`}
        >
          <option value="">Semua Kab/Kota</option>
          {kabs.map((k) => (
            <option key={k.code} value={k.code}>
              {k.name}
            </option>
          ))}
        </select>

        <select
          value={kecCode}
          onChange={(e) => {
            setOffset(0);
            setKecCode(e.target.value);
          }}
          disabled={!kabCode}
          className={`${selectClass} disabled:opacity-50`}
        >
          <option value="">Semua Kecamatan</option>
          {kecs.map((k) => (
            <option key={k.code} value={k.code}>
              {k.name}
            </option>
          ))}
        </select>

        <select
          value={coordQuality}
          onChange={(e) => {
            setOffset(0);
            setCoordQuality(e.target.value);
          }}
          className={selectClass}
        >
          <option value="">Semua Status Koordinat</option>
          <option value="ok">Akurat (ok)</option>
          <option value="missing">Belum Ada (missing)</option>
          <option value="duplicate">Duplikat</option>
          <option value="out_of_bounds">Luar Batas</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-14 px-4 py-3 text-center">No</th>
                <th className="px-4 py-3">Masjid</th>
                <th className="px-4 py-3">Tipologi</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">Koordinat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-10 text-center text-sm text-[var(--text-muted)]"
                  >
                    Memuat data masjid SIMAS...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-10 text-center text-sm text-[var(--text-muted)]"
                  >
                    Tidak ada masjid yang cocok dengan filter.
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((r, idx) => {
                  const badge = STATUS_BADGE[r.coord_quality] ?? {
                    label: r.coord_quality,
                    className: "bg-slate-500/15 text-slate-300",
                  };
                  return (
                    <tr
                      key={r.card}
                      className="transition-colors hover:bg-[var(--bg-hover)]"
                    >
                      <td className="px-4 py-3 text-center text-xs font-medium text-[var(--text-muted)]">
                        {formatNumber(offset + idx + 1)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <MosqueThumb src={r.image_url} alt={r.name} />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-[var(--heading-text)]">
                              {r.name}
                            </div>
                            <div className="truncate text-[11px] text-[var(--text-dim)]">
                              {r.card}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {r.typologi}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[var(--text-main)]">
                          {r.kecamatan_raw}, {r.kabupaten_raw}
                        </div>
                        <div className="text-xs text-[var(--text-dim)]">
                          {r.provinsi_raw}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {r.lat && r.lng && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                              <MapPin className="h-3 w-3" />
                              {Number(r.lat).toFixed(4)}, {Number(r.lng).toFixed(4)}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-color)] px-4 py-3 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span>
              Menampilkan {total === 0 ? 0 : formatNumber(offset + 1)}–
              {formatNumber(Math.min(offset + limit, total))} dari{" "}
              <strong className="text-[var(--heading-text)]">
                {formatNumber(total)}
              </strong>{" "}
              masjid
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Per halaman</span>
              <select
                value={limit}
                onChange={(e) => {
                  setOffset(0);
                  setLimit(Number(e.target.value));
                }}
                className="h-8 rounded-lg border border-[var(--border-color)] bg-[var(--input-bg)] px-2 text-xs text-[var(--text-main)] outline-none focus:border-emerald-500"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - limit))}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-1.5 font-medium text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={offset + limit >= total}
              onClick={() => setOffset(offset + limit)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-3 py-1.5 font-medium text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
