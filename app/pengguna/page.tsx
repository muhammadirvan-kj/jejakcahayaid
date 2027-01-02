"use client";

import React, { useCallback, useEffect, useState } from "react";
import { LogIn, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useConfirm } from "@/components/ui/ConfirmModal";
import {
  DataTablePagination,
  DataTableSearch,
} from "@/components/ui/DataTableControls";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { useRegionScope } from "@/lib/useRegionScope";

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  region_code: string | null;
  region_name: string | null;
  is_active: boolean;
}

interface RegionOption {
  code: string;
  name: string;
}

const ROLE_STYLE: Record<string, string> = {
  superadmin: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/30",
  admin_provinsi:
    "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30",
  admin_kabkota: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30",
};

const ROLES = [
  { value: "superadmin", label: "Superadmin" },
  { value: "admin_provinsi", label: "Admin Provinsi" },
  { value: "admin_kabkota", label: "Admin Kab/Kota" },
];

export default function PenggunaPage() {
  const confirm = useConfirm();
  const scope = useRegionScope();
  const isProvAdmin = scope.isProvAdmin;
  const isNationalAdmin = scope.isNational;
  const [impersonatingId, setImpersonatingId] = useState<string | null>(null);
  const [rows, setRows] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("admin_kabkota");
  const [provCode, setProvCode] = useState("");
  const [kabCode, setKabCode] = useState("");
  const [provs, setProvs] = useState<RegionOption[]>([]);
  const [kabs, setKabs] = useState<RegionOption[]>([]);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/regions")
      .then((r) => r.json())
      .then((j) => setProvs(j.data ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isProvAdmin && scope.provCode) {
      setRole("admin_kabkota");
      setProvCode(scope.provCode);
      fetch(`/api/regions?parent=${encodeURIComponent(scope.provCode)}`)
        .then((r) => r.json())
        .then((j) => setKabs(j.data ?? []))
        .catch(() => {});
    }
  }, [isProvAdmin, scope.provCode]);

  const loadKabs = useCallback((parentProv: string) => {
    if (!parentProv) {
      setKabs([]);
      return;
    }
    fetch(`/api/regions?parent=${encodeURIComponent(parentProv)}`)
      .then((r) => r.json())
      .then((j) => setKabs(j.data ?? []))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({
        limit: String(pageSize),
        offset: String((page - 1) * pageSize),
      });
      if (q.trim()) sp.set("q", q.trim());
      if (roleFilter) sp.set("role", roleFilter);
      if (activeFilter) sp.set("active", activeFilter);

      const res = await fetch(`/api/users?${sp.toString()}`);
      const json = await res.json();
      setRows(json.data ?? []);
      setTotal(json.total ?? 0);
      setCounts(json.counts ?? {});
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, activeFilter, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  const resetForm = () => {
    setEditId(null);
    setName("");
    setEmail("");
    setRole("admin_kabkota");
    setProvCode(isProvAdmin && scope.provCode ? scope.provCode : "");
    setKabCode("");
    if (!isProvAdmin) setKabs([]);
    setErr("");
    setShowForm(false);
  };

  const openEdit = (u: UserRow) => {
    setEditId(u.id);
    setName(u.name);
    setEmail(u.email);
    setRole(u.role);
    const code = u.region_code ?? "";
    if (code.includes(".")) {
      const p = code.split(".")[0];
      setProvCode(p);
      setKabCode(code);
      loadKabs(p);
    } else if (code) {
      setProvCode(code);
      setKabCode("");
      loadKabs(code);
    } else {
      setProvCode("");
      setKabCode("");
      setKabs([]);
    }
    setErr("");
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");

    let resolvedRegionCode: string | null = null;
    if (role === "admin_provinsi") {
      if (!provCode) {
        setErr("Pilih provinsi untuk Admin Provinsi.");
        return;
      }
      resolvedRegionCode = provCode;
    } else if (role === "admin_kabkota") {
      if (!kabCode) {
        setErr("Pilih provinsi dan kabupaten/kota untuk Admin Kab/Kota.");
        return;
      }
      resolvedRegionCode = kabCode;
    }

    const ok = await confirm({
      title: editId ? "Konfirmasi Simpan Perubahan Akun" : "Konfirmasi Tambah Akun Baru",
      description: editId
        ? `Simpan perubahan akun "${name}" (${email})?`
        : `Tambahkan akun baru "${name}" (${email})?`,
      confirmLabel: "Ya, Simpan",
      cancelLabel: "Tidak",
      variant: "default",
    });
    if (!ok) return;

    setSaving(true);
    try {
      const url = editId ? `/api/users/${editId}` : "/api/users";
      const method = editId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          role,
          region_code: resolvedRegionCode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error?.message || json.error || "Gagal menyimpan pengguna.");
        return;
      }
      resetForm();
      await load();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: UserRow) => {
    const ok = await confirm({
      title: u.is_active ? "Nonaktifkan Akun" : "Aktifkan Akun",
      description: `Apakah Anda yakin ingin ${u.is_active ? "menonaktifkan" : "mengaktifkan"} akun "${u.name}" (${u.email})?`,
      confirmLabel: "Ya, Lanjutkan",
      cancelLabel: "Tidak",
      variant: u.is_active ? "danger" : "default",
    });
    if (!ok) return;
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !u.is_active }),
    });
    if (res.ok) await load();
  };

  const handleImpersonate = async (u: UserRow) => {
    const ok = await confirm({
      title: "Masuk sebagai Akun Ini (Impersonate)",
      description: `Anda akan masuk sementara sebagai "${u.name}" (${u.email}). Anda bisa kembali ke akun asli kapan saja lewat tombol di banner atas.`,
      confirmLabel: "Masuk sebagai Akun Ini",
    });
    if (!ok) return;
    setImpersonatingId(u.id);
    try {
      const res = await fetch("/api/auth/impersonate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error?.message || json.error || "Gagal impersonate akun.");
        return;
      }
      toast.success(`Berhasil masuk sebagai ${u.name}.`);
      window.location.href = "/";
    } finally {
      setImpersonatingId(null);
    }
  };

  const canImpersonateRow = (u: UserRow) => {
    if (!u.is_active) return false;
    if (isNationalAdmin) {
      return u.role === "admin_provinsi" || u.role === "admin_kabkota";
    }
    if (isProvAdmin && scope.provCode) {
      return (
        u.role === "admin_kabkota" &&
        Boolean(u.region_code?.startsWith(`${scope.provCode}.`))
      );
    }
    return false;
  };

  const handleDelete = async (u: UserRow) => {
    const ok = await confirm({
      title: "Hapus Pengguna",
      description: `Hapus pengguna "${u.name}" (${u.email})?`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/users/${u.id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success(`Pengguna "${u.name}" berhasil dihapus.`);
      await load();
    } else {
      toast.error("Gagal menghapus pengguna.");
    }
  };

  const inputClass =
    "h-10 w-full rounded-[10px] border border-[var(--border-color)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-main)] outline-none focus:border-emerald-500";

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">Superadmin</div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {counts.superadmin ?? 0}
          </div>
        </div>
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">Admin Provinsi</div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {counts.admin_provinsi ?? 0}
          </div>
        </div>
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">Admin Kab/Kota</div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {counts.admin_kabkota ?? 0}
          </div>
        </div>
      </div>

      {/* Toolbar search, multi-filter, tambah */}
      <div className="flex flex-wrap items-center gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <DataTableSearch
          value={q}
          onChange={(v) => {
            setQ(v);
            setPage(1);
          }}
          placeholder="Cari nama, email, atau wilayah..."
        />
        {!isProvAdmin && (
          <SearchableSelect
            value={roleFilter}
            onChange={(v) => {
              setRoleFilter(v);
              setPage(1);
            }}
            options={[{ value: "", label: "Semua Role" }, ...ROLES]}
            placeholder="Semua Role"
            className="w-44"
          />
        )}
        <SearchableSelect
          value={activeFilter}
          onChange={(v) => {
            setActiveFilter(v);
            setPage(1);
          }}
          options={[
            { value: "", label: "Semua Status" },
            { value: "true", label: "Aktif" },
            { value: "false", label: "Nonaktif" },
          ]}
          placeholder="Semua Status"
          className="w-40"
        />
        <button
          type="button"
          onClick={() => {
            if (showForm) resetForm();
            else setShowForm(true);
          }}
          className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
        >
          <Plus className="h-4 w-4" />
          {showForm ? "Tutup Form" : "Tambah Pengguna"}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-[14px] border border-emerald-500/40 bg-[var(--bg-card)] p-5"
        >
          <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-500">
            {editId ? "Edit Pengguna" : "Tambah Pengguna Baru"}
          </h3>
          {err && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
              {err}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Nama *
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Admin Jawa Barat"
                className={inputClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Email Workspace *
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={Boolean(editId)}
                placeholder="admin@jejakcahaya.id"
                className={`${inputClass} disabled:opacity-60`}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Role
              </label>
              <SearchableSelect
                value={role}
                disabled={isProvAdmin}
                onChange={(nextRole) => {
                  setRole(nextRole);
                  if (nextRole === "superadmin") {
                    setProvCode("");
                    setKabCode("");
                    setKabs([]);
                  } else if (nextRole === "admin_provinsi") {
                    setKabCode("");
                  }
                }}
                options={
                  isProvAdmin
                    ? [{ value: "admin_kabkota", label: "Admin Kab/Kota" }]
                    : ROLES
                }
                placeholder="Pilih Role"
              />
            </div>
            {role !== "superadmin" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Provinsi *
                </label>
                <SearchableSelect
                  value={provCode}
                  disabled={isProvAdmin}
                  onChange={(p) => {
                    setProvCode(p);
                    setKabCode("");
                    loadKabs(p);
                  }}
                  options={[
                    { value: "", label: "-- Pilih Provinsi --" },
                    ...provs.map((p) => ({
                      value: p.code,
                      label: `${p.name} (${p.code})`,
                    })),
                  ]}
                  placeholder="-- Pilih Provinsi --"
                />
              </div>
            )}
            {role === "admin_kabkota" && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Kabupaten / Kota *
                </label>
                <SearchableSelect
                  value={kabCode}
                  onChange={setKabCode}
                  disabled={!provCode}
                  options={[
                    { value: "", label: "-- Pilih Kab/Kota --" },
                    ...kabs.map((k) => ({
                      value: k.code,
                      label: `${k.name} (${k.code})`,
                    })),
                  ]}
                  placeholder="-- Pilih Kab/Kota --"
                />
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : editId ? "Simpan Perubahan" : "Simpan Pengguna"}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-[10px] border border-[var(--border-color)] px-4 py-2 text-sm font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
          <Users className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-bold">Daftar Pengguna ({total})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="w-12 px-4 py-3 text-center">No</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Email Workspace</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Wilayah</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {loading && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Memuat data pengguna...
                  </td>
                </tr>
              )}
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[var(--text-muted)]">
                    Tidak ada pengguna yang cocok dengan filter.
                  </td>
                </tr>
              )}
              {!loading &&
                rows.map((u, idx) => (
                  <tr key={u.id} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-4 py-3 text-center text-xs text-[var(--text-dim)]">
                      {(page - 1) * pageSize + idx + 1}
                    </td>
                    <td className="px-4 py-3 font-medium text-[var(--heading-text)]">
                      {u.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-sky-600 dark:text-sky-400">
                      {u.email}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                          ROLE_STYLE[u.role] ??
                          "bg-slate-500/15 text-slate-500 border border-slate-500/30"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {u.region_name ?? u.region_code ?? "Nasional"}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleActive(u)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                          u.is_active
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                            : "bg-slate-500/15 text-slate-500 border border-slate-500/30"
                        }`}
                      >
                        {u.is_active ? "Aktif" : "Nonaktif"}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        {canImpersonateRow(u) && (
                          <button
                            type="button"
                            disabled={impersonatingId === u.id}
                            onClick={() => void handleImpersonate(u)}
                            title="Masuk sebagai akun ini (Impersonate)"
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                          >
                            <LogIn className="h-3.5 w-3.5" />
                            <span>
                              {impersonatingId === u.id ? "..." : "Impersonate"}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          title="Edit"
                          className="rounded-lg border border-[var(--border-color)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--heading-text)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(u)}
                          title="Hapus"
                          className="rounded-lg border border-red-500/30 p-1.5 text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <DataTablePagination
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
