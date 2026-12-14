import { For, Show, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import TargetRuleCard from "./TargetRuleCard";
import AddTargetPanel from "./AddTargetPanel";
import {
  configSignal,
  loadingSignal,
  allTargetsEnabledComputed,
  configuredHostsComputed,
  toggleAllTargets,
  openAddTargetForm,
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

      <div class="space-y-5">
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
              when={!loadingSignal.value || targets().length > 0}
              fallback={
                <div class="p-8 rounded-xl border border-slate-800/80 bg-slate-950/40 text-center space-y-2">
                  <div class="flex justify-center">
                    <svg class="animate-spin h-5 w-5 text-indigo-400" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                      <path
                        class="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                  </div>
                  <p class="text-xs text-slate-400">Loading AutoMotion target rules...</p>
                </div>
              }
            >
              <Show
                when={targets().length > 0}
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
            </Show>
          </div>

          <span class="text-[11px] text-slate-500 block">
            Downloaded files matching a target&apos;s extensions will automatically upload to{" "}
            <strong>all {enabledCount()} enabled target host(s)</strong> concurrently. Changes are saved automatically.
          </span>
        </div>
      </div>
    </div>
  );
}
