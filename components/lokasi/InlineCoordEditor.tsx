"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { CheckCircle2, MapPin, Save, X } from "lucide-react";
import { validateCoordinate } from "@/lib/geo";
import { useConfirm } from "@/components/ui/ConfirmModal";

const MapLocationPicker = dynamic(
  () => import("@/components/map/MapLocationPicker"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[320px] items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] text-xs text-[var(--text-muted)]">
        Memuat peta pemilih titik...
      </div>
    ),
  }
);

interface InlineCoordEditorProps {
  locationId: string;
  regionCode: string;
  initialLat: number | null;
  initialLng: number | null;
  initialAddress?: string | null;
}

export function InlineCoordEditor({
  locationId,
  regionCode,
  initialLat,
  initialLng,
  initialAddress,
}: InlineCoordEditorProps) {
  const router = useRouter();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [lat, setLat] = useState<string>(
    initialLat !== null ? String(initialLat) : ""
  );
  const [lng, setLng] = useState<string>(
    initialLng !== null ? String(initialLng) : ""
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSave = async () => {
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!lat || !lng || !Number.isFinite(numLat) || !Number.isFinite(numLng)) {
      setNotice({
        type: "error",
        text: "Pilih titik lokasi di peta terlebih dahulu.",
      });
      return;
    }

    const check = validateCoordinate(regionCode, numLat, numLng);
    if (!check.valid) {
      setNotice({
        type: "error",
        text: check.reason || "Koordinat berada di luar batas wilayah provinsi.",
      });
      return;
    }

    const ok = await confirm({
      title: "Konfirmasi Simpan Koordinat",
      description: `Perbarui titik koordinat lokasi ke (${numLat.toFixed(5)}, ${numLng.toFixed(5)})?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;

    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/locations/${locationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: numLat, lng: numLng }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: json.error || "Gagal menyimpan koordinat baru.",
        });
        return;
      }

      setNotice({
        type: "success",
        text: "Titik koordinat berhasil diperbarui.",
      });
      router.refresh();
      setTimeout(() => {
        setOpen(false);
        setNotice(null);
      }, 900);
    } catch {
      setNotice({
        type: "error",
        text: "Terjadi kesalahan jaringan saat menyimpan.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-[10px] border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-600 transition hover:bg-violet-500/20 dark:text-violet-400"
      >
        <MapPin className="h-3.5 w-3.5" />
        {initialLat !== null ? "Perbaiki Titik Peta" : "Tentukan Titik di Peta"}
      </button>
    );
  }

  return (
    <div className="mt-4 w-full space-y-3 rounded-[12px] border border-violet-500/40 bg-[var(--bg-card-subtle)] p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-violet-600 dark:text-violet-400">
          <MapPin className="h-4 w-4" />
          Tentukan / Perbaiki Titik Koordinat di Peta
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <MapLocationPicker
        lat={lat}
        lng={lng}
        onChange={(newLat, newLng) => {
          setLat(newLat);
          setLng(newLng);
          setNotice(null);
        }}
      />

      {initialAddress && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Alamat acuan: <strong>{initialAddress}</strong>
        </p>
      )}

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
            notice.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400"
          }`}
        >
          {notice.type === "success" && (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          )}
          {notice.text}
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-violet-600 px-4 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" />
          {saving ? "Menyimpan..." : "Simpan Koordinat"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="h-9 rounded-[10px] border border-[var(--border-color)] px-3.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
        >
          Batal
        </button>
      </div>
    </div>
  );
}
