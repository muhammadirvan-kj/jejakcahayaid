export default function LocationDetailLoading() {
  return (
    <div className="space-y-6">
      {/* Banner indikator loading jelas */}
      <div className="flex items-center justify-between gap-3">
        <div className="h-9 w-48 animate-pulse rounded-[10px] bg-slate-200 dark:bg-slate-800" />
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
          Sedang memuat detail lokasi...
        </div>
      </div>

      {/* Header card skeleton */}
      <div className="animate-pulse rounded-[16px] border border-[var(--border-color)] bg-[var(--bg-card)] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3 flex-1">
            <div className="flex items-center gap-2">
              <div className="h-5 w-20 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-5 w-24 rounded-full bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="h-7 w-2/3 max-w-md rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-1/2 max-w-sm rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div className="h-10 w-36 rounded-[10px] bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>

      {/* 3 Highlight cards skeleton */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="animate-pulse rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-4 space-y-2"
          >
            <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-6 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      {/* Content grid skeleton */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 animate-pulse rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        </div>
        <div className="animate-pulse rounded-[14px] border border-[var(--border-color)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="h-5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-56 w-full rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    </div>
  );
}
