import { getAnalyticsData } from "@/db/queries/analytics";
import { getSessionUser } from "@/lib/auth";
import { enforceAnalyticsRegionScope } from "@/lib/permissions";
import { AnalitikDashboard } from "@/components/charts/AnalitikDashboard";

export const dynamic = "force-dynamic";

export default async function AnalitikPage() {
  const user = await getSessionUser();
  const scoped = user ? enforceAnalyticsRegionScope(user, {}) : {};
  const initialData = await getAnalyticsData({
    type: "all",
    prov: scoped.prov,
    kab: scoped.kab,
    kec: scoped.kec,
  });
  return <AnalitikDashboard initialData={initialData} />;
}
