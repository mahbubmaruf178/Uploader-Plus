import type { HostCategoryFilter, HostServiceItem } from "../../signals";

export interface CategoryTab {
  id: HostCategoryFilter;
  label: string;
  count: number;
}

export function buildCategoryTabs(list: HostServiceItem[]): CategoryTab[] {
  return [
    { id: "all", label: "All Hosts", count: list.length },
    { id: "configured", label: "Configured", count: list.filter((s) => (s.upload?.length || 0) > 0).length },
    { id: "cloud", label: "Cloud Drives", count: list.filter((s) => s.category === "cloud").length },
    { id: "s3", label: "S3 Compatible", count: list.filter((s) => s.category === "s3").length },
    { id: "video", label: "Video Hosts", count: list.filter((s) => s.category === "video").length },
    { id: "network", label: "FTP & CDN", count: list.filter((s) => s.category === "network").length },
  ];
}
