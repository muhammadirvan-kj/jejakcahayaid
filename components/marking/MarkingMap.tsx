"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface MarkingItem {
  id: string;
  name: string;
  address: string | null;
  region_code: string;
  region_name: string | null;
  prov_name: string | null;
  lat: number | null;
  lng: number | null;
  status: string;
  level_masjid: string | null;
  skor_ipmi_total: number | null;
}

export default function MarkingMap({
  items,
  onSelect,
}: {
  items: MarkingItem[];
  onSelect: (item: MarkingItem) => void;
}) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [-6.5, 107.0],
      zoom: 8,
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

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds: L.LatLngExpression[] = [];

    for (const item of items) {
      if (item.lat == null || item.lng == null) continue;
      if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) continue;
      bounds.push([item.lat, item.lng]);

      const isMarked = Boolean(item.level_masjid || item.skor_ipmi_total != null);
      const marker = L.circleMarker([item.lat, item.lng], {
        radius: isMarked ? 7 : 6,
        color: "#ffffff",
        weight: 1.5,
        fillColor: isMarked ? "#10B981" : "#F59E0B",
        fillOpacity: 0.9,
      });

      marker.bindTooltip(
        `${item.name} — ${isMarked ? `${item.level_masjid ?? "Dinilai"}` : "Belum di-marking (klik untuk tandai)"}`,
        { direction: "top" }
      );
      marker.on("click", () => onSelect(item));
      marker.addTo(layer);
    }

    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [30, 30], maxZoom: 13 });
    }
  }, [items, onSelect]);

  return (
    <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-4 py-2.5 text-xs">
        <span className="font-semibold text-[var(--heading-text)]">
          Klik titik masjid mana saja pada peta untuk langsung mengisi Levelisasi &amp; IPMI
        </span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-amber-500" />
            Belum Di-marking
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-emerald-500" />
            Sudah Di-marking
          </span>
        </div>
      </div>
      <div ref={mapElRef} className="h-[520px] w-full z-0" />
    </div>
  );
}
