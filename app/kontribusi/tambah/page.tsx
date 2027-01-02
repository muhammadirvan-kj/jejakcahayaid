"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Eye, PlusCircle, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { ENTITY_CONFIG, type LocationType } from "@/lib/constants";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import {
  VolumeSliderInput,
  getFieldSliderBounds,
} from "@/components/ui/RangeSlider";
import { MultiCheckSelect } from "@/components/ui/MultiCheckSelect";
import { useConfirm } from "@/components/ui/ConfirmModal";
import { IpmiChecklistForm } from "@/components/marking/IpmiChecklistForm";
import {
  IPMI_DIMENSION_KEYS,
  IPMI_SYNC_FIELD_KEYS,
  calculateIpmiFromChecklist,
} from "@/lib/ipmi";

const MapLocationPicker = dynamic(
  () => import("@/components/map/MapLocationPicker"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 items-center justify-center rounded-[12px] border border-[var(--border-color)] bg-[var(--input-bg)] text-xs text-[var(--text-muted)]">
        Memuat peta interaktif...
      </div>
    ),
  }
);

function normalizeOpts(
  opts: Array<string | { value: string; label?: string }> | null | undefined
): { value: string; label: string }[] {
  if (!Array.isArray(opts)) return [];
  return opts
    .map((o) =>
      typeof o === "string"
        ? { value: o, label: o }
        : { value: String(o.value ?? ""), label: String(o.label ?? o.value ?? "") }
    )
    .filter((o) => o.value !== "");
}

interface RegionOption {
  code: string;
  name: string;
}

interface FieldDef {
  id: string;
  key: string;
  label: string;
  field_type: string;
  applies_to: string[];
  options: Array<string | { value: string; label?: string }> | null;
  group_label: string | null;
  is_active: boolean;
}

export default function TambahLokasiPage() {
  const confirm = useConfirm();
  const [type, setType] = useState<LocationType>("mosque");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [description, setDescription] = useState("");

  const [provs, setProvs] = useState<RegionOption[]>([]);
  const [kabs, setKabs] = useState<RegionOption[]>([]);
  const [kecs, setKecs] = useState<RegionOption[]>([]);
  const [provCode, setProvCode] = useState("");
  const [kabCode, setKabCode] = useState("");
  const [kecCode, setKecCode] = useState("");

  const [fields, setFields] = useState<FieldDef[]>([]);
  const [dynValues, setDynValues] = useState<Record<string, unknown>>({});
  const [ipmiChecklist, setIpmiChecklist] = useState<Record<string, boolean>>({});
  const [policyAutoVerify, setPolicyAutoVerify] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [savedResult, setSavedResult] = useState<{
    id: string;
    name: string;
    type: LocationType;
    status: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/regions")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});
    fetch("/api/fields")
      .then((r) => r.json())
      .then((j) => setFields(j.data ?? []))
      .catch(() => {});
    fetch("/api/settings/system")
      .then((r) => r.json())
      .then((j) => {
        if (typeof j.auto_verify_new_locations === "boolean") {
          setPolicyAutoVerify(j.auto_verify_new_locations);
        }
      })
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

  const activeFields = fields.filter(
    (f) =>
      f.is_active &&
      f.applies_to.includes(type) &&
      f.key !== "skor_ipmi_total" &&
      f.key !== "ipmi_checklist" &&
      (type !== "mosque" ||
        (!IPMI_DIMENSION_KEYS.has(f.key) && !IPMI_SYNC_FIELD_KEYS.has(f.key)))
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSavedResult(null);
    const regionCode = kecCode || kabCode || provCode;
    if (!name.trim() || !kecCode) {
      const msg = "Nama lokasi dan minimal sampai level Kecamatan wajib dipilih.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const ok = await confirm({
      title: "Konfirmasi Simpan Lokasi Baru",
      description: `Simpan data ${ENTITY_CONFIG[type].label} "${name.trim()}" sekarang?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;

    const finalDynamicValues: Record<string, unknown> = { ...dynValues };
    if (type === "mosque") {
      const hasAnyChecked = Object.values(ipmiChecklist).some(Boolean);
      if (hasAnyChecked) {
        const calc = calculateIpmiFromChecklist(ipmiChecklist);
        finalDynamicValues.ipmi_checklist = ipmiChecklist;
        finalDynamicValues.skor_ipmi_total = calc.totalScore;
        Object.assign(finalDynamicValues, calc.dimensionScores);
        Object.assign(finalDynamicValues, calc.syncedFacts);
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/locations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          name: name.trim(),
          region_code: regionCode,
          address: address.trim(),
          phone: phone.trim(),
          lat: lat.trim(),
          lng: lng.trim(),
          description: description.trim(),
          dynamic_values: finalDynamicValues,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const errMsg = json.error || "Gagal menyimpan lokasi.";
        setError(errMsg);
        toast.error(errMsg);
        return;
      }
      const savedName = name.trim();
      const savedStatus = json.status || (policyAutoVerify ? "verified" : "pending");
      setSavedResult({
        id: String(json.id),
        name: savedName,
        type,
        status: savedStatus,
      });
      toast.success(
        `Lokasi "${savedName}" berhasil disimpan (#${json.id}).`
      );
      setName("");
      setAddress("");
      setPhone("");
      setLat("");
      setLng("");
      setDescription("");
      setDynValues({});
      setIpmiChecklist({});
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4">
          <h2 className="text-base font-bold">Informasi Dasar Lokasi</h2>

          <div className="grid gap-2 sm:grid-cols-3 md:grid-cols-6">
            {(Object.keys(ENTITY_CONFIG) as LocationType[]).map((k) => {
              const active = type === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setType(k)}
                  className={`rounded-[10px] border px-2 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                      : "border-[var(--border-color)] bg-[var(--bg-card-subtle)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                  }`}
                >
                  {ENTITY_CONFIG[k].label}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Nama Lokasi *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Contoh: Masjid Al-Fathu"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Provinsi *
              </label>
              <SearchableSelect
                value={provCode}
                onChange={setProvCode}
                options={[
                  { value: "", label: "Pilih Provinsi" },
                  ...provs.map((p) => ({ value: p.code, label: p.name })),
                ]}
                placeholder="Pilih Provinsi"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Kabupaten / Kota *
              </label>
              <SearchableSelect
                value={kabCode}
                onChange={setKabCode}
                disabled={!provCode}
                options={[
                  { value: "", label: "Pilih Kab/Kota" },
                  ...kabs.map((k) => ({ value: k.code, label: k.name })),
                ]}
                placeholder="Pilih Kab/Kota"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Kecamatan *
              </label>
              <SearchableSelect
                value={kecCode}
                onChange={setKecCode}
                disabled={!kabCode}
                options={[
                  { value: "", label: "Pilih Kecamatan" },
                  ...kecs.map((k) => ({ value: k.code, label: k.name })),
                ]}
                placeholder="Pilih Kecamatan"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-[var(--text-muted)]">
                Titik Lokasi di Peta (Cari Alamat / Klik Peta / Geser Pin)
              </label>
              <MapLocationPicker
                lat={lat}
                lng={lng}
                onChange={(newLat, newLng, suggestedAddr) => {
                  setLat(newLat);
                  setLng(newLng);
                  if (suggestedAddr && !address.trim()) {
                    setAddress(suggestedAddr);
                  }
                }}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Telepon
              </label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812..."
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Alamat
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Raya..."
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Catatan / Deskripsi
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] p-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Dynamic Fields for selected segment */}
        {activeFields.length > 0 && (
          <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4">
            <h2 className="text-base font-bold">
              Field Khusus {ENTITY_CONFIG[type].label} ({activeFields.length})
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {activeFields.map((f) => {
                const opts = normalizeOpts(f.options);
                const curVal = dynValues[f.key];
                return (
                  <div key={f.id}>
                    <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                      {f.label}
                    </label>
                    {f.field_type === "select" ? (
                      <SearchableSelect
                        value={typeof curVal === "string" ? curVal : ""}
                        onChange={(v) =>
                          setDynValues((prev) => ({
                            ...prev,
                            [f.key]: v,
                          }))
                        }
                        options={[{ value: "", label: "— Pilih —" }, ...opts]}
                        placeholder="— Pilih —"
                      />
                    ) : f.field_type === "multiselect" ? (
                      <MultiCheckSelect
                        values={Array.isArray(curVal) ? curVal.map(String) : []}
                        onChange={(vals) =>
                          setDynValues((prev) => ({
                            ...prev,
                            [f.key]: vals,
                          }))
                        }
                        options={opts}
                        placeholder={`Pilih ${f.label}...`}
                      />
                    ) : f.field_type === "boolean" ? (
                      <SearchableSelect
                        value={typeof curVal === "string" ? curVal : ""}
                        onChange={(v) =>
                          setDynValues((prev) => ({
                            ...prev,
                            [f.key]: v,
                          }))
                        }
                        options={[
                          { value: "", label: "— Pilih —" },
                          { value: "true", label: "Ya" },
                          { value: "false", label: "Tidak" },
                        ]}
                        placeholder="— Pilih —"
                      />
                    ) : f.field_type === "number" || f.field_type === "integer" ? (
                      <VolumeSliderInput
                        minBound={getFieldSliderBounds(f).min}
                        maxBound={getFieldSliderBounds(f).max}
                        value={typeof curVal === "string" ? curVal : ""}
                        onChange={(v) =>
                          setDynValues((prev) => ({
                            ...prev,
                            [f.key]: v,
                          }))
                        }
                      />
                    ) : (
                      <input
                        type={f.field_type === "date" ? "date" : "text"}
                        value={typeof curVal === "string" ? curVal : ""}
                        onChange={(e) =>
                          setDynValues((prev) => ({
                            ...prev,
                            [f.key]: e.target.value,
                          }))
                        }
                        className={inputClass}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        {/* Penilaian IPMI Objektif (Checklist Indikator) khusus Masjid */}
        {type === "mosque" && (
          <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4">
            <div>
              <h2 className="text-base font-bold">
                Penilaian IPMI Objektif (Multi-Ceklis Indikator)
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Centang indikator faktual yang dimiliki masjid. Skor 8 dimensi,
                skor total IPMI, dan rekomendasi level dihitung otomatis.
              </p>
            </div>
            <IpmiChecklistForm
              checklist={ipmiChecklist}
              onChange={setIpmiChecklist}
              currentLevel={
                typeof dynValues.level_masjid === "string"
                  ? dynValues.level_masjid
                  : undefined
              }
              onApplyRecommendedLevel={(lvl) =>
                setDynValues((prev) => ({ ...prev, level_masjid: lvl }))
              }
            />
          </div>
        )}
      </div>

      {/* Right summary panel */}
      <div className="space-y-4">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4">
          <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-600">
            Simpan Kontribusi
          </h3>

          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-3 text-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <div className="font-semibold text-[var(--heading-text)]">
                Kebijakan Sistem:{" "}
                {policyAutoVerify
                  ? "Langsung Terverifikasi"
                  : "Masuk Antrian Verifikasi"}
              </div>
              <div className="mt-0.5 text-[var(--text-muted)]">
                Diatur terpusat oleh Superadmin di menu Konfigurasi Sistem.
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {submitting
              ? "Menyimpan..."
              : policyAutoVerify
                ? "Simpan & Langsung Terbitkan"
                : "Simpan ke Antrian Verifikasi"}
          </button>
        </div>
      </div>

      {/* Modal Sukses: Pilih Lanjut Tambah Lokasi Baru atau Kembali ke Direktori */}
      {savedResult && (
        <div
          className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--heading-text)]">
                  Lokasi Berhasil Disimpan
                </h3>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  <strong>{savedResult.name}</strong> (#{savedResult.id}) telah
                  tersimpan dengan status{" "}
                  <strong>
                    {savedResult.status === "verified"
                      ? "Terverifikasi"
                      : "Menunggu Verifikasi"}
                  </strong>
                  . Apa yang ingin Anda lakukan selanjutnya?
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setSavedResult(null)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <PlusCircle className="h-4 w-4" />
                Lanjut Tambah Lokasi Baru
              </button>
              <Link
                href={`/direktori/${savedResult.type}`}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--bg-main)] px-4 text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--bg-hover)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali ke Direktori {ENTITY_CONFIG[savedResult.type].plural}
              </Link>
              <Link
                href={`/lokasi/${savedResult.id}`}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-emerald-600 hover:underline"
              >
                <Eye className="h-3.5 w-3.5" />
                Lihat Detail Lokasi #{savedResult.id}
              </Link>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
