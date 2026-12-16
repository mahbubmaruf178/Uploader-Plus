/**
 * @file dashboard/page.tsx
 * @description Central system telemetry, overview metrics, and quick action hub.
 */

import { Show, type JSX } from "solid-js";
import { DashboardSkeleton } from "@/components/Skeleton";
import { useDashboardData } from "./useDashboardData";
import { QuickActionsBar } from "./components/QuickActionsBar";
import { KpiCardsGrid } from "./components/KpiCardsGrid";
import { SystemOverviewGrid } from "./components/SystemOverviewGrid";
import { RecentTransfersGrid } from "./components/RecentTransfersGrid";

export function Dashboard(): JSX.Element {
  const { dashStats, initialLoaded, quotasMap, configuredProviders, fetchDashboardStats } =
    useDashboardData();

  return (
    <Show when={initialLoaded()} fallback={<DashboardSkeleton />}>
      <div class="p-3 sm:p-5 lg:p-6 mx-auto space-y-5 sm:space-y-6">
        <QuickActionsBar onRefresh={fetchDashboardStats} />

        <KpiCardsGrid
          stats={dashStats()}
          configuredProviders={configuredProviders()}
        />

        <SystemOverviewGrid
          stats={dashStats()}
          configuredProviders={configuredProviders()}
          quotasMap={quotasMap()}
        />

        <RecentTransfersGrid
          downloads={dashStats().downloads}
          uploads={dashStats().uploads}
        />
      </div>
    </Show>
  );
}

export default Dashboard;
