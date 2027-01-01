import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, ArrowRight } from "lucide-react";
import { getLocationPrecisionSummary } from "@/db/queries/stats";
import { getSessionUser } from "@/lib/auth";
import { resolveScopedRegionFilter } from "@/lib/permissions";
import { ENTITY_CONFIG, type LocationType } from "@/lib/constants";
import MapWrapper from "@/components/map/MapWrapper";

export const dynamic = "force-dynamic";

export default async function PetaTypePage({
  params,
}: {
  params: Promise<{ type: string }>;
}) {
  const { type } = await params;
  const meta = ENTITY_CONFIG[type as LocationType];
  if (!meta) notFound();

  const user = await getSessionUser();
  const regionScope = user
    ? resolveScopedRegionFilter(user, undefined)
    : undefined;

  let summary = { total: 0, exact: 0, kecamatan: 0, unknown: 0 };
  try {
    summary = await getLocationPrecisionSummary(type, regionScope);
  } catch (err) {
    console.error("Peta type error:", err);
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-purple-500/15 p-3 text-purple-500">
              <MapPin className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Peta Sebaran {meta.plural}</h2>
              <p className="mt-1 max-w-2xl text-sm text-[var(--text-muted)]">
                {meta.shortDesc}
              </p>
            </div>
          </div>
          <Link
            href={`/direktori/${type}`}
            className="inline-flex items-center gap-2 rounded-[10px] bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-2 text-sm font-semibold text-white shadow-[0_2px_10px_rgba(16,185,129,0.3)]"
          >
            Buka Direktori {meta.label}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      <MapWrapper type={type} label={meta.plural} initialSummary={summary} />
    </div>
  );
}
