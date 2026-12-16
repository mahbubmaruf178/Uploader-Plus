import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  autostartFeedbackSignal,
  autostartSavingSignal,
  fetchAutostartStatus,
} from "../../signals";
import { EngineConfigCard } from "./EngineConfigCard";
import type { SystemStartupController } from "./useSystemStartup";

function OsRegistrationDetails(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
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
          <span class="font-mono text-slate-200">{props.ctrl.methodLabel()}</span>
        </div>
        <Show when={props.ctrl.info()?.location}>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-1 bg-slate-950/70 border border-slate-800/70 rounded-lg px-3 py-2">
            <span class="text-slate-400 font-semibold shrink-0">Location</span>
            <span class="font-mono text-indigo-300 break-all text-right">
              {props.ctrl.info()?.location}
            </span>
          </div>
        </Show>
        <Show when={props.ctrl.info()?.command}>
          <div class="flex flex-col gap-1 bg-slate-950/70 border border-slate-800/70 rounded-lg px-3 py-2">
            <span class="text-slate-400 font-semibold">Registered Boot Command</span>
            <code class="font-mono text-emerald-400 break-all select-all">
              {props.ctrl.info()?.command}
            </code>
          </div>
        </Show>
      </div>

      <Show when={props.ctrl.info()?.detail}>
        <p class="text-[11px] text-slate-400 pt-1 leading-relaxed">{props.ctrl.info()?.detail}</p>
      </Show>
    </div>
  );
}

export function StartupToggleCard(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-6">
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
            props.ctrl.enabled()
              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
              : "bg-slate-800/80 text-slate-400 border-slate-700/80"
          }`}
        >
          {props.ctrl.enabled() ? "Autorun Active" : "Disabled"}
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

      <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold text-white">
              Start Uploader Plus on PC Boot / Login
            </span>
            <Show when={props.ctrl.info()?.platform}>
              <span class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono text-[10px] uppercase">
                {props.ctrl.info()?.platform}
              </span>
            </Show>
          </div>
          <p class="text-[11px] text-slate-400 leading-relaxed">
            Registers Uploader Plus with your operating system ({props.ctrl.methodLabel()}) so
            downloads, uploads, and AutoMotion resume automatically after reboot.
          </p>
        </div>

        <label class="relative inline-flex items-center cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={props.ctrl.enabled()}
            disabled={autostartSavingSignal.value || !props.ctrl.supported()}
            onChange={(e) => void props.ctrl.handleToggle(e.currentTarget.checked)}
            class="sr-only peer"
          />
          <div class="w-12 h-6 bg-slate-800 rounded-full peer peer-disabled:opacity-50 peer-checked:after:translate-x-6 peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
        </label>
      </div>

      <EngineConfigCard ctrl={props.ctrl} />
      <OsRegistrationDetails ctrl={props.ctrl} />
    </div>
  );
}
