import { getAnalitikChartsData } from "@/db/queries/stats";
import AnalitikCharts from "@/components/charts/AnalitikCharts";

export const dynamic = "force-dynamic";

export default async function AnalitikPage() {
  let topProvinces: { name: string; total: number; coord_ok: number }[] = [];
  let typologi: { name: string; total: number }[] = [];
  let coords: { name: string; value: number }[] = [];
  let levels: { name: string; total: number }[] = [];

  try {
    const data = await getAnalitikChartsData();
    topProvinces = data.topProvinces;
    typologi = data.typologi;
    coords = data.coords;
    levels = data.levels;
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
