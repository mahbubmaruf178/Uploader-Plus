import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { RemoteFolderOption } from "../types";

interface RemoteFolderPickerProps {
  loading: boolean;
  stack: RemoteFolderOption[];
  folders: RemoteFolderOption[];
  onNavigate: (folderId: string, nextStack: RemoteFolderOption[]) => void;
  onSelect: (folder: RemoteFolderOption) => void;
  onClose: () => void;
}

export function RemoteFolderPicker(props: RemoteFolderPickerProps): JSX.Element {
  const handleGoUp = () => {
    const next = props.stack.slice(0, -1);
    const parentId = next.length > 0 ? next[next.length - 1].id : "";
    props.onNavigate(parentId, next);
  };

  return (
    <div class="rounded-lg bg-slate-950 border border-slate-800 overflow-hidden">
      <div class="px-2.5 py-1.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2 text-[11px]">
        <div class="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            disabled={props.loading}
            onClick={() => props.onNavigate("", [])}
            class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 font-semibold cursor-pointer"
            title="Jump to root folder"
          >
            Root
          </button>
          <Show when={props.stack.length > 0}>
            <button
              type="button"
              disabled={props.loading}
              onClick={handleGoUp}
              class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
              title="Go up one folder"
            >
              ↑ Up
            </button>
          </Show>
          <span class="text-slate-400 truncate font-mono text-[10px]">
            /{props.stack.map((s) => s.name).join("/")}
          </span>
        </div>
        <button
          type="button"
          onClick={() => props.onClose()}
          class="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          title="Close folder picker"
        >
          {Icons.close("w-3.5 h-3.5")}
        </button>
      </div>

      <div class="max-h-36 overflow-y-auto divide-y divide-slate-800/60">
        <Show
          when={props.folders.length > 0}
          fallback={
            <div class="px-3 py-2.5 text-[11px] text-slate-500 text-center">
              {props.loading ? "Loading folders..." : "No subfolders here"}
            </div>
          }
        >
          <For each={props.folders}>
            {(f) => (
              <div class="px-2.5 py-1.5 hover:bg-indigo-500/10 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => props.onSelect(f)}
                  class="flex-1 text-left text-slate-200 hover:text-white flex items-center justify-between gap-2 min-w-0 cursor-pointer"
                  title="Select this folder"
                >
                  <span class="truncate font-medium">{f.name}</span>
                  <span class="text-[10px] font-mono text-slate-500 truncate max-w-[100px]">
                    {f.id}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={props.loading}
                  onClick={() => props.onNavigate(f.id, [...props.stack, f])}
                  class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-indigo-300 text-[10px] font-semibold shrink-0 cursor-pointer"
                  title="Browse inside this folder"
                >
                  Open →
                </button>
              </div>
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}
