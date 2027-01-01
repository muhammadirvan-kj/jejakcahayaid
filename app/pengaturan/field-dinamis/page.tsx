import { SlidersHorizontal } from "lucide-react";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

interface FieldRow {
  id: string;
  key: string;
  label: string;
  description: string | null;
  field_type: string;
  is_required: boolean;
  is_active: boolean;
  applies_to: string[];
  options: string[] | null;
  group_label: string | null;
  sort_order: number;
}

export default async function FieldDinamisPage() {
  let rows: FieldRow[] = [];
  try {
    const res = await query<FieldRow>(
      `SELECT id, key, label, description, field_type, is_required, is_active,
              applies_to, options, group_label, sort_order
       FROM field_definitions
       ORDER BY sort_order ASC, id ASC`
    );
    rows = res.rows;
  } catch (err) {
    console.error("Field dinamis error:", err);
  }

  const grouped = new Map<string, FieldRow[]>();
  for (const r of rows) {
    const g = r.group_label || "Umum";
    const list = grouped.get(g) ?? [];
    list.push(r);
    grouped.set(g, list);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-purple-500/15 p-2.5 text-purple-400">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold">
              {rows.length} Field Dinamis Terdaftar
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Tanpa ALTER TABLE — mencakup profil SIMAS, SDM masjid, Levelisasi 5 Level, dan 8 dimensi IPMI.
            </p>
          </div>
        </div>
      </div>

      {Array.from(grouped.entries()).map(([groupName, items]) => (
        <section
          key={groupName}
          className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]"
        >
          <div className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] px-5 py-3">
            <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-400">
              {groupName} ({items.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-5 py-3">Label</th>
                  <th className="px-5 py-3">Key</th>
                  <th className="px-5 py-3">Tipe</th>
                  <th className="px-5 py-3">Segmen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--table-border)]">
                {items.map((f) => (
                  <tr key={f.id} className="hover:bg-[var(--bg-hover)]">
                    <td className="px-5 py-3">
                      <div className="font-semibold text-[var(--heading-text)]">
                        {f.label}
                      </div>
                      {f.description && (
                        <div className="text-xs text-[var(--text-muted)]">
                          {f.description}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-sky-400">
                      {f.key}
                    </td>
                    <td className="px-5 py-3">
                      <span className="inline-flex rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-indigo-300">
                        {f.field_type}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-[var(--text-muted)]">
                      {f.applies_to.join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
