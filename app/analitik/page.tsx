import { getAnalyticsData } from "@/db/queries/analytics";
import { AnalitikDashboard } from "@/components/charts/AnalitikDashboard";

export const dynamic = "force-dynamic";

export default async function AnalitikPage() {
  const initialData = await getAnalyticsData({ type: "all" });
  return <AnalitikDashboard initialData={initialData} />;
}
