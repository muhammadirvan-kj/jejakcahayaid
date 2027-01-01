import { Users } from "lucide-react";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  region_code: string | null;
  region_name: string | null;
  is_active: boolean;
}

const ROLE_STYLE: Record<string, string> = {
  superadmin: "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30",
  admin_provinsi:
    "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
  admin_kabkota: "bg-sky-500/15 text-sky-400 border border-sky-500/30",
};

export default async function PenggunaPage() {
  let users: UserRow[] = [];
  try {
    const res = await query<UserRow>(
      `SELECT u.id, u.email, u.name, u.role, u.region_code, r.name AS region_name, u.is_active
       FROM users u
       LEFT JOIN regions r ON r.code = u.region_code
       ORDER BY
         CASE u.role
           WHEN 'superadmin' THEN 1
           WHEN 'admin_provinsi' THEN 2
           WHEN 'admin_kabkota' THEN 3
           ELSE 4
         END,
         u.email ASC`
    );
    users = res.rows;
  } catch (err) {
    console.error("Pengguna error:", err);
  }

  const countByRole = users.reduce<Record<string, number>>((acc, u) => {
    acc[u.role] = (acc[u.role] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">
            Superadmin
          </div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {countByRole.superadmin ?? 0}
          </div>
        </div>
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">
            Admin Provinsi
          </div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {countByRole.admin_provinsi ?? 0}
          </div>
        </div>
        <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
          <div className="text-xs uppercase text-[var(--text-muted)]">
            Admin Kab/Kota (Jabar &amp; Jatim)
          </div>
          <div className="mt-1 font-[family-name:var(--font-cabin)] text-2xl font-bold">
            {countByRole.admin_kabkota ?? 0}
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]">
        <div className="flex items-center gap-2 border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
          <Users className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold">
            Total {users.length} Akun Terdaftar
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-5 py-3">Nama</th>
                <th className="px-5 py-3">Email Workspace</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Wilayah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--table-border)]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[var(--bg-hover)]">
                  <td className="px-5 py-3 font-medium text-[var(--heading-text)]">
                    {u.name}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-sky-400">
                    {u.email}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                        ROLE_STYLE[u.role] ??
                        "bg-slate-500/15 text-slate-300 border border-slate-500/30"
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-[var(--text-muted)]">
                    {u.region_name ?? u.region_code ?? "Nasional"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
