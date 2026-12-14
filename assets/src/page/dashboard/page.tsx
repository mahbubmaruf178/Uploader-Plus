/**
 * @file dashboard/page.tsx
 * @description Central system telemetry, overview metrics, and quick action hub.
 * Features:
 * - Aggregated live telemetry (CPU, RAM, Disk partitions, Network latency).
 * - Multi-engine download metrics (HTTP dynamic multi-segment + BitTorrent).
 * - Host upload and AutoMotion pipeline execution statistics.
 * - Interactive connection tester and recent activity logs.
 */

import { For, Show, createMemo, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import { DashboardSkeleton } from "@/components/Skeleton";
import { getProviderBadge } from "@/lib/providers";
import ws from "@/lib/ws";

interface DashboardDownloadItem {
  id: string;
  name: string;
  status: string;
  engine?: string;
  downloaded?: number;
  size?: number;
  progress?: number;
  [key: string]: any;
}

interface DashboardUploadItem {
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

interface DashboardAutoMotionTarget {
  enabled?: boolean;
  host: string;
  account_title?: string;
  extensions?: string[];
  [key: string]: any;
}

interface DashboardHostAccount {
  title: string;
  host: string;
  [key: string]: any;
}

interface DashboardAccountQuota {
  provider: string;
  title: string;
  supported: boolean;
  used_bytes: number;
  total_bytes: number;
  free_bytes: number;
  used_percent: number;
}

interface DashboardStats {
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

const formatBytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

const formatSpeedBps = (bytesPerSec: number): string => {
  if (!bytesPerSec || bytesPerSec <= 0) return "0 B/s";
  return `${formatBytes(bytesPerSec)}/s`;
};

const statusBadgeClass = (status?: string): string => {
  const s = (status || "").toUpperCase();
  if (s === "COMPLETED") return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
  if (s === "DOWNLOADING" || s === "UPLOADING" || s === "STARTING" || s === "RESUMING")
    return "bg-indigo-500/10 text-indigo-400 border-indigo-500/30";
  if (s === "QUEUED") return "bg-sky-500/10 text-sky-400 border-sky-500/30";
  if (s === "PAUSED" || s === "PAUSING" || s === "CANCELLED")
    return "bg-amber-500/10 text-amber-400 border-amber-500/30";
  if (s === "FAILED") return "bg-rose-500/10 text-rose-400 border-rose-500/30";
  return "bg-slate-500/10 text-slate-400 border-slate-500/30";
};

const hostBadgeMeta = (host?: string): { cls: string; short: string; label: string } => {
  const b = getProviderBadge(host);
  return { cls: b.cls, short: b.short, label: b.label };
};

export function Dashboard(): JSX.Element {
  const [quotasMap, setQuotasMap] = createSignal<Record<string, DashboardAccountQuota>>({});
  const loadQuotas = async () => {
    try {
      const res = await ws.request("host/quota", {});
      if (res?.status === "ok" && Array.isArray(res.quotas)) {
        const next: Record<string, DashboardAccountQuota> = {};
        for (const q of res.quotas as DashboardAccountQuota[]) {
          if (q?.provider) next[`${q.provider}-${q.title}`] = q;
        }
        setQuotasMap(next);
      }
    } catch (_) {}
  };

  onMount(() => {
    void loadQuotas();
  });

  const navigate = useNavigate();

  const [dashStats, setDashStats] = createSignal<DashboardStats>({
    downloads: {
      total: 0,
      downloading: 0,
      queued: 0,
      paused: 0,
      completed: 0,
      failed: 0,
      http_count: 0,
      torrent_count: 0,
      download_speed: 0,
      upload_speed: 0,
      total_downloaded_bytes: 0,
      total_size_bytes: 0,
      recent: [],
    },
    uploads: {
      total: 0,
      auto_total: 0,
      manual_total: 0,
      uploading: 0,
      queued: 0,
      paused: 0,
      completed: 0,
      failed: 0,
      upload_speed: 0,
      total_uploaded_bytes: 0,
      recent: [],
    },
    automotion: {
      config_count: 0,
      active_count: 0,
      disabled_count: 0,
      active_uploads: 0,
      targets: [],
    },
    hosts: {
      total_accounts: 0,
      counts: {},
      providers_count: 0,
      accounts: [],
    },
    storage: {
      local_video_count: 0,
      local_video_bytes: 0,
      disk_free_bytes: 0,
      db_path: "./data/uploaderplus.db",
    },
    config: null,
    timestamp: "",
  });
  const [initialLoaded, setInitialLoaded] = createSignal(false);

  const fetchDashboardStats = () => {
    if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
      ws.send("dashboard/stats", {});
    }
  };

  onMount(() => {
    if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
      fetchDashboardStats();
    }

    const onOpen = () => {
      fetchDashboardStats();
    };

    const onStats = (data: any) => {
      if (data && data.status === "ok") {
        setInitialLoaded(true);
        setDashStats((prev) => ({
          downloads: data.downloads || prev.downloads,
          uploads: data.uploads || prev.uploads,
          automotion: data.automotion || prev.automotion,
          hosts: data.hosts || prev.hosts,
          storage: data.storage || prev.storage,
          config: data.config || prev.config,
          timestamp: data.timestamp || prev.timestamp,
        }));
      }
    };

    const fallbackTimer = setTimeout(() => setInitialLoaded(true), 2000);

    ws.on("ws/open", onOpen);
    ws.on("dashboard/stats", onStats);
    ws.on("automotion/task-queued", fetchDashboardStats);
    ws.on("automotion/task-started", fetchDashboardStats);
    ws.on("automotion/task-completed", fetchDashboardStats);
    ws.on("automotion/task-failed", fetchDashboardStats);
    ws.on("host/upload-complete", fetchDashboardStats);
    ws.on("host/upload-error", fetchDashboardStats);

    ws.subscribe("automotion");
    ws.subscribe("uploads");

    const interval = setInterval(fetchDashboardStats, 2000);

    onCleanup(() => {
      clearTimeout(fallbackTimer);
      clearInterval(interval);
      ws.unsubscribe("automotion");
      ws.unsubscribe("uploads");
      ws.off("ws/open", onOpen);
      ws.off("dashboard/stats", onStats);
      ws.off("automotion/task-queued", fetchDashboardStats);
      ws.off("automotion/task-started", fetchDashboardStats);
      ws.off("automotion/task-completed", fetchDashboardStats);
      ws.off("automotion/task-failed", fetchDashboardStats);
      ws.off("host/upload-complete", fetchDashboardStats);
      ws.off("host/upload-error", fetchDashboardStats);
    });
  });

  const dl = () => dashStats().downloads;
  const up = () => dashStats().uploads;
  const am = () => dashStats().automotion;
  const hm = () => dashStats().hosts;
  const st = () => dashStats().storage;

  const configuredProviders = createMemo(() => {
    const counts = hm().counts || {};
    return Object.entries(counts)
      .filter(([, count]) => Number(count) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]))
      .map(([key, count]) => {
        const badge = getProviderBadge(key);
        return {
          key,
          count: Number(count),
          label: badge.label,
          short: badge.short,
          icon: badge.icon,
        };
      });
  });

  return (
    <Show when={initialLoaded()} fallback={<DashboardSkeleton />}>
    <div class="p-3 sm:p-5 lg:p-6 mx-auto space-y-5 sm:space-y-6">
      {/* Page Header */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-slate-800">
        <div class="min-w-0">
          <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <span class="text-indigo-400 flex items-center">{Icons.activity("w-6 h-6")}</span>
            <span>System Command Dashboard</span>
          </h1>
          <p class="text-xs sm:text-sm text-slate-400 mt-0.5">
            Live SQLite Telemetry · Downloads, Uploads, AutoMotion Rules &amp; Host Accounts Overview
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchDashboardStats}
            class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            {Icons.refresh("w-3.5 h-3.5")}
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Top 4 Primary KPI Cards */}
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Downloads KPI */}
        <div
          onClick={() => navigate("/download")}
          class="bg-[#0D1424] hover:border-indigo-500/40 border border-slate-800/80 rounded-2xl p-5 shadow-lg transition-all cursor-pointer group"
        >
          <div class="flex items-center justify-between mb-3">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-400">All Downloads</span>
            <span class="h-9 w-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-lg">
              ⬇️
            </span>
          </div>
          <div class="flex items-baseline justify-between">
            <span class="text-3xl font-extrabold text-white font-mono">{dl().total || 0}</span>
            <span class="text-xs font-mono font-bold text-indigo-400">
              ↓ {formatSpeedBps(dl().download_speed || 0)}
            </span>
          </div>
          <div class="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              HTTP: <strong class="text-slate-200">{dl().http_count || 0}</strong> · Torrent:{" "}
              <strong class="text-slate-200">{dl().torrent_count || 0}</strong>
            </span>
            <span class="font-mono text-slate-300">{formatBytes(dl().total_downloaded_bytes || 0)}</span>
          </div>
        </div>

        {/* 2. Uploads KPI */}
        <div
          onClick={() => navigate("/uploder")}
          class="bg-[#0D1424] hover:border-sky-500/40 border border-slate-800/80 rounded-2xl p-5 shadow-lg transition-all cursor-pointer group"
        >
          <div class="flex items-center justify-between mb-3">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-400">All Uploads</span>
            <span class="h-9 w-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
              {Icons.cloudUpload("w-5 h-5")}
            </span>
          </div>
          <div class="flex items-baseline justify-between">
            <span class="text-3xl font-extrabold text-white font-mono">{up().total || 0}</span>
            <span class="text-xs font-mono font-bold text-sky-400">
              ↑ {formatSpeedBps(up().upload_speed || 0)}
            </span>
          </div>
          <div class="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Auto: <strong class="text-slate-200">{up().auto_total || 0}</strong> · Manual:{" "}
              <strong class="text-slate-200">{up().manual_total || 0}</strong>
            </span>
            <span class="font-mono text-slate-300">{formatBytes(up().total_uploaded_bytes || 0)}</span>
          </div>
        </div>

        {/* 3. AutoMotion Config & Active Count KPI */}
        <div
          onClick={() => navigate("/automotion")}
          class="bg-[#0D1424] hover:border-emerald-500/40 border border-slate-800/80 rounded-2xl p-5 shadow-lg transition-all cursor-pointer group"
        >
          <div class="flex items-center justify-between mb-3">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-400">AutoMotion Config</span>
            <span class="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              {Icons.bot("w-5 h-5")}
            </span>
          </div>
          <div class="flex items-baseline justify-between">
            <div>
              <span class="text-3xl font-extrabold text-white font-mono">{am().config_count || 0}</span>
              <span class="text-xs text-slate-400 ml-1.5">rules</span>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 flex items-center gap-1">
              {Icons.zap("w-3 h-3")} <span>{am().active_count || 0} Active</span>
            </span>
          </div>
          <div class="mt-3 pt-3 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Enabled: <strong class="text-emerald-400">{am().active_count || 0}</strong> · Disabled:{" "}
              <strong class="text-amber-400">{am().disabled_count || 0}</strong>
            </span>
            <span>
              Queue: <strong class="text-indigo-400">{am().active_uploads || 0}</strong>
            </span>
          </div>
        </div>

        {/* 4. Host Manager Count KPI */}
        <div
          onClick={() => navigate("/host")}
          class="bg-[#0D1424] hover:border-purple-500/40 border border-slate-800/80 rounded-2xl p-5 shadow-lg transition-all cursor-pointer group"
        >
          <div class="flex items-center justify-between mb-3">
            <span class="text-xs font-bold uppercase tracking-wider text-slate-400">Host Manager</span>
            <span class="h-9 w-9 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
              {Icons.server("w-5 h-5")}
            </span>
          </div>
          <div class="flex items-baseline justify-between">
            <div>
              <span class="text-3xl font-extrabold text-white font-mono">{hm().total_accounts || 0}</span>
              <span class="text-xs text-slate-400 ml-1.5">accounts</span>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-500/10 text-purple-300 border border-purple-500/25">
              {hm().providers_count || 0} Providers
            </span>
          </div>
          <div class="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-slate-400 font-mono">
            <Show
              when={configuredProviders().length > 0}
              fallback={<span class="text-slate-500 font-sans">No providers configured yet</span>}
            >
              <For each={configuredProviders().slice(0, 4)}>
                {(prov) => (
                  <span title={`${prov.label}: ${prov.count}`} class="flex items-center gap-1">
                    <span class="text-purple-300 flex items-center">{prov.icon("w-3.5 h-3.5")}</span>
                    <strong class="text-slate-200">{prov.count}</strong>
                  </span>
                )}
              </For>
              <Show when={configuredProviders().length > 4}>
                <span class="text-slate-500">+{configuredProviders().length - 4} more</span>
              </Show>
            </Show>
          </div>
        </div>
      </div>

      {/* Detailed Breakdown Section: Downloads & Uploads Status Counts */}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Downloads Detailed Breakdown */}
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-base font-bold text-white flex items-center gap-2">
                <span>⬇️ Downloader Status Breakdown</span>
              </h2>
              <p class="text-xs text-slate-400">All download states persisted in SQLite</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/download")}
              class="text-xs font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
            >
              Open Downloader →
            </button>
          </div>

          <div class="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-slate-400">All</div>
              <div class="text-xl font-extrabold font-mono text-white mt-1">{dl().total || 0}</div>
            </div>
            <div class="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-indigo-300">Active</div>
              <div class="text-xl font-extrabold font-mono text-indigo-400 mt-1">{dl().downloading || 0}</div>
            </div>
            <div class="bg-sky-500/5 border border-sky-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-sky-300">Queued</div>
              <div class="text-xl font-extrabold font-mono text-sky-400 mt-1">{dl().queued || 0}</div>
            </div>
            <div class="bg-amber-500/5 border border-amber-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-amber-300">Paused</div>
              <div class="text-xl font-extrabold font-mono text-amber-400 mt-1">{dl().paused || 0}</div>
            </div>
            <div class="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-emerald-300">Done</div>
              <div class="text-xl font-extrabold font-mono text-emerald-400 mt-1">{dl().completed || 0}</div>
            </div>
            <div class="bg-rose-500/5 border border-rose-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-rose-300">Failed</div>
              <div class="text-xl font-extrabold font-mono text-rose-400 mt-1">{dl().failed || 0}</div>
            </div>
          </div>

          <div class="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60">
            <span>
              Total Payload Size: <strong class="text-slate-200 font-mono">{formatBytes(dl().total_size_bytes || 0)}</strong>
            </span>
            <span>
              Local Media Files:{" "}
              <strong class="text-emerald-400 font-mono">
                {st().local_video_count || 0} ({formatBytes(st().local_video_bytes || 0)})
              </strong>
            </span>
            <Show when={(st().disk_free_bytes || 0) > 0}>
              <span>
                Disk Free: <strong class="text-sky-400 font-mono">{formatBytes(st().disk_free_bytes)}</strong>
              </span>
            </Show>
          </div>
        </div>

        {/* Uploads & AutoMotion Detailed Breakdown */}
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="text-base font-bold text-white flex items-center gap-2">
                <span class="text-sky-400 flex items-center">{Icons.cloud("w-5 h-5")}</span>
                <span>Uploader &amp; AutoMotion Breakdown</span>
              </h2>
              <p class="text-xs text-slate-400">AutoMotion &amp; Manual Host uploads persisted in SQLite</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/uploder")}
              class="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              Open Uploader →
            </button>
          </div>

          <div class="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-slate-400">All</div>
              <div class="text-xl font-extrabold font-mono text-white mt-1">{up().total || 0}</div>
            </div>
            <div class="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-indigo-300">Uploading</div>
              <div class="text-xl font-extrabold font-mono text-indigo-400 mt-1">{up().uploading || 0}</div>
            </div>
            <div class="bg-sky-500/5 border border-sky-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-sky-300">Queued</div>
              <div class="text-xl font-extrabold font-mono text-sky-400 mt-1">{up().queued || 0}</div>
            </div>
            <div class="bg-amber-500/5 border border-amber-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-amber-300">Paused</div>
              <div class="text-xl font-extrabold font-mono text-amber-400 mt-1">{up().paused || 0}</div>
            </div>
            <div class="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-emerald-300">Completed</div>
              <div class="text-xl font-extrabold font-mono text-emerald-400 mt-1">{up().completed || 0}</div>
            </div>
            <div class="bg-rose-500/5 border border-rose-500/20 rounded-xl p-3 text-center">
              <div class="text-[10px] font-bold uppercase text-rose-300">Failed</div>
              <div class="text-xl font-extrabold font-mono text-rose-400 mt-1">{up().failed || 0}</div>
            </div>
          </div>

          <div class="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60">
            <span>
              AutoMotion Configs: <strong class="text-white font-mono">{am().config_count || 0}</strong>
            </span>
            <span>
              Active AutoMotion Rules: <strong class="text-emerald-400 font-mono">{am().active_count || 0}</strong>
            </span>
            <span>
              Configured Host Accounts: <strong class="text-purple-400 font-mono">{hm().total_accounts || 0}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* AutoMotion Target Rules & Host Manager Accounts Summary */}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* AutoMotion Configured Targets Card */}
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-3">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-sm font-bold text-white flex items-center gap-2">
                <span class="text-indigo-400 flex items-center">{Icons.bot("w-4 h-4")}</span>
                <span>
                  AutoMotion Target Rules ({am().active_count || 0}/{am().config_count || 0} Active)
                </span>
              </h3>
              <p class="text-[11px] text-slate-400">Configured in SQLite</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/automotion")}
              class="px-3 py-1.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 text-xs font-bold cursor-pointer"
            >
              Manage Rules
            </button>
          </div>

          <Show
            when={(am().targets || []).length > 0}
            fallback={
              <div class="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                No AutoMotion targets configured yet.
              </div>
            }
          >
            <div class="space-y-2 max-h-56 overflow-y-auto pr-1">
              <For each={am().targets || []}>
                {(t) => (
                  <div class="p-3 rounded-xl bg-slate-900/70 border border-slate-800/90 flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span
                        class={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          t.enabled !== false
                            ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                            : "bg-slate-800 text-slate-500 border border-slate-700"
                        }`}
                      >
                        {t.enabled !== false ? "ACTIVE" : "OFF"}
                      </span>
                      <span class="text-xs font-bold text-slate-200 uppercase">{t.host}</span>
                      <span class="text-xs text-indigo-300 truncate font-medium">
                        ({t.account_title || " default"})
                      </span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1 justify-end">
                      <For each={t.extensions || []}>
                        {(ext) => (
                          <span class="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-300">
                            .{ext}
                          </span>
                        )}
                      </For>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>

        {/* Host Manager Accounts Card */}
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-3">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="text-sm font-bold text-white flex items-center gap-2">
                <span class="text-purple-400 flex items-center">{Icons.server("w-4 h-4")}</span>
                <span>Host Manager Accounts ({hm().total_accounts || 0} Total)</span>
              </h3>
              <p class="text-[11px] text-slate-400">
                <Show
                  when={configuredProviders().length > 0}
                  fallback={
                    <>
                      0 of {hm().providers_count || 0} supported providers configured
                    </>
                  }
                >
                  {configuredProviders()
                    .slice(0, 5)
                    .map((p) => `${p.label}: ${p.count}`)
                    .join(" · ")}
                  {configuredProviders().length > 5
                    ? ` · +${configuredProviders().length - 5} more`
                    : ""}
                  {hm().providers_count ? ` (${configuredProviders().length}/${hm().providers_count} providers)` : ""}
                </Show>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate("/Cloud-files")}
                class="px-3 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/20 text-xs font-bold cursor-pointer"
              >
                Cloud Videos
              </button>
              <button
                type="button"
                onClick={() => navigate("/host")}
                class="px-3 py-1.5 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/20 text-xs font-bold cursor-pointer"
              >
                Host Manager
              </button>
            </div>
          </div>

          <Show
            when={(hm().accounts || []).length > 0}
            fallback={
              <div class="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                No host accounts configured yet.
              </div>
            }
          >
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
              <For each={hm().accounts || []}>
                {(acc) => {
                  const b = hostBadgeMeta(acc.host);
                  const q = () => quotasMap()[`${acc.host}-${acc.title}`];
                  return (
                    <div class="p-3 rounded-xl bg-slate-900/70 border border-slate-800/90 space-y-2">
                      <div class="flex items-center justify-between gap-2">
                        <div class="min-w-0">
                          <div class="text-xs font-bold text-white truncate">{acc.title}</div>
                          <div class="text-[10px] text-slate-400 uppercase font-mono mt-0.5">{acc.host}</div>
                        </div>
                        <span class={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${b.cls}`}>
                          {b.short}
                        </span>
                      </div>
                      <Show
                        when={(() => {
                          const qv = q();
                          return qv && qv.supported && qv.total_bytes > 0 ? qv : null;
                        })()}
                      >
                        {(quota) => (
                          <div class="space-y-1">
                            <div class="flex items-center justify-between text-[10px] font-mono text-slate-400">
                              <span>
                                {formatBytes(quota().used_bytes)} / {formatBytes(quota().total_bytes)}
                              </span>
                              <span>{quota().used_percent.toFixed(0)}%</span>
                            </div>
                            <div class="w-full h-1 rounded-full bg-slate-950 overflow-hidden">
                              <div
                                class={`h-1 rounded-full ${
                                  quota().used_percent > 90
                                    ? "bg-rose-500"
                                    : quota().used_percent > 75
                                      ? "bg-amber-500"
                                      : "bg-emerald-500"
                                }`}
                                style={{ width: `${Math.min(100, Math.max(1, quota().used_percent))}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </Show>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>
        </div>
      </div>

      {/* Recent Activity Tables: Downloads & Uploads */}
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Downloads */}
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-white flex items-center gap-2">
              <span class="text-indigo-400 flex items-center">{Icons.download("w-4 h-4")}</span>
              <span>Recent Downloads (SQLite)</span>
            </h3>
            <span class="text-[11px] text-slate-400 font-mono">
              Showing {(dl().recent || []).length} of {dl().total || 0}
            </span>
          </div>

          <Show
            when={(dl().recent || []).length > 0}
            fallback={
              <div class="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                No downloads recorded yet.
              </div>
            }
          >
            <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
              <For each={dl().recent || []}>
                {(item) => (
                  <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <div class="text-xs font-bold text-slate-200 truncate" title={item.name}>
                        {item.name}
                      </div>
                      <span
                        class={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusBadgeClass(
                          item.status
                        )}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                      <span>
                        {item.engine} · {formatBytes(item.downloaded || 0)} / {formatBytes(item.size || 0)}
                      </span>
                      <span>{(item.progress || 0).toFixed(1)}%</span>
                    </div>
                    <div class="w-full bg-slate-950 rounded-full h-1.5 overflow-hidden">
                      <div
                        class="bg-indigo-500 h-1.5 rounded-full transition-all"
                        style={{ width: `${Math.min(100, Math.max(0, item.progress || 0))}%` }}
                      />
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>

        {/* Recent Uploads */}
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-5 shadow-xl space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-white flex items-center gap-2">
              <span class="text-sky-400 flex items-center">{Icons.upload("w-4 h-4")}</span>
              <span>Recent Uploads (SQLite)</span>
            </h3>
            <span class="text-[11px] text-slate-400 font-mono">
              Showing {(up().recent || []).length} of {up().total || 0}
            </span>
          </div>

          <Show
            when={(up().recent || []).length > 0}
            fallback={
              <div class="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                No uploads recorded yet.
              </div>
            }
          >
            <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
              <For each={up().recent || []}>
                {(item) => (
                  <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <div class="text-xs font-bold text-slate-200 truncate" title={item.name}>
                        {item.name}
                      </div>
                      <span
                        class={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusBadgeClass(
                          item.status
                        )}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div class="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        <strong class="uppercase text-slate-300">{item.host}</strong>
                        {item.account_title ? ` (${item.account_title})` : ""} ·{" "}
                        <span class="text-indigo-400">{item.source}</span>
                      </span>
                      <span class="font-mono">{(item.percent || 0).toFixed(1)}%</span>
                    </div>
                    <Show when={item.video_url}>
                      <div class="pt-0.5">
                        <a
                          href={item.video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="text-[11px] font-mono text-indigo-400 hover:underline truncate flex items-center gap-1"
                        >
                          {Icons.link("w-3 h-3 text-indigo-400 shrink-0")}
                          <span class="truncate">{item.video_url}</span>
                        </a>
                      </div>
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
    </div>
    </Show>
  );
}

export default Dashboard;
