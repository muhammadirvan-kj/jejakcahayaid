import { query } from "@/lib/db";
import AnalitikCharts from "@/components/charts/AnalitikCharts";

export const dynamic = "force-dynamic";

export default async function AnalitikPage() {
  let topProvinces: { name: string; total: number; coord_ok: number }[] = [];
  let typologi: { name: string; total: number }[] = [];
  let coords: { name: string; value: number }[] = [];
  let levels: { name: string; total: number }[] = [];

  try {
    const [pRes, tRes, cRes, lRes] = await Promise.all([
      query<{ name: string; total: number; coord_ok: number }>(`
        SELECT COALESCE(r.name, s.provinsi_raw, 'Lainnya') AS name,
               count(*)::int AS total,
               count(*) FILTER (WHERE s.coord_quality = 'ok')::int AS coord_ok
        FROM simas_masjid s
        LEFT JOIN regions r ON r.code = s.prov_code AND r.level = 1
        GROUP BY 1
        ORDER BY total DESC
        LIMIT 10
      `),
      query<{ name: string; total: number }>(`
        SELECT COALESCE(typologi, 'Lainnya') AS name, count(*)::int AS total
        FROM simas_masjid
        GROUP BY 1
        ORDER BY total DESC
      `),
      query<{ name: string; value: number }>(`
        SELECT UPPER(coord_quality) AS name, count(*)::int AS value
        FROM simas_masjid
        GROUP BY 1
        ORDER BY value DESC
      `),
      query<{ name: string; total: number }>(`
        SELECT lfv.value_text AS name, count(*)::int AS total
        FROM location_field_values lfv
        JOIN field_definitions fd ON fd.id = lfv.field_id
        WHERE fd.key = 'level_masjid' AND lfv.value_text IS NOT NULL
        GROUP BY 1
        ORDER BY 1 ASC
      `),
    ]);
    topProvinces = pRes.rows;
    typologi = tRes.rows;
    coords = cRes.rows;
    levels = lRes.rows;
  } catch (err) {
    console.error("Analitik error:", err);
  }

  return (
    <AnalitikCharts
      topProvinces={topProvinces}
      typologi={typologi}
      coords={coords}
      levels={levels}
    />
  );
}
