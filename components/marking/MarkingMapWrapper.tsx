"use client";

import dynamic from "next/dynamic";

const MarkingMap = dynamic(() => import("./MarkingMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] items-center justify-center rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] text-sm text-[var(--text-muted)]">
      Menyiapkan peta marking...
    </div>
  ),
});

export default MarkingMap;
