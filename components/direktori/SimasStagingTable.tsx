"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ImageIcon, MapPin, X } from "lucide-react";
import { STATUS_BADGE } from "@/lib/constants";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";

interface SimasRow {
  card: string;
  name: string;
  typologi: string | null;
  address: string | null;
  image_url: string | null;
  lat: string | null;
  lng: string | null;
  coord_quality: string;
  provinsi_raw: string | null;
  kabupaten_raw: string | null;
  kecamatan_raw: string | null;
  promotion_status: string | null;
}

interface RegionOption {
  code: string;
  name: string;
}

export default function SimasStagingTable() {
  const [rows, setRows] = useState<SimasRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [provCode, setProvCode] = useState("");
  const [kabCode, setKabCode] = useState("");
  const [kecCode, setKecCode] = useState("");
  const [coordQuality, setCoordQuality] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [provs, setProvs] = useState<RegionOption[]>([]);
  const [kabs, setKabs] = useState<RegionOption[]>([]);
  const [kecs, setKecs] = useState<RegionOption[]>([]);
  const [previewImg, setPreviewImg] = useState<{
    name: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/regions")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});
  }, []);

  const handleProvChange = (code: string) => {
    setProvCode(code);
    setKabCode("");
    setKecCode("");
    setKabs([]);
    setKecs([]);
    setPage(1);
    if (!code) return;
    fetch(`/api/regions?parent=${encodeURIComponent(code)}`)
      .then((r) => r.json())
      .then((j) => setKabs(j.data ?? []))
      .catch(() => {});
  };

  const handleKabChange = (code: string) => {
    setKabCode(code);
    setKecCode("");
    setKecs([]);
    setPage(1);
    if (!code) return;
    fetch(`/api/regions?parent=${encodeURIComponent(code)}`)
      .then((r) => r.json())
      .then((j) => setKecs(j.data ?? []))
      .catch(() => {});
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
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
  }, [q, provCode, kabCode, kecCode, coordQuality, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="space-y-4">
      {/* Search & Multi-filter */}
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <DataTableSearch
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari nama masjid atau nomor SIMAS..."
        />
        <select
          value={provCode}
          onChange={(e) => handleProvChange(e.target.value)}
          className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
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
          onChange={(e) => handleKabChange(e.target.value)}
          disabled={!provCode}
          className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500 disabled:opacity-50"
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
            setKecCode(e.target.value);
            setPage(1);
          }}
          disabled={!kabCode}
          className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500 disabled:opacity-50"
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
            setCoordQuality(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
        >
          <option value="">Semua Koordinat</option>
          <option value="ok">Akurat (ok)</option>
          <option value="duplicate">Duplikat</option>
          <option value="out_of_bounds">Luar Batas</option>
          <option value="missing">Belum Ada</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-12 px-4 py-3 text-center">No</th>
                <th className="px-4 py-3">Nama Masjid</th>
                <th className="px-4 py-3">Tipologi</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">Koordinat</th>
                <th className="px-4 py-3 text-center">Foto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                  >
                    Memuat data staging SIMAS...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-[var(--text-muted)]"
                  >
                    Tidak ada data SIMAS yang cocok dengan filter.
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((r, idx) => {
                  const badge = STATUS_BADGE[r.coord_quality] ?? {
                    label: r.coord_quality,
                    className: "bg-slate-500/15 text-slate-500",
                  };
                  return (
                    <tr key={r.card} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-4 py-3 text-center text-xs text-[var(--text-dim)]">
                        {(page - 1) * pageSize + idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--heading-text)]">
                          {r.name}
                        </div>
                        {r.address && (
                          <div className="line-clamp-1 text-xs text-[var(--text-muted)]">
                            {r.address}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {r.typologi || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {[r.kecamatan_raw, r.kabupaten_raw, r.provinsi_raw]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <span
                            className={`inline-flex w-fit rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          {r.lat && r.lng && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                              <MapPin className="h-3 w-3" />
                              {Number(r.lat).toFixed(4)},{" "}
                              {Number(r.lng).toFixed(4)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {r.image_url ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImg({
                                name: r.name,
                                url: r.image_url!,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-500 hover:bg-emerald-500/20"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            Lihat
                          </button>
                        ) : (
                          <span className="text-xs text-[var(--text-dim)]">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        <DataTablePagination
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* Image preview modal */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPreviewImg(null)}
        >
          <div
            className="max-w-lg overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-3">
              <p className="text-sm font-bold text-[var(--heading-text)]">
                {previewImg.name}
              </p>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewImg.url}
              alt={previewImg.name}
              className="max-h-[70vh] w-full object-contain bg-black/20"
            />
          </div>
        </div>
      )}
    </div>
  );
}
