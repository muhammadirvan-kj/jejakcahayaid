"use client";

import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, MapPin, Search, X } from "lucide-react";

interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface MapLocationPickerProps {
  lat: string;
  lng: string;
  onChange: (lat: string, lng: string, suggestedAddress?: string) => void;
}

export default function MapLocationPicker({
  lat,
  lng,
  onChange,
}: MapLocationPickerProps) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NominatimItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

  const placePin = (newLat: number, newLng: number, zoom?: number) => {
    const map = mapRef.current;
    if (!map) return;

    const pinIcon = L.divIcon({
      className: "",
      html: `<div style="width:24px;height:24px;border-radius:9999px;background:#10b981;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });

    if (markerRef.current) {
      markerRef.current.setLatLng([newLat, newLng]);
    } else {
      const m = L.marker([newLat, newLng], {
        draggable: true,
        icon: pinIcon,
      }).addTo(map);
      m.on("dragend", () => {
        const pos = m.getLatLng();
        onChange(pos.lat.toFixed(6), pos.lng.toFixed(6));
      });
      markerRef.current = m;
    }

    if (zoom) {
      map.setView([newLat, newLng], zoom, { animate: true });
    }
  };

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const initLat = Number(lat);
    const initLng = Number(lng);
    const hasInit = Number.isFinite(initLat) && Number.isFinite(initLng) && lat !== "" && lng !== "";

    const map = L.map(mapElRef.current, {
      center: hasInit ? [initLat, initLng] : [-2.5, 118.0],
      zoom: hasInit ? 15 : 5,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      const { lat: cLat, lng: cLng } = e.latlng;
      placePin(cLat, cLng);
      onChange(cLat.toFixed(6), cLng.toFixed(6));
    });

    mapRef.current = map;

    if (hasInit) {
      placePin(initLat, initLng, 15);
    }

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced Nominatim search
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&countrycodes=id&limit=5&q=${encodeURIComponent(
            trimmed
          )}`
        );
        const data = await res.json();
        setResults(Array.isArray(data) ? data : []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [query]);

  const handleSelectSuggestion = (item: NominatimItem) => {
    const nLat = Number(item.lat);
    const nLng = Number(item.lon);
    if (Number.isFinite(nLat) && Number.isFinite(nLng)) {
      placePin(nLat, nLng, 16);
      onChange(nLat.toFixed(6), nLng.toFixed(6), item.display_name);
    }
    setQuery(item.display_name);
    setResults([]);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        placePin(latitude, longitude, 16);
        onChange(latitude.toFixed(6), longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama masjid, jalan, desa, atau kecamatan di peta..."
            className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] pl-9 pr-8 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setResults([]);
              }}
              className="absolute right-2.5 top-2.5 text-[var(--text-muted)] hover:text-[var(--heading-text)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {(results.length > 0 || searching) && (
            <div className="absolute z-[1000] mt-1 w-full rounded-[12px] border border-[var(--border-color)] bg-[var(--bg-card)] p-1.5 shadow-xl">
              {searching && (
                <div className="px-3 py-2 text-xs text-[var(--text-muted)]">
                  Mencari lokasi...
                </div>
              )}
              {!searching &&
                results.map((item) => (
                  <button
                    key={item.place_id}
                    type="button"
                    onClick={() => handleSelectSuggestion(item)}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    <span className="line-clamp-2">{item.display_name}</span>
                  </button>
                ))}
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={locating}
          onClick={handleUseMyLocation}
          className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-600 hover:bg-emerald-500/20 disabled:opacity-50 dark:text-emerald-400"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {locating ? "Mendeteksi..." : "Lokasi Saya (GPS)"}
        </button>
      </div>

      <div
        ref={mapElRef}
        className="h-64 w-full overflow-hidden rounded-[12px] border border-[var(--border-color)]"
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span>
          Klik di peta atau geser pin hijau untuk menentukan titik lokasi yang tepat.
        </span>
        {lat && lng ? (
          <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
            Titik terpilih: {lat}, {lng}
          </span>
        ) : (
          <span>Belum ada titik dipilih (opsional)</span>
        )}
      </div>
    </div>
  );
}
