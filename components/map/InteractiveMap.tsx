"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, RefreshCw } from "lucide-react";
import { formatNumber } from "@/lib/utils";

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
  mosque: "#10B981",
  school: "#3B82F6",
  pesantren: "#8B5CF6",
  university: "#F59E0B",
  business: "#EC4899",
  ngo: "#06B6D4",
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

    const color = SEGMENT_COLORS[type] ?? "#10B981";
    const bounds: L.LatLngExpression[] = [];

    for (const p of points) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      bounds.push([p.lat, p.lng]);

      const marker = L.circleMarker([p.lat, p.lng], {
        radius: 6,
        color: "#ffffff",
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.88,
      });

      const regionLine = [p.kec_name, p.kab_name, p.prov_name]
        .filter(Boolean)
        .join(", ");

      const popupHtml = `
        <div style="min-width:200px;font-family:sans-serif;line-height:1.4">
          <div style="font-weight:700;font-size:13px;color:#0f172a">${p.name}</div>
          ${p.typologi ? `<div style="font-size:11px;color:#059669;font-weight:600;margin-top:2px">${p.typologi}</div>` : ""}
          ${regionLine ? `<div style="font-size:11px;color:#475569;margin-top:4px">${regionLine}</div>` : ""}
          ${p.address ? `<div style="font-size:11px;color:#64748b;margin-top:2px">${p.address}</div>` : ""}
          <div style="margin-top:6px;display:flex;align-items:center;justify-content:space-between;font-size:11px">
            <span style="color:#64748b">${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</span>
            <a href="https://www.google.com/maps?q=${p.lat},${p.lng}" target="_blank" rel="noopener noreferrer" style="color:#059669;font-weight:600;text-decoration:none">Google Maps ↗</a>
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.addTo(layer);
    }

    if (bounds.length > 0) {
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
          <select
            value={prov}
            onChange={(e) => setProv(e.target.value)}
            className="h-9 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-xs text-[var(--text-main)] outline-none focus:border-emerald-500"
          >
            <option value="">Semua Provinsi</option>
            {provinces.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="h-9 rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-xs text-[var(--text-main)] outline-none focus:border-emerald-500"
          >
            <option value={500}>500 titik</option>
            <option value={1000}>1.000 titik</option>
            <option value={2000}>2.000 titik</option>
          </select>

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
