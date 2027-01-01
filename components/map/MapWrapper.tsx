"use client";

import dynamic from "next/dynamic";
import type { MapSummary } from "./InteractiveMap";

const InteractiveMap = dynamic(() => import("./InteractiveMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[560px] items-center justify-center rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] text-sm text-[var(--text-muted)]">
      Memuat peta interaktif...
    </div>
  ),
});

export default function MapWrapper({
  type,
  label,
  initialSummary,
}: {
  type: string;
  label: string;
  initialSummary?: MapSummary;
}) {
  return (
    <InteractiveMap
      type={type}
      label={label}
      initialSummary={initialSummary}
    />
  );
}
