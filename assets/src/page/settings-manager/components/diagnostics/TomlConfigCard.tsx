import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { CONFIG_TOML_SPEC } from "../../helpers";
import type { DiagnosticsController } from "./useDiagnostics";

function TomlViewToggle(props: { ctrl: DiagnosticsController }): JSX.Element {
  const btnCls = (mode: "spec" | "live") =>
    `px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
      props.ctrl.activeView() === mode ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
    }`;
  return (
    <div class="p-1 rounded-xl bg-slate-950 border border-slate-800 flex items-center gap-1 text-[11px] font-semibold">
      <button type="button" onClick={() => props.ctrl.setActiveView("spec")} class={btnCls("spec")}>
        Documented Spec
      </button>
      <button type="button" onClick={() => props.ctrl.setActiveView("live")} class={btnCls("live")}>
        Live Values
      </button>
    </div>
  );
}

function TomlCopyButton(props: { ctrl: DiagnosticsController }): JSX.Element {
  const isSpec = () => props.ctrl.activeView() === "spec";
  const label = () =>
    isSpec()
      ? props.ctrl.copiedSpec() ? "Copied Spec" : "Copy Spec"
      : props.ctrl.copiedLive() ? "Copied TOML" : "Copy Live TOML";
  const onCopy = () => (isSpec() ? props.ctrl.handleCopySpec() : props.ctrl.handleCopyLiveToml());
  return (
    <button
      type="button"
      onClick={onCopy}
      class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
    >
      <span>{Icons.copy("w-3.5 h-3.5")}</span>
      <span>{label()}</span>
    </button>
  );
}

function TomlConfigHeader(props: { ctrl: DiagnosticsController }): JSX.Element {
  return (
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
      <div>
        <h3 class="text-sm font-bold text-white">Runtime Configuration Reference (config.toml)</h3>
        <p class="text-xs text-slate-400">
          Real-time disk state synchronized with backend runtime &amp; full spec documentation
        </p>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <TomlViewToggle ctrl={props.ctrl} />
        <TomlCopyButton ctrl={props.ctrl} />
      </div>
    </div>
  );
}

export function TomlConfigCard(props: { ctrl: DiagnosticsController }): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-4">
      <TomlConfigHeader ctrl={props.ctrl} />
      <Show
        when={props.ctrl.activeView() === "spec"}
        fallback={
          <pre class="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-indigo-300 whitespace-pre-wrap break-all leading-relaxed select-all max-h-96 overflow-y-auto scrollbar-thin">
            {props.ctrl.liveTomlPreview()}
          </pre>
        }
      >
        <pre class="p-4 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 whitespace-pre-wrap break-all leading-relaxed select-all max-h-96 overflow-y-auto scrollbar-thin">
          {CONFIG_TOML_SPEC.trim()}
        </pre>
      </Show>
    </div>
  );
}
