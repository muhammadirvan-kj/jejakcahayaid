import { BarChart3 } from "lucide-react";
import { query } from "@/lib/db";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AnalitikPage() {
  let typologi: { typologi: string; total: number }[] = [];
  let coords: { coord_quality: string; total: number }[] = [];

  try {
    const [tRes, cRes] = await Promise.all([
      query<{ typologi: string; total: number }>(
        `SELECT typologi, count(*)::int AS total FROM simas_masjid GROUP BY typologi ORDER BY total DESC`
      ),
      query<{ coord_quality: string; total: number }>(
        `SELECT coord_quality, count(*)::int AS total FROM simas_masjid GROUP BY coord_quality ORDER BY total DESC`
      ),
    ]);
    typologi = tRes.rows;
    coords = cRes.rows;
  } catch (err) {
    console.error("Analitik error:", err);
  }

  const maxT = Math.max(1, ...typologi.map((r) => r.total));
  const totalAll = coords.reduce((a, b) => a + b.total, 0) || 1;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <div className="mb-4 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-emerald-400" />
          <h2 className="text-lg font-bold">Distribusi Tipologi Masjid</h2>
        </div>
        <div className="space-y-3">
          {typologi.map((t) => {
            const pct = Math.max(2, (t.total / maxT) * 100);
            return (
              <div key={t.typologi} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--text-main)]">{t.typologi}</span>
                  <span className="font-semibold text-[var(--heading-text)]">
                    {formatNumber(t.total)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-card-subtle)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399]"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <h2 className="mb-4 text-lg font-bold">Kualitas Koordinat SIMAS</h2>
        <div className="space-y-3">
          {coords.map((c) => {
            const pct = ((c.total / totalAll) * 100).toFixed(1);
            return (
              <div
                key={c.coord_quality}
                className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-card-subtle)] px-4 py-3"
              >
                <span className="text-sm font-semibold uppercase text-[var(--text-main)]">
                  {c.coord_quality}
                </span>
                <div className="text-right">
                  <div className="font-bold text-[var(--heading-text)]">
                    {formatNumber(c.total)}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">{pct}%</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
