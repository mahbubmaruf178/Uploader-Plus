import { For, Show, createMemo, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { CardsGridSkeleton } from "@/components/Skeleton";
import { getS3ProviderSpec } from "@/lib/providers";
import {
  hostsSignal,
  loadingSignal,
  searchQuerySignal,
  categoryFilterSignal,
  fetchHosts,
  getServicesList,
  initWebSocketListeners,
} from "./signals";

import { HostHeader } from "./components/HostHeader";
import { OAuthBanner } from "./components/OAuthBanner";
import { HostCard } from "./components/HostCard";
import { AccountModal } from "./components/AccountModal";
import { DeleteModal } from "./components/DeleteModal";
import { ExportModal } from "./components/ExportModal";
import { ImportModal } from "./components/ImportModal";

export function HostManager(): JSX.Element {
  const services = createMemo(() => getServicesList());
  const visibleServices = createMemo(() => {
    const query = searchQuerySignal.value.trim().toLowerCase();
    const cat = categoryFilterSignal.value;
    let list = services();
    if (cat === "configured") {
      list = list.filter((s) => (s.upload?.length || 0) > 0);
    } else if (cat !== "all") {
      list = list.filter((s) => s.category === cat);
    }
    if (!query) return list;
    return list.filter((s) => {
      if (
        s.name.toLowerCase().includes(query) ||
        s.key.toLowerCase().includes(query) ||
        (s.s3ProviderId || "").toLowerCase().includes(query) ||
        (s.upload_url || "").toLowerCase().includes(query)
      ) {
        return true;
      }
      return (s.upload || []).some((u) => {
        if ((u.title || "").toLowerCase().includes(query)) return true;
        if (s.key === "s3") {
          const sp = getS3ProviderSpec(u.device_id);
          if (sp.name.toLowerCase().includes(query) || sp.id.toLowerCase().includes(query)) {
            return true;
          }
          if ((u.host || "").toLowerCase().includes(query)) return true;
        }
        return false;
      });
    });
  });
  let cleanup: (() => void) | undefined;

  onMount(() => {
    cleanup = initWebSocketListeners();
  });

  onCleanup(() => {
    cleanup?.();
  });

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-5 sm:space-y-6">
      <HostHeader />
      <OAuthBanner />

      {/* Loading State */}
      <Show when={loadingSignal.value && !hostsSignal.value}>
        <CardsGridSkeleton count={6} />
      </Show>

      {/* Disconnected / Retry State */}
      <Show when={!loadingSignal.value && !hostsSignal.value}>
        <div class="bg-[#0D1424] border border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <div class="flex justify-center text-slate-500">{Icons.network("w-10 h-10")}</div>
          <h3 class="text-sm font-bold text-white">Waiting for Backend Connection</h3>
          <p class="text-xs text-slate-400">
            Could not read host configuration from server. Make sure the Uploader Plus server is
            running.
          </p>
          <button
            onClick={() => void fetchHosts()}
            class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all"
          >
            Retry Connection
          </button>
        </div>
      </Show>

      {/* Host Providers List */}
      <Show when={hostsSignal.value}>
        <Show
          when={visibleServices().length > 0}
          fallback={
            <div class="bg-[#0D1424] border border-dashed border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <div class="flex justify-center text-slate-500">{Icons.search("w-8 h-8")}</div>
              <h3 class="text-sm font-bold text-white">No hosts match your filter</h3>
              <p class="text-xs text-slate-400">
                <Show
                  when={searchQuerySignal.value.trim()}
                  fallback={<span>No providers found in this category yet.</span>}
                >
                  No host providers or accounts matched{" "}
                  <span class="font-mono text-indigo-300">&quot;{searchQuerySignal.value.trim()}&quot;</span>.
                </Show>
              </p>
              <button
                type="button"
                onClick={() => {
                  searchQuerySignal.value = "";
                  categoryFilterSignal.value = "all";
                }}
                class="mt-1 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Show All Hosts
              </button>
            </div>
          }
        >
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
            <For each={visibleServices()}>
              {(service) => (
                <ErrorBoundary
                  name={`HostCard:${service.cardKey}`}
                  resetKey={service.cardKey}
                  variant="inline"
                >
                  <HostCard service={service} />
                </ErrorBoundary>
              )}
            </For>
          </div>
        </Show>
      </Show>

      {/* Modals */}
      <ErrorBoundary name="AccountModal" variant="inline">
        <AccountModal />
      </ErrorBoundary>
      <ErrorBoundary name="DeleteModal" variant="inline">
        <DeleteModal />
      </ErrorBoundary>
      <ErrorBoundary name="ExportModal" variant="inline">
        <ExportModal />
      </ErrorBoundary>
      <ErrorBoundary name="ImportModal" variant="inline">
        <ImportModal />
      </ErrorBoundary>
    </div>
  );
}

export default HostManager;
