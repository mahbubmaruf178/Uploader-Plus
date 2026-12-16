import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { importModeSignal } from "../../signals";

interface StrategyOptionProps {
  mode: "merge" | "replace";
  activeCls: string;
  radioCls: string;
  icon: JSX.Element;
  title: string;
  badge?: string;
  description: string;
}

function StrategyOptionCard(props: StrategyOptionProps): JSX.Element {
  const selected = () => importModeSignal.value === props.mode;
  return (
    <label
      class={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer select-none transition-all ${
        selected() ? props.activeCls : "bg-slate-900/60 border-slate-800/80 text-slate-400 hover:border-slate-700"
      }`}
    >
      <input
        type="radio"
        name="importMode"
        value={props.mode}
        checked={selected()}
        onChange={() => { importModeSignal.value = props.mode; }}
        class={`mt-0.5 bg-slate-800 border-slate-700 focus:ring-0 cursor-pointer shrink-0 ${props.radioCls}`}
      />
      <div>
        <div class="text-xs font-bold text-white flex items-center gap-1.5">
          <span class="flex items-center gap-1">{props.icon} {props.title}</span>
          <Show when={props.badge}>
            <span class="text-[9px] px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-normal">{props.badge}</span>
          </Show>
        </div>
        <div class="text-[10px] text-slate-400 mt-0.5">{props.description}</div>
      </div>
    </label>
  );
}

export function ImportStrategySelector(): JSX.Element {
  return (
    <div class="pt-2 border-t border-slate-800 space-y-2">
      <span class="block text-xs font-bold text-slate-300 uppercase tracking-wider">Import Strategy</span>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <StrategyOptionCard
          mode="merge"
          activeCls="bg-indigo-950/20 border-indigo-500/40 text-white"
          radioCls="text-indigo-600"
          icon={Icons.zap("w-3.5 h-3.5 text-amber-400")}
          title="Merge & Update"
          badge="Recommended"
          description="Adds new accounts and updates existing accounts matching title. Existing accounts not in the file are preserved."
        />
        <StrategyOptionCard
          mode="replace"
          activeCls="bg-rose-950/20 border-rose-500/40 text-white"
          radioCls="text-rose-600"
          icon={Icons.refresh("w-3.5 h-3.5 text-rose-400")}
          title="Replace Selected"
          description="Replaces all accounts under the selected host providers with the imported accounts."
        />
      </div>
    </div>
  );
}
