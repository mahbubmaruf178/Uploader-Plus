import { For, type JSX } from "solid-js";

export function SkeletonBlock(props: { class?: string }): JSX.Element {
  return <div class={`up-skeleton rounded-lg ${props.class || "h-4 w-full"}`} aria-hidden="true" />;
}

/**
 * Route-level fallback skeleton shown inside <Suspense> while a lazy-loaded page chunk loads.
 */
export function PageSkeleton(): JSX.Element {
  return (
    <div class="p-4 sm:p-6 w-full space-y-6 animate-fadeIn" aria-busy="true" aria-label="Loading page">
      {/* Top Header */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/70">
        <div class="space-y-2">
          <SkeletonBlock class="h-6 w-48 rounded-lg" />
          <SkeletonBlock class="h-3.5 w-72 max-w-full rounded-md" />
        </div>
        <div class="flex items-center gap-2">
          <SkeletonBlock class="h-9 w-24 rounded-xl" />
          <SkeletonBlock class="h-9 w-32 rounded-xl" />
        </div>
      </div>

      {/* KPI Strip */}
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <For each={[0, 1, 2, 3]}>
          {() => (
            <div class="p-4 rounded-2xl bg-[#0D1424]/70 border border-slate-800/80 space-y-3">
              <div class="flex items-center justify-between">
                <SkeletonBlock class="h-3 w-20 rounded" />
                <SkeletonBlock class="h-7 w-7 rounded-lg" />
              </div>
              <SkeletonBlock class="h-7 w-16 rounded-md" />
              <SkeletonBlock class="h-2.5 w-28 rounded" />
            </div>
          )}
        </For>
      </div>

      {/* Main List / Table Skeleton */}
      <ListSkeleton rows={5} />
    </div>
  );
}

/**
 * Dashboard skeleton matching the exact 4-card KPI grid + 2-column telemetry & activity layout.
 */
export function DashboardSkeleton(): JSX.Element {
  return (
    <div class="p-4 sm:p-6 w-full space-y-6" aria-busy="true" aria-label="Loading dashboard">
      {/* Header */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/70">
        <div class="space-y-2">
          <SkeletonBlock class="h-7 w-56 rounded-lg" />
          <SkeletonBlock class="h-3.5 w-80 max-w-full rounded-md" />
        </div>
        <div class="flex items-center gap-2">
          <SkeletonBlock class="h-9 w-28 rounded-xl" />
          <SkeletonBlock class="h-9 w-28 rounded-xl" />
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <For each={[0, 1, 2, 3]}>
          {() => (
            <div class="p-5 rounded-2xl bg-[#0D1424]/80 border border-slate-800/80 space-y-3.5">
              <div class="flex items-center justify-between">
                <SkeletonBlock class="h-3 w-24 rounded" />
                <SkeletonBlock class="h-8 w-8 rounded-xl" />
              </div>
              <SkeletonBlock class="h-8 w-20 rounded-md" />
              <div class="flex items-center gap-2">
                <SkeletonBlock class="h-3 w-16 rounded" />
                <SkeletonBlock class="h-3 w-20 rounded" />
              </div>
            </div>
          )}
        </For>
      </div>

      {/* 2-Column Main Panels */}
      <div class="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <For each={[0, 1]}>
          {() => (
            <div class="p-5 rounded-2xl bg-[#0D1424]/80 border border-slate-800/80 space-y-4">
              <div class="flex items-center justify-between">
                <SkeletonBlock class="h-4 w-40 rounded" />
                <SkeletonBlock class="h-6 w-20 rounded-lg" />
              </div>
              <div class="space-y-3">
                <For each={[0, 1, 2, 3]}>
                  {() => (
                    <div class="p-3 rounded-xl bg-slate-900/50 border border-slate-800/60 flex items-center justify-between gap-3">
                      <div class="flex items-center gap-3 flex-1 min-w-0">
                        <SkeletonBlock class="h-8 w-8 rounded-lg shrink-0" />
                        <div class="space-y-1.5 flex-1">
                          <SkeletonBlock class="h-3.5 w-3/4 rounded" />
                          <SkeletonBlock class="h-2.5 w-1/2 rounded" />
                        </div>
                      </div>
                      <SkeletonBlock class="h-5 w-16 rounded-full shrink-0" />
                    </div>
                  )}
                </For>
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

/**
 * Row list skeleton for Download Manager, Upload Manager, Local Files, Cloud Files, and Task Runner.
 */
export function ListSkeleton(props: { rows?: number }): JSX.Element {
  const items = () => Array.from({ length: props.rows || 5 }, (_, i) => i);
  return (
    <div class="space-y-2.5" aria-busy="true" aria-label="Loading items">
      <For each={items()}>
        {() => (
          <div class="p-4 rounded-xl bg-[#0D1424]/70 border border-slate-800/80 flex items-center justify-between gap-4">
            <div class="flex items-center gap-3 flex-1 min-w-0">
              <SkeletonBlock class="h-9 w-9 rounded-xl shrink-0" />
              <div class="space-y-2 flex-1 min-w-0">
                <div class="flex items-center gap-2">
                  <SkeletonBlock class="h-3.5 w-48 max-w-[60%] rounded" />
                  <SkeletonBlock class="h-4 w-16 rounded-full" />
                </div>
                <SkeletonBlock class="h-2 w-full rounded-full" />
                <div class="flex items-center gap-3">
                  <SkeletonBlock class="h-2.5 w-20 rounded" />
                  <SkeletonBlock class="h-2.5 w-16 rounded" />
                  <SkeletonBlock class="h-2.5 w-14 rounded" />
                </div>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <SkeletonBlock class="h-8 w-8 rounded-lg" />
              <SkeletonBlock class="h-8 w-8 rounded-lg" />
            </div>
          </div>
        )}
      </For>
    </div>
  );
}

/**
 * 2-column card grid skeleton for Host Manager and Cloud Files account overview.
 */
export function CardsGridSkeleton(props: { count?: number }): JSX.Element {
  const items = () => Array.from({ length: props.count || 6 }, (_, i) => i);
  return (
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6" aria-busy="true" aria-label="Loading cards">
      <For each={items()}>
        {() => (
          <div class="p-5 rounded-2xl bg-[#0D1424]/80 border border-slate-800/80 space-y-4">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <SkeletonBlock class="h-10 w-10 rounded-xl shrink-0" />
                <div class="space-y-1.5">
                  <SkeletonBlock class="h-4 w-32 rounded" />
                  <SkeletonBlock class="h-2.5 w-44 rounded" />
                </div>
              </div>
              <SkeletonBlock class="h-8 w-24 rounded-xl" />
            </div>
            <div class="p-3.5 rounded-xl bg-slate-900/50 border border-slate-800/60 space-y-2.5">
              <SkeletonBlock class="h-3.5 w-36 rounded" />
              <SkeletonBlock class="h-3 w-full rounded" />
              <SkeletonBlock class="h-3 w-2/3 rounded" />
            </div>
          </div>
        )}
      </For>
    </div>
  );
}
