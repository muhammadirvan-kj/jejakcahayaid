export interface GeoBounds {
  name: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/**
 * Bounding box geografis (dengan toleransi margin ~0.25 derajat)
 * untuk seluruh 38 provinsi Indonesia (kode Kemendagri 2 digit).
 */
export const PROVINCE_BOUNDS: Record<string, GeoBounds> = {
  "11": { name: "Aceh", minLat: 1.9, maxLat: 6.2, minLng: 94.9, maxLng: 98.5 },
  "12": { name: "Sumatera Utara", minLat: -0.7, maxLat: 4.4, minLng: 97.0, maxLng: 100.6 },
  "13": { name: "Sumatera Barat", minLat: -3.6, maxLat: 1.0, minLng: 98.5, maxLng: 102.0 },
  "14": { name: "Riau", minLat: -1.3, maxLat: 2.7, minLng: 99.8, maxLng: 104.0 },
  "15": { name: "Jambi", minLat: -2.9, maxLat: -0.6, minLng: 101.0, maxLng: 104.7 },
  "16": { name: "Sumatera Selatan", minLat: -5.0, maxLat: -1.5, minLng: 102.0, maxLng: 106.3 },
  "17": { name: "Bengkulu", minLat: -5.6, maxLat: -2.2, minLng: 100.9, maxLng: 103.9 },
  "18": { name: "Lampung", minLat: -6.3, maxLat: -3.6, minLng: 103.5, maxLng: 106.2 },
  "19": { name: "Kep. Bangka Belitung", minLat: -3.9, maxLat: -1.4, minLng: 105.0, maxLng: 108.9 },
  "21": { name: "Kepulauan Riau", minLat: -1.2, maxLat: 5.0, minLng: 103.1, maxLng: 109.3 },
  "31": { name: "DKI Jakarta", minLat: -6.45, maxLat: -5.1, minLng: 106.3, maxLng: 107.1 },
  "32": { name: "Jawa Barat", minLat: -7.95, maxLat: -5.8, minLng: 106.3, maxLng: 108.95 },
  "33": { name: "Jawa Tengah", minLat: -8.3, maxLat: -5.7, minLng: 108.4, maxLng: 111.75 },
  "34": { name: "DI Yogyakarta", minLat: -8.3, maxLat: -7.45, minLng: 109.95, maxLng: 110.95 },
  "35": { name: "Jawa Timur", minLat: -8.9, maxLat: -5.0, minLng: 110.8, maxLng: 116.3 },
  "36": { name: "Banten", minLat: -7.15, maxLat: -5.75, minLng: 105.0, maxLng: 106.85 },
  "51": { name: "Bali", minLat: -8.95, maxLat: -7.95, minLng: 114.3, maxLng: 115.85 },
  "52": { name: "Nusa Tenggara Barat", minLat: -9.2, maxLat: -7.9, minLng: 115.7, maxLng: 119.4 },
  "53": { name: "Nusa Tenggara Timur", minLat: -11.2, maxLat: -7.9, minLng: 118.8, maxLng: 125.3 },
  "61": { name: "Kalimantan Barat", minLat: -3.2, maxLat: 2.2, minLng: 108.5, maxLng: 114.3 },
  "62": { name: "Kalimantan Tengah", minLat: -3.7, maxLat: 0.9, minLng: 110.6, maxLng: 115.9 },
  "63": { name: "Kalimantan Selatan", minLat: -4.9, maxLat: -1.2, minLng: 114.2, maxLng: 116.7 },
  "64": { name: "Kalimantan Timur", minLat: -2.6, maxLat: 2.7, minLng: 113.7, maxLng: 119.2 },
  "65": { name: "Kalimantan Utara", minLat: 1.0, maxLat: 4.5, minLng: 114.5, maxLng: 118.2 },
  "71": { name: "Sulawesi Utara", minLat: 0.2, maxLat: 5.7, minLng: 123.0, maxLng: 127.3 },
  "72": { name: "Sulawesi Tengah", minLat: -3.8, maxLat: 1.5, minLng: 119.3, maxLng: 124.4 },
  "73": { name: "Sulawesi Selatan", minLat: -7.6, maxLat: -1.8, minLng: 117.0, maxLng: 122.0 },
  "74": { name: "Sulawesi Tenggara", minLat: -6.3, maxLat: -2.6, minLng: 120.7, maxLng: 124.7 },
  "75": { name: "Gorontalo", minLat: 0.2, maxLat: 1.2, minLng: 121.0, maxLng: 123.7 },
  "76": { name: "Sulawesi Barat", minLat: -3.7, maxLat: -0.8, minLng: 118.6, maxLng: 120.0 },
  "81": { name: "Maluku", minLat: -8.5, maxLat: -2.4, minLng: 125.6, maxLng: 135.2 },
  "82": { name: "Maluku Utara", minLat: -2.6, maxLat: 2.8, minLng: 124.2, maxLng: 129.8 },
  "91": { name: "Papua", minLat: -3.7, maxLat: -0.7, minLng: 135.0, maxLng: 141.1 },
  "92": { name: "Papua Barat", minLat: -4.4, maxLat: 0.6, minLng: 131.5, maxLng: 135.5 },
  "93": { name: "Papua Selatan", minLat: -9.3, maxLat: -4.5, minLng: 137.3, maxLng: 141.1 },
  "94": { name: "Papua Tengah", minLat: -5.5, maxLat: -2.5, minLng: 134.5, maxLng: 138.2 },
  "95": { name: "Papua Pegunungan", minLat: -5.2, maxLat: -3.2, minLng: 137.8, maxLng: 141.1 },
  "96": { name: "Papua Barat Daya", minLat: -2.4, maxLat: 1.2, minLng: 129.2, maxLng: 133.2 },
};

export function isCoordInIndonesia(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return lat >= -11.3 && lat <= 6.3 && lng >= 94.8 && lng <= 141.3;
}

export function validateCoordinate(
  regionCode: string | null | undefined,
  lat: number | null | undefined,
  lng: number | null | undefined
): { valid: boolean; reason?: string } {
  if (lat === null || lat === undefined || lng === null || lng === undefined) {
    return { valid: true };
  }
  if (!isCoordInIndonesia(lat, lng)) {
    return {
      valid: false,
      reason: "Koordinat berada di luar wilayah Indonesia.",
    };
  }
  const prov = (regionCode || "").trim().slice(0, 2);
  const box = PROVINCE_BOUNDS[prov];
  if (!box) return { valid: true };

  if (
    lat < box.minLat ||
    lat > box.maxLat ||
    lng < box.minLng ||
    lng > box.maxLng
  ) {
    return {
      valid: false,
      reason: `Koordinat (${lat.toFixed(4)}, ${lng.toFixed(4)}) berada di luar batas wilayah ${box.name}.`,
    };
  }

  return { valid: true };
}
