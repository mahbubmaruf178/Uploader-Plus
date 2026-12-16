import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { SystemStartupController } from "../useSystemStartup";
import type { UpdateProgressState } from "../updateActions";

function isBusy(ctrl: SystemStartupController): boolean {
  const stage = ctrl.updateProgress()?.stage;
  return stage === "downloading" || stage === "restarting";
}

function formatInstallLabel(ctrl: SystemStartupController): string {
  const prog = ctrl.updateProgress();
  if (prog?.stage === "downloading") {
    return `Downloading (${(prog.percent || 0).toFixed(0)}%)...`;
  }
  if (prog?.stage === "restarting") return "Restarting...";
  return `Install v${ctrl.updateResult()?.latest_version} & Restart`;
}

export function SoftwareUpdateHeader(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center shrink-0 text-emerald-400">
          {Icons.download("w-5 h-5")}
        </div>
        <div>
          <h2 class="text-base sm:text-lg font-bold text-white tracking-tight">Software Updates</h2>
          <p class="text-xs text-slate-400 mt-0.5">
            Manually check GitHub Releases for new Uploader Plus versions (automatic startup check
            disabled)
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void props.ctrl.handleCheckUpdate()}
        disabled={props.ctrl.checkingUpdate() || isBusy(props.ctrl)}
        class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-md flex items-center gap-2 transition-all cursor-pointer"
      >
        <span class={props.ctrl.checkingUpdate() ? "animate-spin inline-flex" : "inline-flex"}>
          {Icons.refresh("w-3.5 h-3.5")}
        </span>
        <span>{props.ctrl.checkingUpdate() ? "Checking..." : "Check for Updates"}</span>
      </button>
    </div>
  );
}

export function UpdateIdleBanner(): JSX.Element {
  return (
    <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400 flex items-center justify-between gap-3">
      <span>
        Click <strong class="text-slate-200">Check for Updates</strong> to check whether a newer
        release is available.
      </span>
      <span class="font-mono text-[11px] text-indigo-300 shrink-0">Manual Only</span>
    </div>
  );
}

export function UpdateUpToDateBanner(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
    <div class="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-300 flex items-center justify-between gap-3">
      <div class="flex items-center gap-2 font-semibold">
        {Icons.checkCircle("w-4 h-4 shrink-0")}
        <span>Uploader Plus is up to date (v{props.ctrl.updateResult()?.current_version}).</span>
      </div>
      <Show when={props.ctrl.updateResult()?.repo}>
        <span class="font-mono text-[10px] text-slate-400">{props.ctrl.updateResult()?.repo}</span>
      </Show>
    </div>
  );
}

function UpdateProgressPanel(props: { progress: UpdateProgressState }): JSX.Element {
  return (
    <div class="space-y-1.5">
      <div
        class={`text-[11px] font-mono ${
          props.progress.stage === "error" ? "text-rose-400" : "text-slate-300"
        }`}
      >
        {props.progress.message || ""}
      </div>
      <Show when={props.progress.stage === "downloading"}>
        <div class="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
          <div
            class="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
            style={{ width: `${Math.min(100, Math.max(2, props.progress.percent || 0))}%` }}
          />
        </div>
      </Show>
    </div>
  );
}

function UpdateVersionRow(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <span class="font-bold text-white">New Version Available:</span>
        <span class="px-2 py-0.5 rounded bg-slate-800 font-mono text-[11px] text-slate-300">
          v{props.ctrl.updateResult()?.current_version}
        </span>
        <span class="text-slate-400">→</span>
        <span class="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30 font-mono text-[11px] font-bold text-emerald-300">
          v{props.ctrl.updateResult()?.latest_version}
        </span>
      </div>
      <Show when={props.ctrl.updateResult()?.release_url}>
        <a
          href={props.ctrl.updateResult()?.release_url}
          target="_blank"
          rel="noopener noreferrer"
          class="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 underline"
        >
          Release Notes ↗
        </a>
      </Show>
    </div>
  );
}

function ManualDownloadLink(props: { url?: string }): JSX.Element {
  return (
    <Show when={props.url}>
      <a
        href={props.url}
        target="_blank"
        rel="noopener noreferrer"
        class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
      >
        <span>Download Manually ↗</span>
      </a>
    </Show>
  );
}

function UpdateActionFooter(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
    <div class="flex items-center justify-end gap-2 pt-1">
      <Show
        when={props.ctrl.updateResult()?.can_auto_update}
        fallback={<ManualDownloadLink url={props.ctrl.updateResult()?.release_url} />}
      >
        <button
          type="button"
          onClick={() => void props.ctrl.handleApplyUpdate()}
          disabled={isBusy(props.ctrl)}
          class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer"
        >
          {Icons.download("w-3.5 h-3.5")}
          <span>{formatInstallLabel(props.ctrl)}</span>
        </button>
      </Show>
    </div>
  );
}

export function UpdateAvailableCard(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
    <div class="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/30 space-y-3 text-xs">
      <UpdateVersionRow ctrl={props.ctrl} />
      <Show when={props.ctrl.updateResult()?.release_notes}>
        <pre class="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
          {props.ctrl.updateResult()?.release_notes}
        </pre>
      </Show>
      <Show when={props.ctrl.updateProgress()}>
        {(prog) => <UpdateProgressPanel progress={prog()} />}
      </Show>
      <UpdateActionFooter ctrl={props.ctrl} />
    </div>
  );
}
