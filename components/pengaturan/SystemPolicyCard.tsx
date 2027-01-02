"use client";

import React, { useState } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";

export function SystemPolicyCard({
  initialAutoVerify,
}: {
  initialAutoVerify: boolean;
}) {
  const confirm = useConfirm();
  const [autoVerify, setAutoVerify] = useState(initialAutoVerify);
  const [saving, setSaving] = useState(false);

  const handleToggle = async (nextVal: boolean) => {
    const ok = await confirm({
      title: "Ubah Kebijakan Verifikasi Lokasi Baru",
      description: nextVal
        ? "Aktifkan mode Langsung Terverifikasi? Setiap lokasi baru yang ditambahkan admin akan langsung terbit di Direktori & Peta tanpa masuk antrian verifikasi."
        : "Nonaktifkan mode Langsung Terverifikasi? Setiap lokasi baru yang ditambahkan akan masuk ke Antrian Verifikasi terlebih dahulu.",
      confirmLabel: "Ya, Ubah Kebijakan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const res = await fetch("/api/settings/system", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ auto_verify_new_locations: nextVal }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        toast.error(j.error || "Gagal memperbarui kebijakan verifikasi.");
        return;
      }
      setAutoVerify(nextVal);
      toast.success(
        nextVal
          ? "Kebijakan diubah: Lokasi baru langsung terverifikasi."
          : "Kebijakan diubah: Lokasi baru masuk Antrian Verifikasi."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-emerald-600" />
        <h3 className="text-base font-bold text-[var(--heading-text)]">
          Kebijakan Kontribusi &amp; Verifikasi (Terpusat Superadmin)
        </h3>
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Pengaturan ini berlaku global untuk seluruh form Tambah Lokasi. Admin
        tidak perlu memilih manual di halaman form.
      </p>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] p-4">
        <div className="max-w-xl">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[var(--heading-text)]">
              Langsung Terverifikasi (Tanpa Antrian)
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                autoVerify
                  ? "bg-emerald-500/15 text-emerald-600"
                  : "bg-amber-500/15 text-amber-600"
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              {autoVerify ? "Aktif" : "Masuk Antrian"}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Jika aktif, setiap lokasi baru yang diinput lewat Tambah Lokasi
            langsung berstatus <strong>Terverifikasi</strong> dan tampil di
            Direktori &amp; Peta. Jika nonaktif, masuk ke{" "}
            <strong>Antrian Verifikasi</strong>.
          </p>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => handleToggle(!autoVerify)}
          className={`rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm transition disabled:opacity-50 ${
            autoVerify
              ? "bg-amber-600 hover:bg-amber-700"
              : "bg-emerald-600 hover:bg-emerald-700"
          }`}
        >
          {saving
            ? "Menyimpan..."
            : autoVerify
              ? "Ubah ke Mode Antrian"
              : "Aktifkan Langsung Terverifikasi"}
        </button>
      </div>
    </section>
  );
}
