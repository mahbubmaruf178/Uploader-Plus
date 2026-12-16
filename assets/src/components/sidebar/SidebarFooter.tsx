import { Show, type JSX } from "solid-js";
import { Icons } from "../Icons";
import { authRequiredSignal, logout } from "@/lib/auth";
import { themeSignal, toggleTheme } from "@/lib/theme";
import type { SidebarStateController } from "./useSidebarState";

export function SidebarUpdateBanner(props: { state: SidebarStateController }): JSX.Element {
  return (
    <div class="mx-3 mb-2 shrink-0 space-y-2">
      <Show
        when={props.state.updateInfo()}
        fallback={
          <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
            <span
              class={`text-[10px] font-mono truncate ${
                props.state.updateStatusMsg()?.type === "error"
                  ? "text-rose-400"
                  : props.state.updateStatusMsg()?.type === "ok"
                    ? "text-emerald-400"
                    : "text-slate-400"
              }`}
              title={props.state.updateStatusMsg()?.text || ""}
            >
              {props.state.updateStatusMsg()
                ? props.state.updateStatusMsg()?.text
                : `v${props.state.appVersion()} • Manual Update`}
            </span>
            <button
              type="button"
              onClick={() => void props.state.handleManualCheckUpdate()}
              disabled={props.state.checkingUpdate() || props.state.wsState() !== "connected"}
              class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-[10px] font-bold text-indigo-300 transition-colors cursor-pointer flex items-center gap-1 shrink-0"
              title="Check GitHub Releases for a newer version"
            >
              <span
                class={props.state.checkingUpdate() ? "animate-spin inline-flex" : "inline-flex"}
              >
                {Icons.refresh("w-3 h-3")}
              </span>
              <span>{props.state.checkingUpdate() ? "Checking..." : "Check"}</span>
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
                    props.state.setUpdateInfo(null);
                    props.state.setUpdateProgress(null);
                  }}
                  class="text-slate-400 hover:text-white cursor-pointer"
                  title="Dismiss"
                >
                  {Icons.close("w-3 h-3")}
                </button>
              </div>
            </div>

            <Show when={props.state.updateProgress()}>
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
                        style={{
                          width: `${Math.min(100, Math.max(2, prog().percent || 0))}%`,
                        }}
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
                onClick={() => void props.state.handleInstallUpdate()}
                disabled={
                  props.state.updateProgress()?.stage === "downloading" ||
                  props.state.updateProgress()?.stage === "restarting"
                }
                class="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[11px] font-bold transition-colors cursor-pointer"
              >
                {props.state.updateProgress()?.stage === "downloading"
                  ? `Downloading (${(props.state.updateProgress()?.percent || 0).toFixed(0)}%)...`
                  : props.state.updateProgress()?.stage === "restarting"
                    ? "Restarting..."
                    : "Update & Restart"}
              </button>
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
}

export function SidebarFooter(props: { state: SidebarStateController }): JSX.Element {
  const isDark = () => themeSignal.value === "dark";

  return (
    <>
      <button
        type="button"
        onClick={() => toggleTheme()}
        class="w-full flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 hover:border-indigo-500/35 text-slate-300 text-[11px] font-semibold transition-all cursor-pointer group select-none"
        title={isDark() ? "Switch to White (Light) Mode" : "Switch to Dark Mode"}
        aria-label={isDark() ? "Switch to Light Mode" : "Switch to Dark Mode"}
      >
        <span class="flex items-center gap-2">
          <span class="group-hover:scale-110 transition-transform flex items-center">
            {isDark()
              ? Icons.sun("w-3.5 h-3.5 text-amber-400")
              : Icons.moon("w-3.5 h-3.5 text-indigo-400")}
          </span>
          <span>{isDark() ? "Dark Mode" : "Light Mode"}</span>
        </span>
        <span
          class={`w-8 h-4 rounded-full p-0.5 flex items-center transition-colors ${isDark() ? "bg-indigo-600 justify-end" : "bg-slate-400 justify-start"}`}
        >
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
          <span class="text-[9.5px] font-mono text-slate-500 group-hover:text-rose-400">
            Logout
          </span>
        </button>
      </Show>

      <div
        class={`flex items-center justify-between px-3 py-1.5 rounded-xl border text-[10px] font-bold tracking-wider uppercase transition-colors ${
          props.state.wsState() === "connected"
            ? "bg-emerald-500/5 border-emerald-500/15 text-emerald-400"
            : props.state.wsState() === "connecting"
              ? "bg-amber-500/5 border-amber-500/15 text-amber-400"
              : "bg-rose-500/5 border-rose-500/15 text-rose-400"
        }`}
      >
        <span class="flex items-center gap-2">
          <span class="relative flex h-2 w-2">
            <span
              class={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                props.state.wsState() === "connected"
                  ? "bg-emerald-400"
                  : props.state.wsState() === "connecting"
                    ? "bg-amber-400"
                    : "bg-rose-400"
              }`}
            />
            <span
              class={`relative inline-flex rounded-full h-2 w-2 ${
                props.state.wsState() === "connected"
                  ? "bg-emerald-500"
                  : props.state.wsState() === "connecting"
                    ? "bg-amber-500"
                    : "bg-rose-500"
              }`}
            />
          </span>
          <span class="text-[9px] text-slate-400">SOCKET</span>
        </span>
        <span class="font-mono text-[9px]">{props.state.wsState()}</span>
      </div>
    </>
  );
}
