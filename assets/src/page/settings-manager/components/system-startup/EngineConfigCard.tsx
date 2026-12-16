import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { autostartSavingSignal } from "../../signals";
import type { SystemStartupController } from "./useSystemStartup";

export function EngineConfigCard(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
        <span class="font-bold text-slate-200 block">Startup Launch Mode</span>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => props.ctrl.setMode("desktop")}
            class={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              props.ctrl.mode() === "desktop"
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
            onClick={() => props.ctrl.setMode("server")}
            class={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              props.ctrl.mode() === "server"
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

        <Show when={props.ctrl.mode() === "desktop"}>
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
                checked={props.ctrl.minimized()}
                onChange={(e) => props.ctrl.setMinimized(e.currentTarget.checked)}
                class="sr-only peer"
              />
              <div class="w-10 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600" />
            </label>
          </div>
        </Show>
      </div>

      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
        <span class="font-bold text-slate-200 block">Control Plane Address on Startup</span>
        <p class="text-[11px] text-slate-400">
          Configure the host and port Uploader Plus binds when launched automatically at boot.
        </p>
        <div class="grid grid-cols-3 gap-2">
          <div class="col-span-2">
            <label class="text-[10px] uppercase font-bold text-slate-400 block mb-1">Host</label>
            <input
              type="text"
              value={props.ctrl.host()}
              onInput={(e) => props.ctrl.setHost(e.currentTarget.value)}
              placeholder="127.0.0.1"
              class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
            />
          </div>
          <div>
            <label class="text-[10px] uppercase font-bold text-slate-400 block mb-1">Port</label>
            <input
              type="number"
              min={1}
              max={65535}
              value={props.ctrl.port() ?? ""}
              onInput={(e) => {
                const raw = e.currentTarget.value;
                if (raw === "") {
                  props.ctrl.setPort("");
                  return;
                }
                const parsed = Number(raw);
                if (!Number.isNaN(parsed)) props.ctrl.setPort(parsed);
              }}
              onBlur={() => props.ctrl.setPort(props.ctrl.resolvePort())}
              class="w-full py-2 px-3 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 font-mono text-xs focus:border-indigo-500 outline-none"
            />
          </div>
        </div>

        <Show when={props.ctrl.optionsDirty()}>
          <div class="pt-1 flex justify-end">
            <button
              type="button"
              disabled={autostartSavingSignal.value}
              onClick={() => void props.ctrl.handleApplyOptions()}
              class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {Icons.save("w-3.5 h-3.5")}
              <span>{autostartSavingSignal.value ? "Updating..." : "Update Startup Entry"}</span>
            </button>
          </div>
        </Show>
      </div>
    </div>
  );
}
