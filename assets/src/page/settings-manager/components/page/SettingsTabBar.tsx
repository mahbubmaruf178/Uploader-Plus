import { For, type JSX } from "solid-js";
import { activeTabSignal } from "../../signals";
import { SETTINGS_TABS, type SettingsTabDef } from "../../helpers";

function SettingsTabButton(props: { tab: SettingsTabDef }): JSX.Element {
  const isActive = () => activeTabSignal.value === props.tab.id;
  const activeCls = "bg-indigo-600 text-white shadow-md shadow-indigo-600/25 scale-102";
  const idleCls =
    "bg-slate-900/60 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800/80";

  return (
    <button
      type="button"
      onClick={() => {
        activeTabSignal.value = props.tab.id;
      }}
      class={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all shrink-0 flex items-center gap-2 cursor-pointer ${
        isActive() ? activeCls : idleCls
      }`}
    >
      <span class="text-base flex items-center">
        {typeof props.tab.icon === "function" ? props.tab.icon("w-4 h-4") : props.tab.icon}
      </span>
      <span>{props.tab.label}</span>
    </button>
  );
}

export function SettingsTabBar(): JSX.Element {
  return (
    <div class="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1 border-b border-slate-800/80">
      <For each={SETTINGS_TABS}>{(tab) => <SettingsTabButton tab={tab} />}</For>
    </div>
  );
}
