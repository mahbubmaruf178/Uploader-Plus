import type { JSX } from "solid-js";
import { SettingMeta } from "../../helpers";

export interface StorageToggleCardProps {
  title: string;
  description: string;
  checked: boolean;
  onToggle: (checked: boolean) => void;
  tomlKey: string;
  note?: string;
}

export function StorageToggleCard(props: StorageToggleCardProps): JSX.Element {
  return (
    <div class="bg-slate-900/60 border border-slate-800/80 rounded-xl p-4 flex flex-col justify-between gap-3">
      <div>
        <div class="flex items-center justify-between gap-2">
          <span class="font-bold text-slate-200 block">{props.title}</span>
          <label class="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={props.checked}
              onChange={(e) => props.onToggle(e.currentTarget.checked)}
              class="sr-only peer"
            />
            <div class="w-11 h-6 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600" />
          </label>
        </div>
        <p class="text-[11px] text-slate-400 mt-1 leading-relaxed">{props.description}</p>
      </div>
      <SettingMeta tomlKey={props.tomlKey} def="false" range="true | false" note={props.note} />
    </div>
  );
}
