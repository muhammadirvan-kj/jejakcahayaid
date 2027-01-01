import { Target, CheckCircle2 } from "lucide-react";
import { query } from "@/lib/db";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface PeriodRow {
  id: string;
  year: number;
  quarter: number | null;
  label: string;
  status: string;
}

interface ObjectiveRow {
  id: string;
  period_id: string;
  region_level: string;
  title: string;
  description: string | null;
  weight: string;
  status: string;
}

interface KrRow {
  id: string;
  objective_id: string;
  title: string;
  measure_type: string;
  unit: string | null;
  data_source: string;
  field_key: string | null;
  target: string;
  weight: string;
}

export default async function OkrPage() {
  let periods: PeriodRow[] = [];
  let objectives: ObjectiveRow[] = [];
  let krs: KrRow[] = [];

  try {
    const [pRes, oRes, kRes] = await Promise.all([
      query<PeriodRow>(
        `SELECT id, year, quarter, label, status FROM okr_periods ORDER BY year DESC, quarter ASC NULLS FIRST`
      ),
      query<ObjectiveRow>(
        `SELECT id, period_id, region_level, title, description, weight, status FROM okr_objectives ORDER BY sort_order ASC, id ASC`
      ),
      query<KrRow>(
        `SELECT kr.id, kr.objective_id, kr.title, kr.measure_type, kr.unit, kr.data_source,
                fd.key AS field_key, kr.target, kr.weight
         FROM okr_key_results kr
         LEFT JOIN field_definitions fd ON fd.id = kr.field_id
         ORDER BY kr.id ASC`
      ),
    ]);
    periods = pRes.rows;
    objectives = oRes.rows;
    krs = kRes.rows;
  } catch (err) {
    console.error("OKR error:", err);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {periods.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5"
          >
            <div>
              <div className="text-xs uppercase tracking-wide text-[var(--text-muted)]">
                Periode {p.quarter ? `Kuartal ${p.quarter}` : "Tahunan"}
              </div>
              <div className="mt-1 font-[family-name:var(--font-cabin)] text-xl font-bold">
                {p.label}
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              {p.status}
            </span>
          </div>
        ))}
      </div>

      {objectives.map((obj) => {
        const objKrs = krs.filter((k) => k.objective_id === obj.id);
        return (
          <section
            key={obj.id}
            className="overflow-hidden rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)]"
          >
            <div className="border-b border-[var(--border-color)] bg-[var(--table-header-bg)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-emerald-500/15 p-2.5 text-emerald-400">
                    <Target className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold">{obj.title}</h2>
                    {obj.description && (
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {obj.description}
                      </p>
                    )}
                  </div>
                </div>
                <span className="rounded-full border border-indigo-500/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-semibold uppercase text-indigo-300">
                  Level: {obj.region_level} · Bobot {Number(obj.weight)}%
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-[var(--table-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-5 py-3">Key Result</th>
                    <th className="px-5 py-3">Sumber Field</th>
                    <th className="px-5 py-3">Target</th>
                    <th className="px-5 py-3">Bobot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--table-border)]">
                  {objKrs.map((kr) => (
                    <tr key={kr.id} className="hover:bg-[var(--bg-hover)]">
                      <td className="px-5 py-3 font-medium text-[var(--heading-text)]">
                        {kr.title}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-sky-400">
                        {kr.field_key ?? kr.data_source}
                      </td>
                      <td className="px-5 py-3 text-[var(--text-main)]">
                        {formatNumber(kr.target)} {kr.unit ?? ""}
                      </td>
                      <td className="px-5 py-3 text-[var(--text-muted)]">
                        {Number(kr.weight)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
