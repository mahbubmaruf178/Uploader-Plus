import { For, Show, createMemo, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import { getProviderBadge } from "@/lib/providers";
import {
  loadingHostsSignal,
  selectedAccountSignal,
  searchQuerySignal,
  categoryFilterSignal,
  accountsComputed,
  filteredAccountsComputed,
  cloudQuotasSignal,
  cloudQuotasLoadingSignal,
  fetchCloudQuotas,
  formatQuotaBytes,
  type CloudAccountEntry,
} from "../signals";

const CATEGORY_TABS: Array<{ id: string; label: string }> = [
  { id: "all", label: "All Hosts" },
  { id: "cloud", label: "Cloud Drives" },
  { id: "object", label: "Object & S3" },
  { id: "video", label: "Video Hosts" },
  { id: "protocol", label: "FTP / Protocol" },
];

const categoryShortLabel = (cat: string): string => {
  if (cat === "cloud") return "Cloud Drive";
  if (cat === "object") return "Object Storage";
  if (cat === "video") return "Video Host";
  if (cat === "protocol") return "FTP / Network";
  return "Remote Storage";
};

export default function AccountsDirectory(): JSX.Element {
  const onSelectAccount = (acc: CloudAccountEntry) => {
    selectedAccountSignal.value = acc;
  };

  const categoryCounts = createMemo(() => {
    const counts: Record<string, number> = { all: accountsComputed.value.length };
    for (const acc of accountsComputed.value) {
      counts[acc.category] = (counts[acc.category] || 0) + 1;
    }
    return counts;
  });

  const visibleTabs = createMemo(() =>
    CATEGORY_TABS.filter((t) => t.id === "all" || (categoryCounts()[t.id] || 0) > 0)
  );

  return (
    <div class="fm-accounts-view max-w-[1600px] mx-auto">
      {/* Header */}
      <div class="fm-accounts-header">
        <div>
          <h1 class="fm-accounts-title">
            <span class="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
              {Icons.folder("w-5 h-5")}
            </span>
            <span>Cloud Files &amp; Drives</span>
            <span class="fm-config-pill">
              <span class="fm-config-dot" />
              {accountsComputed.value.length}{" "}
              {accountsComputed.value.length === 1 ? "Drive" : "Drives"}
            </span>
          </h1>
          <p class="fm-accounts-sub">
            Select any connected cloud drive or host account to browse, organize, and transfer files.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div class="fm-accounts-search-bar flex-1 sm:flex-initial">
            <span class="inline-flex text-slate-500">{Icons.search("w-3.5 h-3.5")}</span>
            <input
              type="text"
              placeholder="Filter by account or provider..."
              value={searchQuerySignal.value}
              onInput={(e) => {
                searchQuerySignal.value = e.currentTarget.value;
              }}
              class="fm-accounts-search-input"
            />
            <Show when={searchQuerySignal.value}>
              <button
                type="button"
                onClick={() => {
                  searchQuerySignal.value = "";
                }}
                class="text-slate-400 hover:text-slate-200 inline-flex items-center cursor-pointer"
                title="Clear filter"
              >
                {Icons.close("w-3.5 h-3.5")}
              </button>
            </Show>
          </div>

          <button
            type="button"
            disabled={cloudQuotasLoadingSignal.value}
            onClick={() => void fetchCloudQuotas(true)}
            class="px-3.5 py-2.5 rounded-xl bg-[#0D1424] hover:bg-slate-800/80 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            title="Refresh storage space across all connected drives"
          >
            <span class={cloudQuotasLoadingSignal.value ? "animate-spin inline-flex text-indigo-400" : "inline-flex text-slate-400"}>
              {Icons.refresh("w-3.5 h-3.5")}
            </span>
            <span>Refresh Storage</span>
          </button>

          <A
            href="/compare"
            class="px-3.5 py-2.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/35 text-indigo-300 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            title="Open Dual-Pane Visual Folder Comparison"
          >
            <span>⇄ Compare Folders</span>
          </A>
        </div>
      </div>

      {/* Category Filter Pills */}
      <Show when={accountsComputed.value.length > 0}>
        <div class="flex flex-wrap items-center gap-2 mb-5">
          <For each={visibleTabs()}>
            {(tab) => {
              const active = () => categoryFilterSignal.value === tab.id;
              return (
                <button
                  type="button"
                  onClick={() => {
                    categoryFilterSignal.value = tab.id;
                  }}
                  class={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    active()
                      ? "bg-indigo-600 text-white border-indigo-500 shadow-lg shadow-indigo-500/20"
                      : "bg-[#0D1424] text-slate-400 hover:text-slate-200 border-slate-800/90 hover:border-slate-700"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    class={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                      active() ? "bg-white/20 text-white" : "bg-slate-900 text-slate-400"
                    }`}
                  >
                    {categoryCounts()[tab.id] || 0}
                  </span>
                </button>
              );
            }}
          </For>
        </div>
      </Show>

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
            <span>Loading connected cloud drives...</span>
          </div>
        }
      >
        <Show
          when={filteredAccountsComputed.value.length > 0}
          fallback={
            <div class="p-12 text-center text-slate-400 bg-[#0D1424] border border-slate-800/80 rounded-2xl">
              <div class="flex justify-center mb-2 text-slate-600">{Icons.folderOpen("w-10 h-10")}</div>
              <h3 class="text-sm font-bold text-slate-100 mb-1">No matching accounts</h3>
              <p class="text-xs text-slate-500">
                {searchQuerySignal.value || categoryFilterSignal.value !== "all"
                  ? "Try clearing your search filter or switching category tabs."
                  : "No accounts configured yet. Add your first cloud or video host in Host Manager."}
              </p>
            </div>
          }
        >
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            <For each={filteredAccountsComputed.value}>
              {(acc) => {
                const badge = () => getProviderBadge(acc.hostname);
                const quota = () => cloudQuotasSignal.value[`${acc.hostname}-${acc.title}`];

                return (
                  <div
                    onClick={() => onSelectAccount(acc)}
                    class="group relative h-full bg-[#0D1424] hover:bg-[#111A30] border border-slate-800/90 hover:border-indigo-500/50 rounded-2xl p-5 transition-all duration-200 cursor-pointer shadow-lg hover:shadow-indigo-500/10 flex flex-col"
                    title={`Open ${acc.title || acc.label} (${acc.serviceName})`}
                  >
                    {/* Top Row: Tinted Icon + Provider Badge */}
                    <div class="flex items-start justify-between gap-3">
                      <div
                        class={`h-11 w-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 shrink-0 ${badge().cls}`}
                      >
                        {typeof acc.emoji === "function"
                          ? acc.emoji("w-5 h-5")
                          : badge().icon("w-5 h-5")}
                      </div>
                      <span
                        class={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${badge().cls}`}
                      >
                        {badge().upperLabel}
                      </span>
                    </div>

                    {/* Account Title & Subtitle */}
                    <div class="mt-3.5 space-y-1 min-w-0">
                      <h3
                        class="text-[15px] font-bold text-slate-100 group-hover:text-indigo-300 transition-colors truncate"
                        title={acc.title || acc.label}
                      >
                        {acc.title || acc.label}
                      </h3>
                      <p class="text-[11px] text-slate-400 truncate">
                        {acc.serviceName} · {categoryShortLabel(acc.category)}
                      </p>
                    </div>

                    {/* Middle Body: Uniform-Height Storage Meter or Ready Pill */}
                    <div class="mt-4 flex-1 flex flex-col justify-end">
                      <Show
                        when={(() => {
                          const qv = quota();
                          return qv && qv.supported && qv.total_bytes > 0 ? qv : null;
                        })()}
                        fallback={
                          <Show
                            when={(() => {
                              const qv = quota();
                              return qv && qv.supported && qv.error ? qv : null;
                            })()}
                            fallback={
                              <div class="bg-slate-900/50 px-3 py-2.5 rounded-xl border border-slate-800/70 flex items-center justify-between text-[11px]">
                                <span class="inline-flex items-center gap-1.5 text-slate-300 font-medium">
                                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                  Connected · Ready
                                </span>
                                <span class="text-[10px] text-slate-500 font-mono">
                                  {badge().short}
                                </span>
                              </div>
                            }
                          >
                            {(qErr) => (
                              <div
                                class="bg-slate-900/50 px-3 py-2.5 rounded-xl border border-slate-800/70 flex items-center justify-between text-[11px]"
                                title={qErr().error}
                              >
                                <span class="text-slate-400">Quota unavailable</span>
                                <button
                                  type="button"
                                  disabled={cloudQuotasLoadingSignal.value}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void fetchCloudQuotas(true);
                                  }}
                                  class="text-slate-400 hover:text-indigo-400 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                  title={qErr().error || "Retry drive storage quota"}
                                >
                                  <span
                                    class={
                                      cloudQuotasLoadingSignal.value
                                        ? "animate-spin inline-flex"
                                        : "inline-flex"
                                    }
                                  >
                                    {Icons.refresh("w-3 h-3")}
                                  </span>
                                  <span class="text-[10px] font-semibold">Retry</span>
                                </button>
                              </div>
                            )}
                          </Show>
                        }
                      >
                        {(q) => {
                          const isFull = () => q().free_bytes <= 0 || q().used_percent >= 95;
                          const isWarn = () => !isFull() && q().used_percent > 75;
                          const barCls = () =>
                            isFull() ? "bg-rose-500" : isWarn() ? "bg-amber-500" : "bg-emerald-500";
                          const freeTxtCls = () =>
                            isFull()
                              ? "text-rose-400"
                              : isWarn()
                                ? "text-amber-400"
                                : "text-emerald-400";

                          return (
                            <div class="bg-slate-900/65 p-3 rounded-xl border border-slate-800/80 space-y-2">
                              <div class="flex items-center justify-between gap-2 text-[11px]">
                                <span class={`font-bold font-mono truncate ${freeTxtCls()}`}>
                                  {formatQuotaBytes(q().free_bytes)} free
                                </span>
                                <div class="flex items-center gap-1.5 font-mono text-slate-400 shrink-0">
                                  <span>of {formatQuotaBytes(q().total_bytes)}</span>
                                  <button
                                    type="button"
                                    disabled={cloudQuotasLoadingSignal.value}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void fetchCloudQuotas(true);
                                    }}
                                    class="text-slate-500 hover:text-indigo-400 disabled:opacity-50 cursor-pointer"
                                    title="Refresh drive storage quota"
                                  >
                                    <span
                                      class={
                                        cloudQuotasLoadingSignal.value
                                          ? "animate-spin inline-flex text-indigo-400"
                                          : "inline-flex"
                                      }
                                    >
                                      {Icons.refresh("w-3 h-3")}
                                    </span>
                                  </button>
                                </div>
                              </div>
                              <div class="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                                <div
                                  class={`h-1.5 rounded-full transition-all ${barCls()}`}
                                  style={{
                                    width: `${Math.min(100, Math.max(2, q().used_percent))}%`,
                                  }}
                                />
                              </div>
                              <div class="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                                <span>{formatQuotaBytes(q().used_bytes)} used</span>
                                <span>{q().used_percent.toFixed(1)}%</span>
                              </div>
                            </div>
                          );
                        }}
                      </Show>
                    </div>

                    {/* Footer */}
                    <div class="mt-4 pt-3 border-t border-slate-800/75 flex items-center justify-between text-xs">
                      <span class="text-slate-500 group-hover:text-slate-400 transition-colors font-medium">
                        Explore Files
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
                );
              }}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
