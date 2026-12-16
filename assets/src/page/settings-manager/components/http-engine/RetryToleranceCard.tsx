import type { JSX } from "solid-js";
import { updateDraftField } from "../../signals";
import { SettingMeta } from "../../helpers";

function RetrySlider(props: { retryVal: number }): JSX.Element {
  return (
    <div>
      <div class="flex items-center justify-between mb-1">
        <span class="text-[11px] text-slate-300 font-medium">Max Retry Attempts</span>
        <span class="font-mono font-bold text-indigo-400 text-xs">{props.retryVal} attempts</span>
      </div>
      <input
        type="range"
        min={1}
        max={20}
        value={props.retryVal}
        onInput={(e) => updateDraftField("Retry", Number(e.currentTarget.value))}
        class="w-full accent-indigo-500 cursor-pointer"
      />
      <div class="flex items-center justify-between text-[10px] text-slate-500 font-mono mt-0.5">
        <span>1</span>
        <span>20</span>
      </div>
    </div>
  );
}

export function RetryToleranceCard(props: { retry?: number }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
      <label class="font-bold text-slate-200 block">Retry &amp; Fault Tolerance</label>
      <div class="space-y-3">
        <RetrySlider retryVal={props.retry || 5} />
        <p class="text-[11px] text-slate-400 leading-relaxed">
          Maximum retry attempts for failed downloads or chunk timeouts before failing. Automatically
          retries dropped connections with exponential backoff.
        </p>
        <SettingMeta tomlKey="Retry" def="5" range="Min: 1 | Max: 20 attempts" />
      </div>
    </div>
  );
}
