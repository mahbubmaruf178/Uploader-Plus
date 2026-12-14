import { For, Show, createSignal, onCleanup, onMount, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import ws from "@/lib/ws";
import AppLogo from "./AppLogo";
import { NavIcons, NAV_GROUPS } from "./NavIcons";
import { Icons } from "./Icons";
import { unreadCountSignal } from "@/page/notifications/signals";
import { telemetrySignal } from "@/lib/telemetry";
import { authRequiredSignal, logout } from "@/lib/auth";
import { themeSignal, toggleTheme } from "@/lib/theme";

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

export interface SidebarProps {
  currentUrl: string;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

export function Sidebar(props: SidebarProps): JSX.Element {
  const [wsState, setWsState] = createSignal<"connecting" | "connected" | "disconnected">("connecting");
  const [appVersion, setAppVersion] = createSignal("1.0.0-beta");
  const [checkingUpdate, setCheckingUpdate] = createSignal(false);
  const [updateStatusMsg, setUpdateStatusMsg] = createSignal<{ type: string; text: string } | null>(null);
  const [updateInfo, setUpdateInfo] = createSignal<Record<string, any> | null>(null);
  const [updateProgress, setUpdateProgress] = createSignal<Record<string, any> | null>(null);

  onMount(() => {
    if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
      setWsState("connected");
    }
    const handleOpen = () => setWsState("connected");
    const handleClose = () => setWsState("disconnected");
    const handleError = () => setWsState("disconnected");
    const handleUpdateProgress = (payload: any) => {
      const data = payload?.data || payload;
      if (!data) return;
      setUpdateProgress(data);
      if (data.stage === "restarting") {
        setTimeout(() => window.location.reload(), 3000);
      }
    };

    ws.on("ws/open", handleOpen);
    ws.on("ws/close", handleClose);
    ws.on("ws/error", handleError);
    ws.on("system/update-progress", handleUpdateProgress);

    onCleanup(() => {
      ws.off("ws/open", handleOpen);
      ws.off("ws/close", handleClose);
      ws.off("ws/error", handleError);
      ws.off("system/update-progress", handleUpdateProgress);
    });
  });

  const handleManualCheckUpdate = async () => {
    if (checkingUpdate()) return;
    setCheckingUpdate(true);
    setUpdateStatusMsg(null);
    try {
      const res = await ws.request("system/update-check", { force: true });
      if (res) {
        if (res.current_version) setAppVersion(res.current_version);
        if (res.status === "ok") {
          if (res.update_available) {
            setUpdateInfo(res);
          } else {
            setUpdateInfo(null);
            setUpdateStatusMsg({ type: "ok", text: `Up to date (v${res.current_version || appVersion()})` });
            setTimeout(() => setUpdateStatusMsg(null), 4000);
          }
        } else {
          setUpdateStatusMsg({ type: "error", text: res.message || "Check failed" });
          setTimeout(() => setUpdateStatusMsg(null), 5000);
        }
      }
    } catch (err: any) {
      setUpdateStatusMsg({ type: "error", text: err?.message || "Check failed" });
      setTimeout(() => setUpdateStatusMsg(null), 5000);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async () => {
    const info = updateInfo();
    const prog = updateProgress();
    if (!info || prog?.stage === "downloading" || prog?.stage === "restarting") return;
    setUpdateProgress({ stage: "downloading", percent: 0, message: `Starting v${info.latest_version}...` });
    try {
      const res = await ws.request("system/update-apply", { restart: true });
      if (res && res.status !== "ok") {
        setUpdateProgress({ stage: "error", percent: 0, message: res.message || "Update failed" });
      } else if (res && res.updated === false) {
        setUpdateProgress(null);
        setUpdateInfo(null);
        setUpdateStatusMsg({ type: "ok", text: res.message || "Already up to date" });
        setTimeout(() => setUpdateStatusMsg(null), 4000);
      }
    } catch (err: any) {
      setUpdateProgress({ stage: "error", percent: 0, message: err?.message || "Update failed" });
    }
  };

  const isDark = () => themeSignal.value === "dark";
  const telemetry = () => telemetrySignal.value;

  const renderSidebarContent = () => (
    <>
      <div class="p-3.5 sm:p-4.5 flex items-center justify-between gap-3">
        <A
          href="/"
          onClick={() => props.setMobileOpen?.(false)}
          class="flex items-center gap-3 min-w-0 cursor-pointer select-none decoration-transparent"
          title="Uploader Plus Dashboard"
        >
          <AppLogo size="w-10 h-10" />
          <div class="min-w-0 flex flex-col justify-center">
            <div class="flex items-center gap-2 leading-none">
              <span class="text-lg sm:text-xl font-bold tracking-tight text-white">Uploader</span>
              <span class="text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white tracking-wide">
                PLUS
              </span>
            </div>
            <div class="flex items-center gap-2 mt-1.5">
              <span class="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
              <span class="text-[9.5px] font-semibold font-mono tracking-wider uppercase text-slate-400 truncate">
                v{appVersion().split("-")[0]} • {appVersion().includes("-") ? appVersion().split("-").slice(1).join("-") : "Stable"}
              </span>
            </div>
          </div>
        </A>

        <div class="flex items-center gap-1.5 shrink-0">
          <A
            href="/notifications"
            onClick={() => props.setMobileOpen?.(false)}
            class="relative p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            title="Notifications & System Logs"
            aria-label="View notifications"
          >
            <span class="flex items-center justify-center">{NavIcons.bell()}</span>
            <Show when={unreadCountSignal.value > 0}>
              <span class="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center px-1 rounded-full text-[9px] font-bold bg-rose-500 text-white">
                {unreadCountSignal.value > 99 ? "99+" : unreadCountSignal.value}
              </span>
            </Show>
          </A>

          <button
            type="button"
            onClick={() => props.setMobileOpen?.(false)}
            class="lg:hidden p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer flex items-center justify-center"
            aria-label="Close navigation menu"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>
      </div>

      <nav class="flex-1 px-3 py-4 space-y-5 overflow-y-auto scrollbar-thin">
        <For each={NAV_GROUPS}>
          {(group) => (
            <div class="space-y-1.5">
              <h3 class="px-3 text-[10px] font-bold text-slate-500 uppercase tracking-widest">{group.title}</h3>
              <div class="space-y-1">
                <For each={group.links}>
                  {(link) => {
                    const isActive = () => props.currentUrl === link.href;
                    return (
                      <A
                        href={link.href}
                        onClick={() => props.setMobileOpen?.(false)}
                        class={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold tracking-wide transition-all ${
                          isActive()
                            ? "bg-indigo-500/15 text-indigo-300 shadow-sm border border-indigo-500/25"
                            : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 border border-transparent"
                        }`}
                      >
                        <div class="flex items-center gap-3 min-w-0">
                          <span class="text-sm shrink-0">{link.icon()}</span>
                          <span class="truncate">{link.label}</span>
                        </div>
                      </A>
                    );
                  }}
                </For>
              </div>
            </div>
          )}
        </For>
      </nav>

      <div class="mx-3 mb-2 shrink-0 space-y-2">
        <Show
          when={updateInfo()}
          fallback={
            <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
              <span
                class={`text-[10px] font-mono truncate ${
                  updateStatusMsg()?.type === "error"
                    ? "text-rose-400"
                    : updateStatusMsg()?.type === "ok"
                    ? "text-emerald-400"
                    : "text-slate-400"
                }`}
                title={updateStatusMsg()?.text || ""}
              >
                {updateStatusMsg() ? updateStatusMsg()?.text : `v${appVersion()} • Manual Update`}
              </span>
              <button
                type="button"
                onClick={() => void handleManualCheckUpdate()}
                disabled={checkingUpdate() || wsState() !== "connected"}
                class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-[10px] font-bold text-indigo-300 transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                title="Check GitHub Releases for a newer version"
              >
                <span class={checkingUpdate() ? "animate-spin inline-flex" : "inline-flex"}>
                  {Icons.refresh("w-3 h-3")}
                </span>
                <span>{checkingUpdate() ? "Checking..." : "Check"}</span>
              </button>
            </div>
          }
        >
          {(info) => (
            <div class="p-2.5 rounded-xl bg-indigo-500/12 border border-indigo-500/35 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold text-indigo-300 flex items-center gap-1.5">
                  {Icons.download("w-3.5 h-3.5 text-emerald-400 shrink-0")}
                  <span>Update v{info().latest_version}</span>
                </span>
                <div class="flex items-center gap-2">
                  <Show when={info().release_url}>
                    <a
                      href={info().release_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-[10px] text-slate-400 hover:text-white underline"
                    >
                      Notes
                    </a>
                  </Show>
                  <button
                    type="button"
                    onClick={() => {
                      setUpdateInfo(null);
                      setUpdateProgress(null);
                    }}
                    class="text-slate-400 hover:text-white cursor-pointer"
                    title="Dismiss"
                  >
                    {Icons.close("w-3 h-3")}
                  </button>
                </div>
              </div>

              <Show when={updateProgress()}>
                {(prog) => (
                  <div class="space-y-1">
                    <div
                      class={`text-[10px] font-mono ${prog().stage === "error" ? "text-rose-400" : "text-slate-300"} truncate`}
                      title={prog().message || ""}
                    >
                      {prog().message || ""}
                    </div>
                    <Show when={prog().stage === "downloading"}>
                      <div class="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                        <div
                          class="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
                          style={{ width: `${Math.min(100, Math.max(2, prog().percent || 0))}%` }}
                        />
                      </div>
                    </Show>
                  </div>
                )}
              </Show>

              <Show
                when={info().can_auto_update}
                fallback={
                  <Show when={info().release_url}>
                    <a
                      href={info().release_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="block text-center w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold transition-colors"
                    >
                      Download Release ↗
                    </a>
                  </Show>
                }
              >
                <button
                  type="button"
                  onClick={() => void handleInstallUpdate()}
                  disabled={updateProgress()?.stage === "downloading" || updateProgress()?.stage === "restarting"}
                  class="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[11px] font-bold transition-colors cursor-pointer"
                >
                  {updateProgress()?.stage === "downloading"
                    ? `Downloading (${(updateProgress()?.percent || 0).toFixed(0)}%)...`
                    : updateProgress()?.stage === "restarting"
                    ? "Restarting..."
                    : "Update & Restart"}
                </button>
              </Show>
            </div>
          )}
        </Show>
      </div>

      <div class="p-3 border-t border-slate-800/80 bg-slate-950/40 space-y-2 shrink-0">
        <div class="grid grid-cols-2 gap-1.5">
          <div class="flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-900/90 border border-slate-800/80 shadow-xs" title="Total Active Download Speed">
            <div class="w-6 h-6 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
              <svg class={`w-3.5 h-3.5 text-emerald-400 ${telemetry().downloadSpeed > 0 ? "animate-bounce" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
              </svg>
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[8.5px] text-slate-500 font-extrabold uppercase tracking-wider">DL SPEED</div>
              <div class="text-[10.5px] font-mono font-bold text-emerald-400 truncate">
                {formatSpeedBps(telemetry().downloadSpeed)}
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-900/90 border border-slate-800/80 shadow-xs" title="Total Active Upload Speed">
            <div class="w-6 h-6 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center shrink-0">
              <svg class={`w-3.5 h-3.5 text-sky-400 ${telemetry().uploadSpeed > 0 ? "animate-bounce" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-[8.5px] text-slate-500 font-extrabold uppercase tracking-wider">UL SPEED</div>
              <div class="text-[10.5px] font-mono font-bold text-sky-400 truncate">
                {formatSpeedBps(telemetry().uploadSpeed)}
              </div>
            </div>
          </div>
        </div>

        <div
          class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800/80 space-y-2 shadow-xs"
          title={telemetry().downloadDir ? `Downloads Directory: ${telemetry().downloadDir}` : "System Resources"}
        >
          <div class="flex items-center justify-between text-[10.5px]">
            <span class="flex items-center gap-1.5 text-slate-300 font-semibold">
              <svg class="w-3.5 h-3.5 text-indigo-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 3v2m6-2v2M9 19v2m6-2v2M3 9h2m-2 6h2m14-12h2m-2 6h2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
              </svg>
              <span>System Info</span>
            </span>
          </div>

          <div class="grid grid-cols-2 gap-1.5 text-[10px]">
            <div class="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800/60 space-y-1">
              <div class="flex items-center justify-between text-[9px]">
                <span class="text-slate-400 font-medium">CPU</span>
                <span class="font-mono font-bold text-sky-400">{(telemetry().cpuPercent || 0).toFixed(1)}%</span>
              </div>
              <div class="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                <div
                  class={`h-full rounded-full transition-all duration-500 ${
                    telemetry().cpuPercent > 85
                      ? "bg-rose-500"
                      : telemetry().cpuPercent > 65
                      ? "bg-amber-400"
                      : "bg-sky-400"
                  }`}
                  style={{ width: `${Math.max(2, Math.min(100, telemetry().cpuPercent || 0))}%` }}
                />
              </div>
            </div>

            <div class="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800/60 space-y-1">
              <div class="flex items-center justify-between text-[9px]">
                <span class="text-slate-400 font-medium">RAM</span>
                <span class="font-mono font-bold text-purple-400">{(telemetry().ramUsedPercent || 0).toFixed(1)}%</span>
              </div>
              <div class="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                <div
                  class={`h-full rounded-full transition-all duration-500 ${
                    telemetry().ramUsedPercent > 85
                      ? "bg-rose-500"
                      : telemetry().ramUsedPercent > 70
                      ? "bg-amber-400"
                      : "bg-purple-400"
                  }`}
                  style={{ width: `${Math.max(2, Math.min(100, telemetry().ramUsedPercent || 0))}%` }}
                />
              </div>
            </div>
          </div>

          <div class="p-1.5 rounded-lg bg-slate-950/60 border border-slate-800/60 space-y-1.5">
            <div class="flex items-center justify-between text-[9.5px]">
              <span class="text-slate-400 font-medium flex items-center gap-1">
                <svg class="w-2.5 h-2.5 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 7v10c0 2 1.5 3 3.5 3h9c2 0 3.5-1 3.5-3V7c0-2-1.5-3-3.5-3h-9C5.5 4 4 5 4 7z" />
                </svg>
                <span>Disk</span>
              </span>
              <span class="font-mono text-emerald-400 font-bold text-[9px]">
                {formatBytes(telemetry().diskFreeBytes)} free
              </span>
            </div>

            <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden p-px">
              <div
                class={`h-full rounded-full transition-all duration-500 ${
                  telemetry().diskUsedPercent > 90
                    ? "bg-rose-500"
                    : telemetry().diskUsedPercent > 75
                    ? "bg-amber-400"
                    : "bg-gradient-to-r from-indigo-500 to-emerald-400"
                }`}
                style={{ width: `${Math.max(2, Math.min(100, telemetry().diskUsedPercent || 0))}%` }}
              />
            </div>

            <div class="flex items-center justify-between text-[8.5px] text-slate-500 font-mono">
              <span>{telemetry().diskUsedPercent > 0 ? telemetry().diskUsedPercent.toFixed(1) : 0}% used</span>
              <span>{telemetry().diskTotalBytes > 0 ? formatBytes(telemetry().diskTotalBytes) : "Drive"}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => toggleTheme()}
          class="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 hover:border-indigo-500/35 text-slate-300 text-[11px] font-semibold transition-all cursor-pointer group select-none"
          title={isDark() ? "Switch to White (Light) Mode" : "Switch to Dark Mode"}
          aria-label={isDark() ? "Switch to Light Mode" : "Switch to Dark Mode"}
        >
          <span class="flex items-center gap-2">
            <span class="group-hover:scale-110 transition-transform flex items-center">
              {isDark() ? Icons.sun("w-3.5 h-3.5 text-amber-400") : Icons.moon("w-3.5 h-3.5 text-indigo-400")}
            </span>
            <span>{isDark() ? "Dark Mode" : "Light Mode"}</span>
          </span>
          <span class={`w-8 h-4 rounded-full p-0.5 flex items-center transition-colors ${isDark() ? "bg-indigo-600 justify-end" : "bg-slate-400 justify-start"}`}>
            <span class="w-3 h-3 rounded-full bg-white shadow-xs block" />
          </span>
        </button>

        <Show when={authRequiredSignal.value}>
          <button
            type="button"
            onClick={() => void logout()}
            class="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900/60 hover:bg-rose-500/10 border border-slate-800 hover:border-rose-500/30 text-slate-400 hover:text-rose-300 text-[11px] font-semibold transition-all cursor-pointer group select-none"
            title="Lock Console / Logout"
          >
            <span class="flex items-center gap-2">
              <span class="group-hover:scale-110 transition-transform flex items-center">
                {Icons.lock("w-3.5 h-3.5 text-slate-400 group-hover:text-rose-400")}
              </span>
              <span>Lock Console</span>
            </span>
            <span class="text-[9.5px] font-mono text-slate-500 group-hover:text-rose-400">Logout</span>
          </button>
        </Show>

        <div
          class={`flex items-center justify-between px-3 py-1.5 rounded-xl border text-[10px] font-bold tracking-wider uppercase transition-colors ${
            wsState() === "connected"
              ? "bg-emerald-500/5 border-emerald-500/15 text-emerald-400"
              : wsState() === "connecting"
              ? "bg-amber-500/5 border-amber-500/15 text-amber-400"
              : "bg-rose-500/5 border-rose-500/15 text-rose-400"
          }`}
        >
          <span class="flex items-center gap-2">
            <span class="relative flex h-2 w-2">
              <span
                class={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  wsState() === "connected"
                    ? "bg-emerald-400"
                    : wsState() === "connecting"
                    ? "bg-amber-400"
                    : "bg-rose-400"
                }`}
              />
              <span
                class={`relative inline-flex rounded-full h-2 w-2 ${
                  wsState() === "connected"
                    ? "bg-emerald-500"
                    : wsState() === "connecting"
                    ? "bg-amber-500"
                    : "bg-rose-500"
                }`}
              />
            </span>
            <span class="text-[9px] text-slate-400">SOCKET</span>
          </span>
          <span class="font-mono text-[9px]">{wsState()}</span>
        </div>
      </div>
    </>
  );

  return (
    <>
      <aside class="hidden lg:flex w-60 xl:w-64 bg-[#0B0F19] border-r border-slate-800 flex-col h-full shrink-0 select-none">
        {renderSidebarContent()}
      </aside>

      <Show when={props.mobileOpen}>
        <div class="fixed inset-0 z-50 lg:hidden flex">
          <div
            class="fixed inset-0 bg-slate-950/75 backdrop-blur-xs transition-opacity"
            onClick={() => props.setMobileOpen(false)}
          />
          <aside class="relative z-10 w-72 max-w-[82vw] bg-[#0B0F19] border-r border-slate-800 flex flex-col h-full shadow-2xl select-none">
            {renderSidebarContent()}
          </aside>
        </div>
      </Show>
    </>
  );
}

export default Sidebar;
