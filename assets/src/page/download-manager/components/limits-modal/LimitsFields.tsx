import type { JSX } from "solid-js";
import { MaxActiveField } from "./MaxActiveField";

interface SpeedInputProps {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (val: number) => void;
}

function SpeedLimitInput(props: SpeedInputProps): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{props.label}</label>
      <input
        type="number"
        min="0"
        disabled={props.disabled}
        value={props.value}
        onInput={(e) => props.onChange(Math.max(0, Number(e.currentTarget.value) || 0))}
        class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono outline-none focus:border-indigo-500 disabled:opacity-50"
      />
    </div>
  );
}

export interface LimitsFieldsProps {
  dlLimitKB: number;
  ulLimitKB: number;
  maxActiveDL: number;
  loading: boolean;
  onDlChange: (val: number) => void;
  onUlChange: (val: number) => void;
  onMaxActiveChange: (val: number) => void;
}

export function LimitsFields(props: LimitsFieldsProps): JSX.Element {
  return (
    <div class="space-y-3">
      <SpeedLimitInput label="Max Download Speed (KB/s, 0 = Unlimited)" value={props.dlLimitKB} disabled={props.loading} onChange={props.onDlChange} />
      <SpeedLimitInput label="Max Upload / Seed Speed (KB/s, 0 = Unlimited)" value={props.ulLimitKB} disabled={props.loading} onChange={props.onUlChange} />
      <MaxActiveField value={props.maxActiveDL} onChange={props.onMaxActiveChange} />
    </div>
  );
}
