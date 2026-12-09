import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  loadingHostsSignal,
  selectedAccountSignal,
  searchQuerySignal,
  accountsComputed,
  filteredAccountsComputed,
  type CloudAccountEntry,
} from "../signals";

export default function AccountsDirectory(): JSX.Element {
  const onSelectAccount = (acc: CloudAccountEntry) => {
    selectedAccountSignal.value = acc;
  };

  return (
    <div class="fm-accounts-view">
      <div class="fm-accounts-header">
        <div>
          <h1 class="fm-accounts-title">
            <span class="inline-flex items-center gap-2">
              {Icons.folder("w-5 h-5 text-indigo-400")}
              <span>Video Host Accounts</span>
            </span>
            <span class="fm-config-pill">
              <span class="fm-config-dot" />
              {accountsComputed.value.length}{" "}
              {accountsComputed.value.length === 1 ? "Account" : "Accounts"}
            </span>
          </h1>
          <p class="fm-accounts-sub">
            Click any account to explore its remote files and folders.
          </p>
        </div>

        <div class="fm-accounts-search-bar">
          <span class="inline-flex text-slate-500">{Icons.search("w-3.5 h-3.5")}</span>
          <input
            type="text"
            placeholder="Filter accounts by title..."
            value={searchQuerySignal.value}
            onInput={(e) => {
              searchQuerySignal.value = e.currentTarget.value;
            }}
            class="fm-accounts-search-input"
          />
          <Show when={searchQuerySignal.value}>
            <button
              onClick={() => {
                searchQuerySignal.value = "";
              }}
              style="background:none;border:none;color:#94a3b8;cursor:pointer;display:inline-flex;align-items:center;"
            >
              {Icons.close("w-3.5 h-3.5")}
            </button>
          </Show>
        </div>
      </div>

      <Show
        when={!loadingHostsSignal.value}
        fallback={
          <div class="p-12 text-center text-slate-400 text-sm bg-[#0D1424] border border-slate-800/80 rounded-2xl">
            <svg
              class="animate-spin h-6 w-6 text-indigo-500 mx-auto mb-2"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                class="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                stroke-width="4"
              />
              <path
                class="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <span>Loading host accounts from host.json...</span>
          </div>
        }
      >
        <Show
          when={filteredAccountsComputed.value.length > 0}
          fallback={
            <div class="p-12 text-center text-slate-400 bg-[#0D1424] border border-slate-800/80 rounded-2xl">
              <div class="flex justify-center mb-2 text-slate-600">{Icons.folderOpen("w-10 h-10")}</div>
              <h3 class="text-sm font-bold text-slate-100 mb-1">No accounts found</h3>
              <p class="text-xs text-slate-500">
                {searchQuerySignal.value
                  ? `No account matched "${searchQuerySignal.value}".`
                  : "No accounts configured in host.json yet. Add accounts in Host Manager."}
              </p>
            </div>
          }
        >
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-4 sm:gap-5">
            <For each={filteredAccountsComputed.value}>
              {(acc) => (
                <div
                  onClick={() => onSelectAccount(acc)}
                  class="group relative bg-[#0D1424] hover:bg-[#111A30] border border-slate-800/90 hover:border-indigo-500/50 rounded-2xl p-5 transition-all duration-200 cursor-pointer shadow-lg hover:shadow-indigo-500/10 flex flex-col justify-between space-y-4"
                  title={`Click to view files and folders for ${acc.title || acc.label}`}
                >
                  {/* Top Row: Icon + Provider Badge */}
                  <div class="flex items-start justify-between gap-3">
                    <div class="h-11 w-11 rounded-xl bg-slate-900 border border-slate-800 group-hover:border-indigo-500/40 flex items-center justify-center transition-colors shadow-inner shrink-0">
                      {typeof acc.emoji === "function"
                        ? acc.emoji("w-6 h-6")
                        : Icons.folder("w-6 h-6 text-indigo-400")}
                    </div>
                    <span class={`fm-acc-badge fm-badge-${acc.hostname}`}>{acc.serviceName}</span>
                  </div>

                  {/* Center: Account Title */}
                  <div class="space-y-1 min-w-0">
                    <h3
                      class="text-sm font-bold text-slate-100 group-hover:text-indigo-300 transition-colors truncate"
                      title={acc.title || acc.label}
                    >
                      {acc.title || acc.label}
                    </h3>
                    <p class="text-xs text-slate-400 font-mono truncate">
                      {acc.serviceName} • Storage
                    </p>
                  </div>

                  {/* Bottom Row: Explore Files & Open Button */}
                  <div class="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                    <span class="text-slate-500 group-hover:text-slate-400 transition-colors font-medium">
                      Remote Files
                    </span>
                    <button
                      type="button"
                      class="fm-acc-btn group-hover:bg-indigo-500 transition-all"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectAccount(acc);
                      }}
                    >
                      <span>Open</span>
                      <span class="group-hover:translate-x-0.5 transition-transform">→</span>
                    </button>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
