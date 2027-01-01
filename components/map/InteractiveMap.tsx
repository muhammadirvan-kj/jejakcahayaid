"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, RefreshCw } from "lucide-react";
import { formatNumber } from "@/lib/utils";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

export interface MapPoint {
  id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  prov_name?: string | null;
  kab_name?: string | null;
  kec_name?: string | null;
  typologi?: string | null;
  status?: string | null;
}

interface RegionOpt {
  code: string;
  name: string;
}

const SEGMENT_COLORS: Record<string, string> = {
  mosque: "#7C3AED",     // Ungu
  school: "#1D4ED8",     // Biru Tua
  pesantren: "#0D9488",  // Toska
  university: "#DC2626", // Merah
  business: "#111827",   // Hitam
  ngo: "#475569",        // Abu Gelap
};

export default function InteractiveMap({
  type,
  label,
}: {
  type: string;
  label: string;
}) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [provinces, setProvinces] = useState<RegionOpt[]>([]);
  const [prov, setProv] = useState("");
  const [limit, setLimit] = useState(1000);
  const [points, setPoints] = useState<MapPoint[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/regions?level=1")
      .then((r) => r.json())
      .then((j) => setProvinces(j.data ?? []))
      .catch(() => {});
  }, []);

  // Init Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [-2.5, 118.0],
      zoom: 5,
      preferCanvas: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Fetch points
  const fetchPoints = React.useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ type, limit: String(limit) });
      if (prov) sp.set("prov", prov);
      const res = await fetch(`/api/map/points?${sp.toString()}`);
      const json = await res.json();
      setPoints(json.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [type, prov, limit]);

  useEffect(() => {
    void fetchPoints();
  }, [fetchPoints]);

  // Render markers
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (points.length === 0) return;

    const color = SEGMENT_COLORS[type] ?? "#7C3AED";
    const bounds: L.LatLngExpression[] = [];

    const sp =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search)
        : null;
    const focusId = sp?.get("focus") ?? "";
    const focusLat = sp?.get("lat") ? Number(sp.get("lat")) : NaN;
    const focusLng = sp?.get("lng") ? Number(sp.get("lng")) : NaN;
    let focusedMarker: L.CircleMarker | null = null;

    for (const p of points) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      bounds.push([p.lat, p.lng]);

      const isFocused = Boolean(focusId && p.id === focusId);
      const marker = L.circleMarker([p.lat, p.lng], {
        radius: isFocused ? 9 : 6,
        color: isFocused ? "#0f172a" : "#ffffff",
        weight: isFocused ? 2.5 : 1.5,
        fillColor: color,
        fillOpacity: 0.9,
      });

      const regionLine = [p.kec_name, p.kab_name, p.prov_name]
        .filter(Boolean)
        .join(", ");

      const popupHtml = `
        <div style="min-width:210px;font-family:sans-serif;line-height:1.4">
          <div style="font-weight:700;font-size:13px;color:#0f172a">${p.name}</div>
          ${p.typologi ? `<div style="font-size:11px;color:#059669;font-weight:600;margin-top:2px">${p.typologi}</div>` : ""}
          ${regionLine ? `<div style="font-size:11px;color:#475569;margin-top:4px">${regionLine}</div>` : ""}
          ${p.address ? `<div style="font-size:11px;color:#64748b;margin-top:2px">${p.address}</div>` : ""}
          <div style="margin-top:8px;display:flex;align-items:center;gap:6px;font-size:11px">
            <a href="/lokasi/${p.id}" style="display:inline-flex;align-items:center;gap:4px;background:#059669;color:#ffffff;font-weight:600;padding:4px 10px;border-radius:6px;text-decoration:none">Lihat Detail →</a>
            <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;border:1px solid #cbd5e1;color:#334155;font-weight:600;padding:4px 8px;border-radius:6px;text-decoration:none">GMaps ↗</a>
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(layer);
      if (isFocused) focusedMarker = marker;
    }

    if (focusedMarker) {
      map.setView(focusedMarker.getLatLng(), 15);
      focusedMarker.openPopup();
    } else if (Number.isFinite(focusLat) && Number.isFinite(focusLng)) {
      map.setView([focusLat, focusLng], 15);
    } else if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [32, 32], maxZoom: 13 });
    }
  }, [points, type]);

  return (
    <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-4 py-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--heading-text)]">
          <MapPin className="h-4 w-4 text-emerald-500" />
          <span>
            Menampilkan{" "}
            <strong className="text-emerald-600 dark:text-emerald-400">
              {formatNumber(points.length)}
            </strong>{" "}
            titik {label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SearchableSelect
            value={prov}
            onChange={setProv}
            options={[
              { value: "", label: "Semua Provinsi" },
              ...provinces.map((p) => ({ value: p.code, label: p.name })),
            ]}
            placeholder="Semua Provinsi"
            className="w-48"
          />

          <SearchableSelect
            value={String(limit)}
            onChange={(v) => setLimit(Number(v))}
            options={[
              { value: "500", label: "500 titik" },
              { value: "1000", label: "1.000 titik" },
              { value: "2000", label: "2.000 titik" },
            ]}
            className="w-36"
          />

          <button
            type="button"
            onClick={() => void fetchPoints()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-hover)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Muat Ulang
          </button>
        </div>
      </div>

      <div className="relative h-[540px] w-full">
        <div ref={mapElRef} className="h-full w-full z-0" />
        {loading && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-black/10 backdrop-blur-[1px]">
            <div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-4 py-2 text-xs font-semibold shadow-md">
              Memuat titik peta...
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
