"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  Power,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";

interface McpKeyRow {
  id: string;
  partner_name: string;
  description: string | null;
  key_prefix: string;
  scopes: string[];
  region_scope: string | null;
  include_pii: boolean;
  is_active: boolean;
  last_used_at: string | null;
  created_at: string;
}

interface McpLogRow {
  id: string;
  partner_name: string;
  method: string;
  tool_name: string | null;
  status: string;
  duration_ms: number | null;
  created_at: string;
}

const ALL_SCOPES = [
  { value: "locations:read", label: "Lokasi & Wilayah (Read)" },
  { value: "stats:read", label: "Statistik Wilayah (Read)" },
  { value: "collaborations:read", label: "Data Kolaborasi (Read)" },
];

export default function PengaturanMcpPage() {
  const confirm = useConfirm();
  const [keys, setKeys] = useState<McpKeyRow[]>([]);
  const [logs, setLogs] = useState<McpLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Create modal
  const [showModal, setShowModal] = useState(false);
  const [partnerName, setPartnerName] = useState("");
  const [description, setDescription] = useState("");
  const [regionScope, setRegionScope] = useState("");
  const [scopes, setScopes] = useState<string[]>([
    "locations:read",
    "stats:read",
    "collaborations:read",
  ]);
  const [includePii, setIncludePii] = useState(false);
  const [saving, setSaving] = useState(false);

  // Newly generated key display (shown once)
  const [newRawKey, setNewRawKey] = useState<{ partner: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/mcp/keys");
      const json = await res.json();
      if (!res.ok) {
        toast.error(json?.error?.message || "Gagal memuat data MCP.");
        return;
      }
      setKeys(json.keys ?? []);
      setLogs(json.logs ?? []);
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerName.trim()) {
      toast.error("Nama partner wajib diisi.");
      return;
    }
    const ok = await confirm({
      title: "Konfirmasi Buat Partner MCP",
      description: `Buat API key MCP baru untuk partner "${partnerName.trim()}"?`,
      confirmLabel: "Ya, Buat",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;
    setSaving(true);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partner_name: partnerName.trim(),
          description: description.trim() || null,
          scopes,
          region_scope: regionScope.trim() || null,
          include_pii: includePii,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error?.message || "Gagal membuat partner MCP.");
        return;
      }
      setNewRawKey({ partner: partnerName.trim(), key: json.api_key });
      setShowModal(false);
      setPartnerName("");
      setDescription("");
      setRegionScope("");
      toast.success("API Key MCP berhasil dibuat.");
      void fetchAll();
    } catch {
      toast.error("Gagal terhubung ke server.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (row: McpKeyRow) => {
    const ok = await confirm({
      title: row.is_active ? "Nonaktifkan Akses Partner" : "Aktifkan Akses Partner",
      description: `Apakah Anda yakin ingin ${row.is_active ? "menonaktifkan" : "mengaktifkan"} akses MCP untuk "${row.partner_name}"?`,
      confirmLabel: "Ya, Lanjutkan",
      cancelLabel: "Tidak",
      variant: row.is_active ? "danger" : "default",
    });
    if (!ok) return;
    const res = await fetch(`/api/mcp/keys/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !row.is_active }),
    });
    if (!res.ok) {
      toast.error("Gagal mengubah status API key.");
      return;
    }
    toast.success(row.is_active ? "Akses partner dinonaktifkan." : "Akses partner diaktifkan.");
    void fetchAll();
  };

  const handleDelete = async (row: McpKeyRow) => {
    const ok = await confirm({
      title: "Hapus Partner MCP",
      description: `Yakin ingin mencabut dan menghapus akses MCP untuk "${row.partner_name}"?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/mcp/keys/${row.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Gagal menghapus partner MCP.");
      return;
    }
    toast.success("Partner MCP berhasil dihapus.");
    void fetchAll();
  };

  const copyKey = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success("API Key disalin ke clipboard.");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-5">
      {/* Info Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-emerald-500/30 bg-emerald-500/5 p-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Remote MCP Server (Read-Only · Streamable HTTP)
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Endpoint: <code className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[11px]">https://jejakcahaya.id/api/mcp</code> · Autentikasi: <code className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[11px]">Authorization: Bearer jc_mcp_...</code>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Partner MCP
        </button>
      </div>

      {/* Newly created key one-time box */}
      {newRawKey && (
        <div className="rounded-[14px] border border-amber-500/40 bg-amber-500/10 p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-amber-800 dark:text-amber-300">
              API Key Baru untuk Partner &ldquo;{newRawKey.partner}&rdquo; (Hanya Ditampilkan Sekali!)
            </div>
            <button
              type="button"
              onClick={() => setNewRawKey(null)}
              className="text-xs text-amber-700 hover:underline dark:text-amber-300"
            >
              Tutup
            </button>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <code className="flex-1 overflow-x-auto rounded-lg border border-amber-500/30 bg-[var(--bg-card)] px-3 py-2 font-mono text-xs">
              {newRawKey.key}
            </code>
            <button
              type="button"
              onClick={() => void copyKey(newRawKey.key)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Tersalin" : "Salin"}
            </button>
          </div>
        </div>
      )}

      {/* Partner Keys Table */}
      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="border-b border-[var(--border-color)] px-4 py-3 text-xs font-bold text-[var(--heading-text)]">
          Daftar Partner & API Keys ({keys.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-color)] bg-[var(--bg-card-subtle)] text-[11px] font-semibold uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3">Partner</th>
                <th className="px-4 py-3">Prefix Key</th>
                <th className="px-4 py-3">Scopes & Wilayah</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Terakhir Dipakai</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-[var(--text-muted)]">
                    Memuat daftar partner MCP...
                  </td>
                </tr>
              ) : keys.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    Belum ada partner MCP terdaftar.
                  </td>
                </tr>
              ) : (
                keys.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--bg-hover)]/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-semibold text-[var(--heading-text)]">
                        <KeyRound className="h-3.5 w-3.5 text-emerald-500" />
                        <span>{row.partner_name}</span>
                      </div>
                      {row.description && (
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {row.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--text-muted)]">
                      {row.key_prefix}••••••
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {row.scopes.map((s) => (
                          <span
                            key={s}
                            className="rounded-full bg-slate-500/15 px-2 py-0.5 text-[10px] font-semibold"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                      <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                        Wilayah: {row.region_scope || "Nasional"} · PII:{" "}
                        {row.include_pii ? "Tampil" : "Disamarkan"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          row.is_active
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-red-500/15 text-red-600 dark:text-red-400"
                        }`}
                      >
                        {row.is_active ? "AKTIF" : "NONAKTIF"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-[var(--text-muted)]">
                      {row.last_used_at
                        ? new Date(row.last_used_at).toLocaleString("id-ID")
                        : "Belum pernah"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggle(row)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-color)] text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
                          title={row.is_active ? "Nonaktifkan" : "Aktifkan"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(row)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-500/30 text-red-500 hover:bg-red-500/10"
                          title="Hapus"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="border-b border-[var(--border-color)] px-4 py-3 text-xs font-bold text-[var(--heading-text)]">
          Audit Log Panggilan MCP Terbaru
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-color)] bg-[var(--bg-card-subtle)] text-[11px] font-semibold uppercase text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-2.5">Waktu</th>
                <th className="px-4 py-2.5">Partner</th>
                <th className="px-4 py-2.5">Method / Tool</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Durasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-color)]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[var(--text-muted)]">
                    Belum ada log panggilan MCP.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 text-[11px] text-[var(--text-muted)]">
                      {new Date(l.created_at).toLocaleString("id-ID")}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{l.partner_name}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">
                      {l.tool_name ? `${l.method} → ${l.tool_name}` : l.method}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          l.status === "ok"
                            ? "bg-emerald-500/15 text-emerald-600"
                            : "bg-red-500/15 text-red-600"
                        }`}
                      >
                        {l.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-[11px] text-[var(--text-muted)]">
                      {l.duration_ms != null ? `${l.duration_ms} ms` : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah Partner */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-color)] px-5 py-4">
              <h2 className="font-[family-name:var(--font-cabin)] text-base font-bold">
                Tambah Partner MCP Baru
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4 p-5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Nama Partner (slug) *
                </label>
                <input
                  type="text"
                  required
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  placeholder="Contoh: sekretariat_kultural"
                  className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Keterangan
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tujuan integrasi partner"
                  className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Batasan Kode Wilayah (Opsional)
                </label>
                <input
                  type="text"
                  value={regionScope}
                  onChange={(e) => setRegionScope(e.target.value)}
                  placeholder="Kosongkan untuk Nasional, atau isi mis. 32"
                  className="h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--bg-card)] px-3 text-sm outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--text-muted)]">
                  Scopes Akses
                </label>
                <div className="space-y-1.5">
                  {ALL_SCOPES.map((s) => (
                    <label key={s.value} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={scopes.includes(s.value)}
                        onChange={(e) =>
                          setScopes((prev) =>
                            e.target.checked
                              ? [...prev, s.value]
                              : prev.filter((x) => x !== s.value)
                          )
                        }
                      />
                      <span>{s.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={includePii}
                  onChange={(e) => setIncludePii(e.target.checked)}
                />
                <span>Tampilkan nomor kontak (PII) tanpa disamarkan</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-10 rounded-[10px] border border-[var(--border-color)] px-4 text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-[10px] bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving ? "Membuat..." : "Generate API Key"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
