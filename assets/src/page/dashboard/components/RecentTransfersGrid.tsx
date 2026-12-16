import type { JSX } from "solid-js";
import type { DashboardStats } from "../types";
import { RecentDownloadsCard } from "./RecentDownloadsCard";
import { RecentUploadsCard } from "./RecentUploadsCard";

interface RecentTransfersGridProps {
  downloads: DashboardStats["downloads"];
  uploads: DashboardStats["uploads"];
}

export function RecentTransfersGrid(props: RecentTransfersGridProps): JSX.Element {
  return (
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <RecentDownloadsCard downloads={props.downloads} />
      <RecentUploadsCard uploads={props.uploads} />
    </div>
  );
}
