import type { JSX } from "solid-js";
import { useNavigate } from "@solidjs/router";
import type { ConfiguredProvider, DashboardAccountQuota, DashboardStats } from "../types";
import { AutoMotionTargetsCard } from "./AutoMotionTargetsCard";
import { DownloadsBreakdownCard } from "./DownloadsBreakdownCard";
import { HostAccountsCard } from "./HostAccountsCard";
import { UploadsBreakdownCard } from "./UploadsBreakdownCard";

interface SystemOverviewGridProps {
  stats: DashboardStats;
  configuredProviders: ConfiguredProvider[];
  quotasMap: Record<string, DashboardAccountQuota>;
}

export function SystemOverviewGrid(props: SystemOverviewGridProps): JSX.Element {
  const navigate = useNavigate();

  return (
    <>
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DownloadsBreakdownCard
          downloads={props.stats.downloads}
          storage={props.stats.storage}
          onOpenDownloader={() => navigate("/download")}
        />
        <UploadsBreakdownCard
          uploads={props.stats.uploads}
          automotion={props.stats.automotion}
          totalAccounts={props.stats.hosts.total_accounts || 0}
          onOpenUploader={() => navigate("/uploder")}
        />
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AutoMotionTargetsCard
          automotion={props.stats.automotion}
          onManageRules={() => navigate("/automotion")}
        />
        <HostAccountsCard
          hosts={props.stats.hosts}
          configuredProviders={props.configuredProviders}
          quotasMap={props.quotasMap}
          onOpenCloudFiles={() => navigate("/Cloud-files")}
          onOpenHostManager={() => navigate("/host")}
        />
      </div>
    </>
  );
}
