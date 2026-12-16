import type { JSX } from "solid-js";
import type { AppSettings } from "@/types/app";
import { updateDraftField } from "../../signals";
import { SettingMeta } from "../../helpers";

interface TimeoutRowProps {
  field: string;
  label: string;
  min: number;
  max: number;
  def: number;
  value: number | string | undefined;
  bordered?: boolean;
}

function handleTimeoutInput(field: string, raw: string): void {
  if (raw === "") {
    updateDraftField(field, "");
    return;
  }
  const parsed = Number(raw);
  if (!Number.isNaN(parsed)) updateDraftField(field, parsed);
}

function handleTimeoutBlur(props: TimeoutRowProps, raw: string): void {
  const parsed = Number(raw);
  const clamped =
    Number.isFinite(parsed) && parsed > 0
      ? Math.max(props.min, Math.min(props.max, Math.round(parsed)))
      : props.def;
  updateDraftField(props.field, clamped);
}

function TimeoutInputRow(props: TimeoutRowProps): JSX.Element {
  return (
    <div class={`space-y-1 ${props.bordered ? "pt-1 border-t border-slate-800/50" : ""}`}>
      <div class="flex items-center justify-between">
        <span class="text-[11px] text-slate-300 font-medium">{props.label}</span>
        <div class="flex items-center gap-1.5">
          <input
            type="number"
            min={props.min}
            max={props.max}
            value={props.value ?? ""}
            onInput={(e) => handleTimeoutInput(props.field, e.currentTarget.value)}
            onBlur={(e) => handleTimeoutBlur(props, e.currentTarget.value)}
            class="w-16 py-1 px-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 text-center font-mono font-bold"
          />
          <span class="text-slate-500 text-[10px]">sec</span>
        </div>
      </div>
      <SettingMeta tomlKey={props.field} def={String(props.def)} range={`Min: ${props.min} | Max: ${props.max} sec`} />
    </div>
  );
}

export function TimeoutsCard(props: { draft: AppSettings }): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 space-y-3">
      <label class="font-bold text-slate-200 block">Connection Timeouts</label>
      <p class="text-[11px] text-slate-400">Network connection, dial, and response wait duration.</p>
      <div class="space-y-3">
        <TimeoutInputRow field="Timeout" label="Request Timeout" min={5} max={300} def={30} value={props.draft.Timeout} />
        <TimeoutInputRow field="ResponseHeaderTimeout" label="Response Header Timeout" min={2} max={120} def={15} value={props.draft.ResponseHeaderTimeout} bordered />
        <TimeoutInputRow field="IdleConnTimeout" label="Idle Connection Timeout" min={10} max={600} def={90} value={props.draft.IdleConnTimeout} bordered />
      </div>
    </div>
  );
}
