import { For, Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import TargetRuleCard from "./TargetRuleCard";
import AddTargetPanel from "./AddTargetPanel";
import {
  configSignal,
  savingSignal,
  allTargetsEnabledComputed,
  configuredHostsComputed,
  toggleAllTargets,
  openAddTargetForm,
  handleSave,
} from "../signals";

export default function TargetsCard(): JSX.Element {
  const targets = () => configSignal.value.targets || [];
  const configuredHosts = () => configuredHostsComputed.value;
  const enabledCount = () => targets().filter((t) => t.enabled !== false).length;

  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-6 pb-4 border-b border-slate-800/60">
        <div class="flex items-center gap-2">
          <span class="text-indigo-400 font-bold text-base flex items-center">
            {Icons.settings("w-5 h-5")}
          </span>
          <h2 class="text-base font-bold text-white">Target Host Rules ({targets().length})</h2>
        </div>

        {/* Master Enable/Disable All Targets Toggle */}
        <label
          class={`flex items-center gap-3 select-none ${
            targets().length === 0 ? "opacity-40 cursor-not-allowed" : "cursor-pointer"
          }`}
        >
          <span class="text-xs font-bold text-slate-300">Enable All Targets</span>
          <input
            type="checkbox"
            disabled={targets().length === 0}
            checked={allTargetsEnabledComputed.value}
            onChange={(e) => toggleAllTargets(e.currentTarget.checked)}
            class="sr-only"
          />
          <div class={`am-toggle-track ${allTargetsEnabledComputed.value ? "am-toggle-on" : ""}`}>
            <div class="am-toggle-thumb" />
          </div>
        </label>
      </div>

      <form onSubmit={handleSave} class="space-y-5">
        {/* Target Host Rules List (Add / Edit / Delete) */}
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <label class="block text-xs font-bold text-slate-400 uppercase tracking-wider">
              Configured Target Hosts (Each target has its own Enabled, Host, Account, Folder &amp; Extensions)
            </label>
            <button
              type="button"
              onClick={openAddTargetForm}
              disabled={configuredHosts().length === 0}
              class="px-3 py-1.5 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {Icons.plus("w-3.5 h-3.5")}
              <span>Add Target Host</span>
            </button>
          </div>

          {/* Inline Add New Target Host Panel */}
          <AddTargetPanel />

          {/* Per-Target Configuration Cards or Empty State */}
          <div class="space-y-2.5 pt-1">
            <Show
              when={configuredHosts().length > 0 && targets().length > 0}
              fallback={
                <div class="p-6 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 text-center space-y-2">
                  <div class="text-sm font-bold text-slate-300">None</div>
                  <Show
                    when={configuredHosts().length === 0}
                    fallback={
                      <p class="text-xs text-slate-400">
                        No AutoMotion target rules configured yet. Click{" "}
                        <span class="font-semibold text-indigo-300">+ Add Target Host</span> to create one.
                      </p>
                    }
                  >
                    <p class="text-xs text-slate-400">
                      No host accounts are configured in Host Manager.{" "}
                      <A href="/host" class="text-indigo-400 hover:text-indigo-300 font-semibold underline">
                        Configure a host in Host Manager
                      </A>{" "}
                      to enable AutoMotion targets.
                    </p>
                  </Show>
                </div>
              }
            >
              <For each={targets()}>
                {(target, idx) => <TargetRuleCard target={target} idx={idx()} />}
              </For>
            </Show>
          </div>

          <span class="text-[11px] text-slate-500 block">
            Downloaded files matching a target&apos;s extensions will automatically upload to{" "}
            <strong>all {enabledCount()} enabled target host(s)</strong> concurrently.
          </span>
        </div>

        {/* Save Action Button */}
        <div class="pt-2 flex items-center justify-end">
          <button
            type="submit"
            disabled={savingSignal.value}
            class="px-6 py-2.5 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {Icons.save("w-4 h-4")}
            <span>{savingSignal.value ? "Saving..." : "Save Pipeline Settings"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
