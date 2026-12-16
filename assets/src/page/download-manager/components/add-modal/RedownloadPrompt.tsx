import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes } from "../../helpers";
import type { RedownloadPromptState } from "./types";

interface RedownloadPromptProps {
  prompt: RedownloadPromptState;
  loading: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function RedownloadPrompt(props: RedownloadPromptProps): JSX.Element {
  return (
    <div
      class="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget && !props.loading) props.onCancel();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        class="bg-[#0D1424] border border-amber-500/40 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
      >
        <div class="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              {Icons.alertTriangle("w-4 h-4")}
            </div>
            <div>
              <h3 class="text-sm font-bold text-white">File Already Exists on Disk</h3>
              <p class="text-[11px] text-slate-400">
                {props.prompt.existing.length === 1
                  ? "This download is already completed and still on disk."
                  : `${props.prompt.existing.length} files are already completed and still on disk.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={props.loading}
            onClick={() => props.onCancel()}
            class="text-slate-400 hover:text-white transition-colors p-1 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-40"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        <div class="p-5 space-y-3">
          <p class="text-xs text-slate-300 leading-relaxed">
            Do you want to overwrite the existing{" "}
            {props.prompt.existing.length === 1 ? "file" : "files"} and download again?
          </p>

          <div class="space-y-2 max-h-48 overflow-y-auto scrollbar-thin pr-1">
            <For each={props.prompt.existing}>
              {(item) => (
                <div class="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                      <span class="text-amber-400 shrink-0">{Icons.file("w-3.5 h-3.5")}</span>
                      <span class="text-xs font-semibold text-white truncate" title={item.name}>
                        {item.name}
                      </span>
                    </div>
                    <Show when={(item.fileSize || 0) > 0}>
                      <span class="text-[10px] font-mono text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-md shrink-0">
                        {formatBytes(item.fileSize)}
                      </span>
                    </Show>
                  </div>
                  <Show when={item.filePath}>
                    <div class="text-[10px] font-mono text-slate-500 truncate" title={item.filePath}>
                      {item.filePath}
                    </div>
                  </Show>
                </div>
              )}
            </For>
          </div>

          <Show when={props.prompt.createdCount > 0}>
            <div class="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-[11px] text-indigo-300">
              {props.prompt.createdCount} other new download
              {props.prompt.createdCount === 1 ? "" : "s"} in your batch already started.
            </div>
          </Show>
        </div>

        <div class="px-5 py-3.5 border-t border-slate-800 bg-slate-950/40 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={props.loading}
            onClick={() => props.onCancel()}
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
          >
            Keep Existing
          </button>
          <button
            type="button"
            disabled={props.loading}
            onClick={() => props.onConfirm()}
            class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <span class="inline-flex">
              {Icons.refresh(`w-3.5 h-3.5 ${props.loading ? "animate-spin" : ""}`)}
            </span>
            <span>{props.loading ? "Re-downloading..." : "Re-download"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
