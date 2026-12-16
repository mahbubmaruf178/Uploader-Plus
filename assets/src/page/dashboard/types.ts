import type { JSX } from "solid-js";

export interface DashboardDownloadItem {
  id: string;
  name: string;
  status: string;
  engine?: string;
  downloaded?: number;
  size?: number;
  progress?: number;
  [key: string]: any;
}

export interface DashboardUploadItem {
  id: string;
  name: string;
  status: string;
  host?: string;
  account_title?: string;
  source?: string;
  percent?: number;
  video_url?: string;
  [key: string]: any;
}

export interface DashboardAutoMotionTarget {
  enabled?: boolean;
  host: string;
  account_title?: string;
  extensions?: string[];
  [key: string]: any;
}

export interface DashboardHostAccount {
  title: string;
  host: string;
  [key: string]: any;
}

export interface DashboardAccountQuota {
  provider: string;
  title: string;
  supported: boolean;
  used_bytes: number;
  total_bytes: number;
  free_bytes: number;
  used_percent: number;
}

export interface DashboardStats {
  downloads: {
    total: number;
    downloading: number;
    queued: number;
    paused: number;
    completed: number;
    failed: number;
    http_count: number;
    torrent_count: number;
    download_speed: number;
    upload_speed: number;
    total_downloaded_bytes: number;
    total_size_bytes: number;
    recent: DashboardDownloadItem[];
    [key: string]: any;
  };
  uploads: {
    total: number;
    auto_total: number;
    manual_total: number;
    uploading: number;
    queued: number;
    paused: number;
    completed: number;
    failed: number;
    upload_speed: number;
    total_uploaded_bytes: number;
    recent: DashboardUploadItem[];
    [key: string]: any;
  };
  automotion: {
    config_count: number;
    active_count: number;
    disabled_count: number;
    active_uploads: number;
    targets: DashboardAutoMotionTarget[];
    [key: string]: any;
  };
  hosts: {
    total_accounts: number;
    doodstream_count?: number;
    streamtape_count?: number;
    google_drive_count?: number;
    pikpak_share_count?: number;
    terabox_count?: number;
    counts?: Record<string, number>;
    providers_count: number;
    accounts: DashboardHostAccount[];
    [key: string]: any;
  };
  storage: {
    local_video_count: number;
    local_video_bytes: number;
    disk_free_bytes: number;
    db_path: string;
    [key: string]: any;
  };
  config: Record<string, any> | null;
  timestamp: string;
}

export interface ConfiguredProvider {
  key: string;
  count: number;
  label: string;
  short: string;
  icon: (cls?: string) => JSX.Element;
}

export interface StatusTile {
  label: string;
  value: number;
  boxClass: string;
  labelClass: string;
  valueClass: string;
}
