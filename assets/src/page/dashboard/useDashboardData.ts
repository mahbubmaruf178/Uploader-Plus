import { batch, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { getProviderBadge } from "@/lib/providers";
import ws from "@/lib/ws";
import { DEFAULT_DASHBOARD_STATS } from "./helpers";
import type { ConfiguredProvider, DashboardAccountQuota, DashboardStats } from "./types";

const STATS_WS_EVENTS = [
  "automotion/task-queued",
  "automotion/task-started",
  "automotion/task-completed",
  "automotion/task-failed",
  "host/upload-complete",
  "host/upload-error",
] as const;

export function useDashboardData() {
  const [quotasMap, setQuotasMap] = createSignal<Record<string, DashboardAccountQuota>>({});
  const [dashStats, setDashStats] = createSignal<DashboardStats>(DEFAULT_DASHBOARD_STATS);
  const [initialLoaded, setInitialLoaded] = createSignal(false);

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

  const fetchDashboardStats = () => {
    if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
      ws.send("dashboard/stats", {});
    }
  };

  onMount(() => {
    void loadQuotas();
    if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
      fetchDashboardStats();
    }

    const onOpen = () => {
      fetchDashboardStats();
    };

    const onStats = (data: any) => {
      if (data && data.status === "ok") {
        batch(() => {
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
        });
      }
    };

    let wsRefreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleFetchDashboardStats = () => {
      if (wsRefreshTimer !== null) clearTimeout(wsRefreshTimer);
      wsRefreshTimer = setTimeout(() => {
        wsRefreshTimer = null;
        fetchDashboardStats();
      }, 500);
    };

    const fallbackTimer = setTimeout(() => setInitialLoaded(true), 2000);

    ws.on("ws/open", onOpen);
    ws.on("dashboard/stats", onStats);
    for (const evt of STATS_WS_EVENTS) {
      ws.on(evt, scheduleFetchDashboardStats);
    }

    ws.subscribe("automotion");
    ws.subscribe("uploads");

    const interval = setInterval(() => {
      if (document.hidden) return;
      fetchDashboardStats();
    }, 2000);

    onCleanup(() => {
      if (wsRefreshTimer !== null) {
        clearTimeout(wsRefreshTimer);
        wsRefreshTimer = null;
      }
      clearTimeout(fallbackTimer);
      clearInterval(interval);
      ws.unsubscribe("automotion");
      ws.unsubscribe("uploads");
      ws.off("ws/open", onOpen);
      ws.off("dashboard/stats", onStats);
      for (const evt of STATS_WS_EVENTS) {
        ws.off(evt, scheduleFetchDashboardStats);
      }
    });
  });

  const configuredProviders = createMemo<ConfiguredProvider[]>(() => {
    const counts = dashStats().hosts.counts || {};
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

  return {
    dashStats,
    initialLoaded,
    quotasMap,
    configuredProviders,
    fetchDashboardStats,
  };
}
