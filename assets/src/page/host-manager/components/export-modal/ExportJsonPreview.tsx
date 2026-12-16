import { Show, createMemo, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { exportModalOpenSignal, hostsSignal, selectedExportHostsSignal } from "../../signals";

function buildFilteredExportJson() {
  const hosts = hostsSignal.value;
  if (!exportModalOpenSignal.value || !hosts) return "{}";
  const filtered: Record<string, unknown> = {};
  selectedExportHostsSignal.value.forEach((k) => {
    if (hosts[k]) filtered[k] = hosts[k];
  });
  return JSON.stringify(filtered, null, 2);
}

export function ExportJsonPreview(): JSX.Element {
  const [showPreview, setShowPreview] = createSignal(false);
  const previewJSON = createMemo(buildFilteredExportJson);

  return (
    <div class="pt-2">
      <button
        type="button"
        onClick={() => setShowPreview((v) => !v)}
        class="flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-slate-200"
      >
        <span>{showPreview() ? Icons.chevronDown("w-3.5 h-3.5") : Icons.chevronRight("w-3.5 h-3.5")}</span>
        <span>Preview Raw JSON Payload</span>
      </button>
      <Show when={showPreview()}>
        <div class="mt-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 max-h-48 overflow-y-auto whitespace-pre-wrap break-all">
          {previewJSON()}
        </div>
      </Show>
    </div>
  );
}
