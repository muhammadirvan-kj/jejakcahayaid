"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Layers, Pencil, Save, X } from "lucide-react";
import { SearchableSelect } from "@/components/ui/SearchableSelect";

const LEVEL_OPTIONS = [
  { value: "", label: "Belum ditandai" },
  { value: "level_0", label: "Level 0 — Pemula" },
  { value: "level_1", label: "Level 1 — Dasar" },
  { value: "level_2", label: "Level 2 — Berkembang" },
  { value: "level_3", label: "Level 3 — Mandiri" },
  { value: "level_4", label: "Level 4 — Unggul / Percontohan" },
];

const IPMI_DIMENSIONS = [
  { key: "ipmi_kelembagaan", label: "Kelembagaan", weight: 0.15 },
  { key: "ipmi_sdm", label: "SDM & Pengurus", weight: 0.15 },
  { key: "ipmi_dakwah", label: "Dakwah & Pendidikan", weight: 0.15 },
  { key: "ipmi_jamaah", label: "Jamaah & Pelayanan", weight: 0.1 },
  { key: "ipmi_sosial", label: "Sosial & Kemasyarakatan", weight: 0.1 },
  { key: "ipmi_ekonomi", label: "Ekonomi & Pemberdayaan", weight: 0.15 },
  { key: "ipmi_aset", label: "Aset & Fasilitas", weight: 0.1 },
  { key: "ipmi_digitalisasi", label: "Digitalisasi & Informasi", weight: 0.1 },
];

interface InlineMarkingEditorProps {
  locationId: string;
  initialLevel?: string | null;
}

export function InlineMarkingEditor({
  locationId,
  initialLevel,
}: InlineMarkingEditorProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [level, setLevel] = useState(initialLevel || "");
  const [ipmi, setIpmi] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setNotice(null);
    fetch(`/api/marking/${locationId}`)
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        const vals = (json.values ?? {}) as Record<string, unknown>;
        if (typeof vals.level_masjid === "string") {
          setLevel(vals.level_masjid);
        }
        const nextIpmi: Record<string, string> = {};
        for (const dim of IPMI_DIMENSIONS) {
          const v = vals[dim.key];
          if (v !== null && v !== undefined && v !== "") {
            nextIpmi[dim.key] = String(v);
          }
        }
        setIpmi(nextIpmi);
      })
      .catch(() => {
        if (active) {
          setNotice({
            type: "error",
            text: "Gagal memuat nilai Level/IPMI saat ini.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, locationId]);

  const previewScore = useMemo(() => {
    let sum = 0;
    let hasAny = false;
    for (const dim of IPMI_DIMENSIONS) {
      const raw = ipmi[dim.key];
      if (raw !== undefined && raw !== "") {
        const num = Number(raw);
        if (Number.isFinite(num)) {
          sum += Math.min(Math.max(num, 0), 100) * dim.weight;
          hasAny = true;
        }
      }
    }
    return hasAny ? Math.round(sum * 10) / 10 : null;
  }, [ipmi]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const values: Record<string, unknown> = {};
      if (level) values.level_masjid = level;
      for (const dim of IPMI_DIMENSIONS) {
        const raw = ipmi[dim.key];
        if (raw !== undefined && raw !== "") {
          values[dim.key] = Math.min(Math.max(Number(raw) || 0, 0), 100);
        }
      }

      if (Object.keys(values).length === 0) {
        setNotice({
          type: "error",
          text: "Pilih Level Masjid atau isi minimal 1 dimensi IPMI terlebih dahulu.",
        });
        return;
      }

      const res = await fetch(`/api/marking/${locationId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({
          type: "error",
          text: json.error || "Gagal menyimpan perubahan Level/IPMI.",
        });
        return;
      }

      setNotice({
        type: "success",
        text: "Level & skor IPMI berhasil diperbarui untuk lokasi ini.",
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
        className="inline-flex items-center gap-1.5 rounded-[10px] border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-400"
      >
        <Pencil className="h-3.5 w-3.5" />
        Ubah Level / IPMI
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSave}
      className="mt-4 w-full space-y-4 rounded-[12px] border border-emerald-500/40 bg-[var(--bg-card-subtle)] p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
          <Layers className="h-4 w-4" />
          Ubah Level Masjid &amp; Skor IPMI Langsung
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          title="Tutup"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {loading ? (
        <div className="py-4 text-center text-xs text-[var(--text-muted)]">
          Memuat data Level &amp; IPMI...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Level Masjid
              </label>
              <SearchableSelect
                value={level}
                onChange={setLevel}
                options={LEVEL_OPTIONS}
                placeholder="Pilih Level Masjid"
              />
            </div>
            <div className="flex flex-col justify-center rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2">
              <div className="text-[11px] font-semibold uppercase text-sky-600 dark:text-sky-400">
                Estimasi Skor IPMI Total
              </div>
              <div className="font-[family-name:var(--font-cabin)] text-xl font-bold text-[var(--heading-text)]">
                {previewScore !== null ? `${previewScore} / 100` : "—"}
              </div>
            </div>
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-[var(--text-muted)]">
              8 Dimensi IPMI (Opsional, skala 0–100)
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {IPMI_DIMENSIONS.map((dim) => (
                <div key={dim.key}>
                  <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    {dim.label} ({Math.round(dim.weight * 100)}%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    placeholder="0–100"
                    value={ipmi[dim.key] ?? ""}
                    onChange={(e) =>
                      setIpmi((prev) => ({ ...prev, [dim.key]: e.target.value }))
                    }
                    className="h-9 w-full rounded-lg border border-[var(--border-color)] bg-[var(--input-bg)] px-2.5 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
                  />
                </div>
              ))}
            </div>
          </div>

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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-xs font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Menyimpan..." : "Simpan Level & IPMI"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-9 rounded-[10px] border border-[var(--border-color)] px-3.5 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            >
              Batal
            </button>
          </div>
        </>
      )}
    </form>
  );
}
