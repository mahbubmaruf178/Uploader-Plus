import { For, Show, type JSX } from "solid-js";
import { CONNECTION_PRESETS } from "./types";
import type { AddDownloadController } from "./useAddDownload";

export function ConnectionPresets(props: { ctrl: AddDownloadController }): JSX.Element {
  return (
    <div>
      <div class="flex justify-between items-center mb-1.5">
        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          Max Connections (Dynamic Split)
        </label>
        <span class="text-[10px] text-slate-500">
          Fast workers dynamically split slow segments
        </span>
      </div>
      <div class="grid grid-cols-5 gap-2">
        <For each={CONNECTION_PRESETS}>
          {(cnt) => (
            <button
              type="button"
              onClick={() => props.ctrl.setConnections(cnt)}
              class={`py-2 rounded-xl text-xs font-mono font-bold transition-all ${
                props.ctrl.connections() === cnt
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                  : "bg-slate-900 hover:bg-slate-800 text-slate-400 border border-slate-800"
              }`}
            >
              {cnt}x
            </button>
          )}
        </For>
      </div>
    </div>
  );
}

export function AdvancedHeadersAccordion(props: { ctrl: AddDownloadController }): JSX.Element {
  return (
    <div>
      <button
        type="button"
        onClick={() => props.ctrl.setShowAdvancedHeaders(!props.ctrl.showAdvancedHeaders())}
        class="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1.5 transition-colors cursor-pointer"
      >
        <svg
          class={`w-3 h-3 transition-transform ${props.ctrl.showAdvancedHeaders() ? "rotate-90" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
        <span>Custom HTTP Headers (Referer / Cookie / User-Agent)</span>
      </button>

      <Show when={props.ctrl.showAdvancedHeaders()}>
        <div class="space-y-2.5 mt-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Referer Header
            </label>
            <input
              type="text"
              value={props.ctrl.refererHeader()}
              onInput={(e) => props.ctrl.setRefererHeader(e.currentTarget.value)}
              placeholder="https://..."
              class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono"
            />
          </div>
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Cookie Header
            </label>
            <input
              type="text"
              value={props.ctrl.cookieHeader()}
              onInput={(e) => props.ctrl.setCookieHeader(e.currentTarget.value)}
              placeholder="name=value; session_id=..."
              class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono"
            />
          </div>
          <div>
            <label class="block text-[9px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              User-Agent Header
            </label>
            <input
              type="text"
              value={props.ctrl.userAgentHeader()}
              onInput={(e) => props.ctrl.setUserAgentHeader(e.currentTarget.value)}
              placeholder="Mozilla/5.0 (Windows NT 10.0; Win64; x64)..."
              class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-white text-xs font-mono"
            />
          </div>
        </div>
      </Show>
    </div>
  );
}

export function AdvancedOptions(props: { ctrl: AddDownloadController }): JSX.Element {
  return (
    <div class="space-y-4">
      <div>
        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
          Custom File Name (Optional)
        </label>
        <input
          type="text"
          value={props.ctrl.customName()}
          onInput={(e) => props.ctrl.setCustomName(e.currentTarget.value)}
          placeholder="e.g. MyFavoriteVideo.mp4"
          class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs focus:border-indigo-500 outline-none"
        />
      </div>

      <label class="flex items-center gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 hover:border-slate-700/80 transition-colors cursor-pointer select-none">
        <input
          type="checkbox"
          checked={props.ctrl.deleteAfterUpload()}
          onChange={(e) => props.ctrl.setDeleteAfterUpload(e.currentTarget.checked)}
          class="w-4 h-4 rounded text-indigo-600 bg-slate-800 border-slate-700 focus:ring-indigo-500 cursor-pointer shrink-0"
        />
        <div class="flex flex-col min-w-0">
          <span class="text-xs font-semibold text-white">
            Delete local file after upload completed
          </span>
          <span class="text-[10px] text-slate-400">
            Automatically removes file from local disk once all target cloud uploads finish
          </span>
        </div>
      </label>
    </div>
  );
}
