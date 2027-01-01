"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { ENTITY_CONFIG, type LocationType } from "@/lib/constants";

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
  options: string[] | null;
  group_label: string | null;
  is_active: boolean;
}

export default function TambahLokasiPage() {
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
  const [dynValues, setDynValues] = useState<Record<string, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successId, setSuccessId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/regions")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});
    fetch("/api/fields")
      .then((r) => r.json())
      .then((j) => setFields(j.data ?? []))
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
    (f) => f.is_active && f.applies_to.includes(type)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessId(null);
    const regionCode = kecCode || kabCode || provCode;
    if (!name.trim() || !kecCode) {
      setError("Nama lokasi dan minimal sampai level Kecamatan wajib dipilih.");
      return;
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
          dynamic_values: dynValues,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal menyimpan lokasi.");
        return;
      }
      setSuccessId(json.id);
      setName("");
      setAddress("");
      setPhone("");
      setLat("");
      setLng("");
      setDescription("");
      setDynValues({});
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
                      ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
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
              <select
                value={provCode}
                onChange={(e) => setProvCode(e.target.value)}
                className={inputClass}
              >
                <option value="">Pilih Provinsi</option>
                {provs.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Kabupaten / Kota *
              </label>
              <select
                value={kabCode}
                onChange={(e) => setKabCode(e.target.value)}
                disabled={!provCode}
                className={`${inputClass} disabled:opacity-50`}
              >
                <option value="">Pilih Kab/Kota</option>
                {kabs.map((k) => (
                  <option key={k.code} value={k.code}>
                    {k.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Kecamatan *
              </label>
              <select
                value={kecCode}
                onChange={(e) => setKecCode(e.target.value)}
                disabled={!kabCode}
                className={`${inputClass} disabled:opacity-50`}
              >
                <option value="">Pilih Kecamatan</option>
                {kecs.map((k) => (
                  <option key={k.code} value={k.code}>
                    {k.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Latitude (opsional)
              </label>
              <input
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="-7.020110"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Longitude (opsional)
              </label>
              <input
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="107.528790"
                className={inputClass}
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
              {activeFields.map((f) => (
                <div key={f.id}>
                  <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                    {f.label}
                  </label>
                  {f.field_type === "select" && Array.isArray(f.options) ? (
                    <select
                      value={dynValues[f.key] ?? ""}
                      onChange={(e) =>
                        setDynValues((prev) => ({
                          ...prev,
                          [f.key]: e.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="">— Pilih —</option>
                      {f.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : f.field_type === "boolean" ? (
                    <select
                      value={dynValues[f.key] ?? ""}
                      onChange={(e) =>
                        setDynValues((prev) => ({
                          ...prev,
                          [f.key]: e.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="">— Pilih —</option>
                      <option value="true">Ya</option>
                      <option value="false">Tidak</option>
                    </select>
                  ) : (
                    <input
                      type={
                        f.field_type === "number" || f.field_type === "integer"
                          ? "number"
                          : f.field_type === "date"
                          ? "date"
                          : "text"
                      }
                      value={dynValues[f.key] ?? ""}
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
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right summary panel */}
      <div className="space-y-4">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4">
          <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-400">
            Simpan Kontribusi
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Data yang disimpan masuk ke tabel <code>locations</code> dengan
            status <strong>pending</strong> agar bisa ditinjau di{" "}
            <strong>Antrian Verifikasi</strong>.
          </p>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
              {error}
            </div>
          )}

          {successId && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-400">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                Berhasil disimpan dengan ID <strong>#{successId}</strong> (status: pending).
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {submitting ? "Menyimpan..." : "Simpan ke Antrian Verifikasi"}
          </button>
        </div>
      </div>
    </form>
  );
}
