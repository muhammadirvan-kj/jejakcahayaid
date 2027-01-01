"use client";

import dynamic from "next/dynamic";

const InteractiveMap = dynamic(() => import("./InteractiveMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[540px] items-center justify-center rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] text-sm text-[var(--text-muted)]">
      Menyiapkan peta interaktif...
    </div>
  ),
});

export default InteractiveMap;
