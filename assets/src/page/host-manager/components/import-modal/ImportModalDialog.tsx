import { Show, createMemo, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  importParsedConfigSignal,
  importSelectedAccountsSignal,
  importSelectedHostsSignal,
} from "../../signals";
import { ImportHostTree } from "./ImportHostTree";
import { ImportModalFooter } from "./ImportModalFooter";
import { ImportModalHeader } from "./ImportModalHeader";
import { ImportSourceTabs } from "./ImportSourceTabs";
import { ImportStrategySelector } from "./ImportStrategySelector";

function ImportStatusBanners(): JSX.Element {
  const parsed = () => importParsedConfigSignal.value;
  return (
    <>
      <Show when={parsed()?.error}>
        {(errMsg) => (
          <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-center gap-2">
            <span>{Icons.alert("w-4 h-4 text-rose-400")}</span>
            <span>{errMsg()}</span>
          </div>
        )}
      </Show>
      <Show when={(parsed()?.unknownHosts?.length ?? 0) > 0 && !parsed()?.error}>
        <div class="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-start gap-2">
          <span class="shrink-0 mt-0.5">{Icons.alert("w-4 h-4 text-amber-400")}</span>
          <span>
            Skipped unrecognized provider key(s):{" "}
            <span class="font-mono font-bold text-amber-300">{parsed()?.unknownHosts?.join(", ")}</span>
          </span>
        </div>
      </Show>
    </>
  );
}

function useImportSelectionState() {
  const [activeTab, setActiveTab] = createSignal<"file" | "paste">("file");
  const [expandedHosts, setExpandedHosts] = createSignal<Record<string, boolean>>({});
  const hostEntries = createMemo(() => {
    const parsed = importParsedConfigSignal.value;
    return parsed?.hosts ? Object.values(parsed.hosts) : [];
  });
  const totalSelected = createMemo(() =>
    hostEntries().reduce((sum, h) => {
      if (!importSelectedHostsSignal.value[h.key]) return sum;
      return sum + Object.values(importSelectedAccountsSignal.value[h.key] || {}).filter(Boolean).length;
    }, 0)
  );
  const toggleExpand = (key: string) => setExpandedHosts((prev) => ({ ...prev, [key]: !prev[key] }));
  return { activeTab, setActiveTab, expandedHosts, hostEntries, totalSelected, toggleExpand };
}

export function ImportModalDialog(): JSX.Element {
  const state = useImportSelectionState();
  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div class="bg-[#0D1424] border border-slate-800 rounded-2xl max-w-2xl w-full p-4 sm:p-6 shadow-2xl space-y-5 max-h-[92dvh] flex flex-col">
        <ImportModalHeader />
        <div class="space-y-4 overflow-y-auto pr-1 flex-1 scrollbar-thin">
          <ImportSourceTabs activeTab={state.activeTab()} onChange={state.setActiveTab} />
          <ImportStatusBanners />
          <Show when={state.hostEntries().length > 0}>
            <div class="space-y-3 pt-2">
              <ImportHostTree entries={state.hostEntries()} totalSelected={state.totalSelected()} expandedHosts={state.expandedHosts()} onToggleExpand={state.toggleExpand} />
              <ImportStrategySelector />
            </div>
          </Show>
        </div>
        <ImportModalFooter totalSelected={state.totalSelected()} />
      </div>
    </div>
  );
}
