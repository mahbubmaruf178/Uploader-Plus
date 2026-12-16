import { Show, createEffect, onCleanup, onMount, type JSX } from "solid-js";
import { signal } from "@/lib/signal";
import { Icons } from "@/components/Icons";
import { showConfirm } from "@/lib/dialog";
import ws from "@/lib/ws";
import type { UpdateInfo } from "@/types/app";
import {
  autostartSignal,
  autostartSavingSignal,
  autostartFeedbackSignal,
  crashGuardActiveSignal,
  recoveredFromCrashSignal,
  restartRequiredSignal,
  restartingAppSignal,
  isDirtySignal,
  fetchAutostartStatus,
  updateAutostart,
  restartApplication,
} from "../signals";

const METHOD_LABELS: Record<string, string> = {
  "windows-registry-run": "Windows Startup Registry (HKCU\\...\\Run)",
  "systemd-user": "Linux systemd --user Service",
  "xdg-autostart": "Linux XDG Desktop Autostart",
  "macos-launchagent": "macOS LaunchAgent",
  unsupported: "Unsupported Platform",
};

interface UpdateProgressState {
  stage?: string;
  percent?: number;
  message?: string;
}

// Module-level signals preserve unsaved edits and update check state across tab switches
const startupModeSignal = signal<string>("desktop");
const startupMinimizedSignal = signal<boolean>(true);
const startupHostSignal = signal<string>("127.0.0.1");
const startupPortSignal = signal<number | string>(8080);
const startupDraftDirtySignal = signal<boolean>(false);

const checkingUpdateSignal = signal<boolean>(false);
const updateResultSignal = signal<UpdateInfo | null>(null);
const updateErrorSignal = signal<string | null>(null);
const updateProgressSignal = signal<UpdateProgressState | null>(null);

export default function SystemStartupSettings(): JSX.Element {
  const mode = () => startupModeSignal.value;
  const setMode = (v: string) => {
    startupModeSignal.value = v;
    startupDraftDirtySignal.value = true;
  };
  const minimized = () => startupMinimizedSignal.value;
  const setMinimized = (v: boolean) => {
    startupMinimizedSignal.value = v;
    startupDraftDirtySignal.value = true;
  };
  const host = () => startupHostSignal.value;
  const setHost = (v: string) => {
    startupHostSignal.value = v;
    startupDraftDirtySignal.value = true;
  };
  const port = () => startupPortSignal.value;
  const setPort = (v: number | string) => {
    startupPortSignal.value = v;
    startupDraftDirtySignal.value = true;
  };

  // Manual Software Update state
  const checkingUpdate = () => checkingUpdateSignal.value;
  const updateResult = () => updateResultSignal.value;
  const updateError = () => updateErrorSignal.value;
  const updateProgress = () => updateProgressSignal.value;

  const onProgress = (payload: any) => {
    const data = payload?.data || payload;
    if (!data) return;
    updateProgressSignal.value = data;
    if (data.stage === "restarting") {
      setTimeout(() => window.location.reload(), 3000);
    }
  };

  onMount(() => {
    ws.on("system/update-progress", onProgress);
    if (!autostartSignal.value) {
      void fetchAutostartStatus();
    }
  });

  onCleanup(() => {
    ws.off("system/update-progress", onProgress);
  });

  createEffect(() => {
    const info = autostartSignal.value;
    if (!info || startupDraftDirtySignal.value) return;
    if (info.mode) startupModeSignal.value = info.mode;
    if (typeof info.minimized === "boolean") startupMinimizedSignal.value = info.minimized;
    if (info.host) startupHostSignal.value = info.host;
    if (info.port) startupPortSignal.value = info.port;
  });

  const handleCheckUpdate = async () => {
    if (checkingUpdate()) return;
    checkingUpdateSignal.value = true;
    updateErrorSignal.value = null;
    updateProgressSignal.value = null;
    try {
      const res = await ws.request("system/update-check", { force: true });
      if (res && res.status === "ok") {
        updateResultSignal.value = res;
      } else {
        updateErrorSignal.value = res?.message || "Failed to check for updates.";
      }
    } catch (err: any) {
      updateErrorSignal.value = err?.message || "Failed to check for updates.";
    } finally {
      checkingUpdateSignal.value = false;
    }
  };

  const handleApplyUpdate = async () => {
    const resObj = updateResult();
    const prog = updateProgress();
    if (
      !resObj?.update_available ||
      prog?.stage === "downloading" ||
      prog?.stage === "restarting"
    ) {
      return;
    }
    updateErrorSignal.value = null;
    updateProgressSignal.value = {
      stage: "downloading",
      percent: 0,
      message: `Starting download for v${resObj.latest_version}...`,
    };
    try {
      const res = await ws.request("system/update-apply", { restart: true });
      if (res && res.status !== "ok") {
        updateErrorSignal.value = res.message || "Update failed.";
        updateProgressSignal.value = null;
      } else if (res && res.updated === false) {
        updateProgressSignal.value = null;
        updateResultSignal.value = resObj
          ? { ...resObj, update_available: false }
          : resObj;
      }
    } catch (err: any) {
      updateErrorSignal.value = err?.message || "Update failed.";
      updateProgressSignal.value = null;
    }
  };

  const resolvePort = (): number => {
    const parsed = Number(port());
    if (port() === "" || !Number.isFinite(parsed) || parsed < 1) return 8080;
    return Math.max(1, Math.min(65535, Math.round(parsed)));
  };

  const handleToggle = async (nextEnabled: boolean) => {
    const cleanHost = host().trim() || "127.0.0.1";
    const cleanPort = resolvePort();
    startupHostSignal.value = cleanHost;
    startupPortSignal.value = cleanPort;
    await updateAutostart({
      enabled: nextEnabled,
      mode: mode(),
      minimized: minimized(),
      host: cleanHost,
      port: cleanPort,
    });
    startupDraftDirtySignal.value = false;
  };

  const handleApplyOptions = async () => {
    const cleanHost = host().trim() || "127.0.0.1";
    const cleanPort = resolvePort();
    startupHostSignal.value = cleanHost;
    startupPortSignal.value = cleanPort;
    await updateAutostart({
      enabled: true,
      mode: mode(),
      minimized: minimized(),
      host: cleanHost,
      port: cleanPort,
    });
    startupDraftDirtySignal.value = false;
  };

  const info = () => autostartSignal.value;
  const enabled = () => Boolean(info()?.enabled);
  const supported = () => (info() ? info()?.supported !== false : true);
  const methodLabel = () => {
    const m = info()?.method;
    return (m && METHOD_LABELS[m]) || m || "Detecting...";
  };

  const optionsDirty = () => {
    const cur = info();
    return Boolean(
      enabled() &&
        cur &&
        (mode() !== cur.mode ||
          (mode() === "desktop" && minimized() !== Boolean(cur.minimized)) ||
          (host().trim() || "127.0.0.1") !== (cur.host || "127.0.0.1") ||
          (Number(port()) || 8080) !== (cur.port || 8080))
    );
  };

  return (
    <div class="space-y-6">
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
        {/* Section Header */}
        <div class="flex items-start justify-between pb-4 border-b border-slate-800">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
              {Icons.rocket("w-5 h-5")}
            </div>
            <div>
              <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                System Startup &amp; Autorun
              </h2>
              <p class="text-xs text-slate-400 mt-0.5">
                Automatically start Uploader Plus when your PC boots or you sign in
              </p>
            </div>
          </div>
          <span
            class={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold uppercase tracking-wider border shrink-0 ${
              enabled()
                ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                : "bg-slate-800/80 text-slate-400 border-slate-700/80"
            }`}
          >
            {enabled() ? "Autorun Active" : "Disabled"}
          </span>
        </div>

        <Show when={autostartFeedbackSignal.value}>
          {(feedback) => (
            <div
              class={`rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border ${
                feedback().type === "error"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              }`}
            >
              <span>
                {feedback().type === "error"
                  ? Icons.alert("w-4 h-4")
                  : Icons.checkCircle("w-4 h-4")}
              </span>
              <span>{feedback().message}</span>
            </div>
          )}
        </Show>

        {/* Master Autorun Toggle */}
        <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2">
              <span class="text-xs font-bold text-white">
                Start Uploader Plus on PC Boot / Login
              </span>
              <Show when={info()?.platform}>
                <span class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono text-[10px] uppercase">
                  {info()?.platform}
                </span>
              </Show>
            </div>
            <p class="text-[11px] text-slate-400 leading-relaxed">
              Registers Uploader Plus with your operating system ({methodLabel()}) so downloads,
              uploads, and AutoMotion resume automatically after reboot.
            </p>
          </div>

          <label class="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={enabled()}
              disabled={autostartSavingSignal.value || !supported()}
              onChange={(e) => void handleToggle(e.currentTarget.checked)}
              class="sr-only peer"
            />
            <div class="w-12 h-6 bg-slate-800 rounded-full peer peer-disabled:opacity-50 peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
          </label>
        </div>

        {/* Startup Mode & Options */}
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Mode Selector */}
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
            <span class="font-bold text-slate-200 block">Startup Launch Mode</span>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("desktop")}
                class={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  mode() === "desktop"
                    ? "bg-indigo-600/15 border-indigo-500/50 text-white"
                    : "bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                <div class="font-bold text-xs flex items-center gap-1.5">
                  {Icons.cpu("w-3.5 h-3.5 text-indigo-400")}
                  <span>Desktop App</span>
                </div>
                <p class="text-[10px] text-slate-400 mt-1">Native window &amp; System Tray icon</p>
              </button>

              <button
                type="button"
                onClick={() => setMode("server")}
                class={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  mode() === "server"
                    ? "bg-indigo-600/15 border-indigo-500/50 text-white"
                    : "bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200"
                }`}
              >
                <div class="font-bold text-xs flex items-center gap-1.5">
                  {Icons.server("w-3.5 h-3.5 text-emerald-400")}
                  <span>Background Server</span>
                </div>
                <p class="text-[10px] text-slate-400 mt-1">Headless HTTP/WS daemon only</p>
              </button>
            </div>

            <Show when={mode() === "desktop"}>
              <div class="pt-2 border-t border-slate-800/70 flex items-center justify-between gap-3">
                <div>
                  <span class="font-semibold text-slate-200 block">
                    Start Minimized to System Tray
                  </span>
                  <span class="text-[10px] text-slate-400">
                    Runs silently in the tray without popping up a window on boot
                  </span>
                </div>
                <label class="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={minimized()}
                    onChange={(e) => setMinimized(e.currentTarget.checked)}
                    class="sr-only peer"
                  />
                  <div class="w-10 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
                </label>
              </div>
            </Show>
          </div>

          {/* Bind Address on Boot */}
          <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
            <span class="font-bold text-slate-200 block">Control Plane Address on Startup</span>
            <p class="text-[11px] text-slate-400">
              Configure the host and port Uploader Plus binds when launched automatically at boot.
            </p>
            <div class="grid grid-cols-3 gap-2">
              <div class="col-span-2">
                <label class="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Host
                </label>
                <input
                  type="text"
                  value={host()}
                  onInput={(e) => setHost(e.currentTarget.value)}
                  placeholder="127.0.0.1"
                  class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
                />
              </div>
              <div>
                <label class="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                  Port
                </label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={port() ?? ""}
                  onInput={(e) => {
                    const raw = e.currentTarget.value;
                    if (raw === "") {
                      setPort("");
                      return;
                    }
                    const parsed = Number(raw);
                    if (!Number.isNaN(parsed)) {
                      setPort(parsed);
                    }
                  }}
                  onBlur={() => setPort(resolvePort())}
                  class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
                />
              </div>
            </div>

            <Show when={optionsDirty()}>
              <div class="pt-1 flex justify-end">
                <button
                  type="button"
                  disabled={autostartSavingSignal.value}
                  onClick={() => void handleApplyOptions()}
                  class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {Icons.save("w-3.5 h-3.5")}
                  <span>{autostartSavingSignal.value ? "Updating..." : "Update Startup Entry"}</span>
                </button>
              </div>
            </Show>
          </div>
        </div>

        {/* OS Registration Details */}
        <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-2.5 text-xs">
          <div class="flex items-center justify-between">
            <span class="font-bold text-slate-200 flex items-center gap-1.5">
              {Icons.terminal("w-3.5 h-3.5 text-indigo-400")}
              <span>OS Startup Entry Details</span>
            </span>
            <button
              type="button"
              onClick={() => void fetchAutostartStatus()}
              class="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              {Icons.refresh("w-3 h-3")}
              <span>Refresh</span>
            </button>
          </div>

          <div class="grid grid-cols-1 gap-2 text-[11px]">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-slate-950/70 border border-slate-800/70 rounded-lg px-3 py-2">
              <span class="text-slate-400 font-semibold">Method</span>
              <span class="font-mono text-slate-200">{methodLabel()}</span>
            </div>
            <Show when={info()?.location}>
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-slate-950/70 border border-slate-800/70 rounded-lg px-3 py-2">
                <span class="text-slate-400 font-semibold shrink-0">Location</span>
                <span class="font-mono text-indigo-300 break-all text-right">
                  {info()?.location}
                </span>
              </div>
            </Show>
            <Show when={info()?.command}>
              <div class="flex flex-col gap-1 bg-slate-950/70 border border-slate-800/70 rounded-lg px-3 py-2">
                <span class="text-slate-400 font-semibold">Registered Boot Command</span>
                <code class="font-mono text-emerald-400 break-all select-all">
                  {info()?.command}
                </code>
              </div>
            </Show>
          </div>

          <Show when={info()?.detail}>
            <p class="text-[11px] text-slate-400 pt-1 leading-relaxed">{info()?.detail}</p>
          </Show>
        </div>
      </div>

      {/* Manual Software Update Card */}
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0 text-emerald-400">
              {Icons.download("w-5 h-5")}
            </div>
            <div>
              <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                Software Updates
              </h2>
              <p class="text-xs text-slate-400 mt-0.5">
                Manually check GitHub Releases for new Uploader Plus versions (automatic startup
                check disabled)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCheckUpdate()}
            disabled={
              checkingUpdate() ||
              updateProgress()?.stage === "downloading" ||
              updateProgress()?.stage === "restarting"
            }
            class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-md flex items-center gap-2 transition-all cursor-pointer"
          >
            <span class={checkingUpdate() ? "animate-spin inline-flex" : "inline-flex"}>
              {Icons.refresh("w-3.5 h-3.5")}
            </span>
            <span>{checkingUpdate() ? "Checking..." : "Check for Updates"}</span>
          </button>
        </div>

        <Show when={updateError()}>
          {(err) => (
            <div class="rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border bg-rose-500/10 border-rose-500/30 text-rose-300">
              {Icons.alert("w-4 h-4 shrink-0")}
              <span>{err()}</span>
            </div>
          )}
        </Show>

        <Show when={!updateResult() && !updateError()}>
          <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400 flex items-center justify-between gap-3">
            <span>
              Click <strong class="text-slate-200">Check for Updates</strong> to check whether a
              newer release is available.
            </span>
            <span class="font-mono text-[11px] text-indigo-300 shrink-0">Manual Only</span>
          </div>
        </Show>

        <Show when={updateResult() && !updateResult()?.update_available}>
          <div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2 font-semibold">
              {Icons.checkCircle("w-4 h-4 shrink-0")}
              <span>Uploader Plus is up to date (v{updateResult()?.current_version}).</span>
            </div>
            <Show when={updateResult()?.repo}>
              <span class="font-mono text-[10px] text-slate-400">{updateResult()?.repo}</span>
            </Show>
          </div>
        </Show>

        <Show when={updateResult() && updateResult()?.update_available}>
          <div class="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/30 space-y-3 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="font-bold text-white">New Version Available:</span>
                <span class="px-2 py-0.5 rounded bg-slate-800 font-mono text-[11px] text-slate-300">
                  v{updateResult()?.current_version}
                </span>
                <span class="text-slate-400">→</span>
                <span class="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30 font-mono text-[11px] font-bold text-emerald-300">
                  v{updateResult()?.latest_version}
                </span>
              </div>
              <Show when={updateResult()?.release_url}>
                <a
                  href={updateResult()?.release_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 underline"
                >
                  Release Notes ↗
                </a>
              </Show>
            </div>

            <Show when={updateResult()?.release_notes}>
              <pre class="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
                {updateResult()?.release_notes}
              </pre>
            </Show>

            <Show when={updateProgress()}>
              {(prog) => (
                <div class="space-y-1.5">
                  <div
                    class={`text-[11px] font-mono ${
                      prog().stage === "error" ? "text-rose-400" : "text-slate-300"
                    }`}
                  >
                    {prog().message || ""}
                  </div>
                  <Show when={prog().stage === "downloading"}>
                    <div class="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                      <div
                        class="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(2, prog().percent || 0))}%`,
                        }}
                      />
                    </div>
                  </Show>
                </div>
              )}
            </Show>

            <div class="flex items-center justify-end gap-2 pt-1">
              <Show
                when={updateResult()?.can_auto_update}
                fallback={
                  <Show when={updateResult()?.release_url}>
                    <a
                      href={updateResult()?.release_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <span>Download Manually ↗</span>
                    </a>
                  </Show>
                }
              >
                <button
                  type="button"
                  onClick={() => void handleApplyUpdate()}
                  disabled={
                    updateProgress()?.stage === "downloading" ||
                    updateProgress()?.stage === "restarting"
                  }
                  class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  {Icons.download("w-3.5 h-3.5")}
                  <span>
                    {updateProgress()?.stage === "downloading"
                      ? `Downloading (${(updateProgress()?.percent || 0).toFixed(0)}%)...`
                      : updateProgress()?.stage === "restarting"
                      ? "Restarting..."
                      : `Install v${updateResult()?.latest_version} & Restart`}
                  </span>
                </button>
              </Show>
            </div>
          </div>
        </Show>
      </div>

      {/* Application Lifecycle & Crash Auto-Recovery Card */}
      <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 flex items-center justify-center shrink-0 text-indigo-400">
              {Icons.shield("w-5 h-5")}
            </div>
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">
                  Crash Auto-Recovery &amp; App Restart
                </h2>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                  {crashGuardActiveSignal.value ? "Watchdog Active" : "Panic Guard Active"}
                </span>
              </div>
              <p class="text-xs text-slate-400 mt-0.5">
                Recoverable runtime panics stay isolated inside the app; if a fatal crash occurs,
                the watchdog automatically relaunches Uploader Plus.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={restartingAppSignal.value}
            onClick={async () => {
              const ok = await showConfirm({
                title: "Restart Uploader Plus",
                message:
                  "Restart the application now? Pending engine settings will take effect and active tasks will resume.",
                confirmText: "Restart Now",
                variant: "warning",
              });
              if (ok) {
                void restartApplication({
                  saveFirst: isDirtySignal.value,
                  reason: "User triggered restart from System & Startup",
                });
              }
            }}
            class={`px-4 py-2 rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50 ${
              restartRequiredSignal.value
                ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                : "bg-slate-800 hover:bg-slate-700 text-white border border-slate-700"
            }`}
          >
            <span class={restartingAppSignal.value ? "animate-spin inline-flex" : "inline-flex"}>
              {Icons.refresh("w-3.5 h-3.5")}
            </span>
            <span>{restartingAppSignal.value ? "Restarting..." : "Restart Application"}</span>
          </button>
        </div>

        <Show when={recoveredFromCrashSignal.value}>
          <div class="rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border bg-amber-500/10 border-amber-500/30 text-amber-200">
            {Icons.alert("w-4 h-4 shrink-0 text-amber-400")}
            <span>
              This session was automatically recovered after a previous unexpected crash. Check{" "}
              <code class="font-mono">data/crashes/</code> or Notifications for details.
            </span>
          </div>
        </Show>
      </div>
    </div>
  );
}
