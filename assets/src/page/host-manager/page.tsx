import { For, Show, createMemo, onCleanup, onMount, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import {
  hostsSignal,
  loadingSignal,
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
        <div class="flex flex-col items-center justify-center py-20 text-slate-500">
          <svg class="animate-spin h-8 w-8 text-indigo-500 mb-3" fill="none" viewBox="0 0 24 24">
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
          <span class="text-xs font-medium">Reading host configuration from server...</span>
        </div>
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
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
          <For each={services()}>
            {(service) => (
              <ErrorBoundary
                name={`HostCard:${service.key}`}
                resetKey={service.key}
                variant="inline"
              >
                <HostCard service={service} />
              </ErrorBoundary>
            )}
          </For>
        </div>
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
