import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes } from "../../helpers";
import type { AddDownloadController } from "./useAddDownload";

export function MagnetTab(props: { ctrl: AddDownloadController }): JSX.Element {
  return (
    <div class="space-y-4">
      <div>
        <div class="flex justify-between items-center mb-1.5">
          <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Magnet Links (One or Multiple — 1 per line)
          </label>
          <div class="flex items-center gap-2">
            <span class="text-[10px] text-indigo-400 font-mono font-bold bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
              {props.ctrl.magnetLinesCount()}{" "}
              {props.ctrl.magnetLinesCount() === 1 ? "magnet" : "magnets"}
            </span>
            <button
              type="button"
              onClick={() => void props.ctrl.handleRefreshTrackers()}
              disabled={props.ctrl.syncingTrackers()}
              class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span class="inline-flex">
                {props.ctrl.syncingTrackers()
                  ? Icons.hourglass("w-3 h-3 animate-spin")
                  : Icons.antenna("w-3 h-3")}
              </span>
              <span>Sync Trackers ({props.ctrl.trackerCount()})</span>
            </button>
          </div>
        </div>
        <textarea
          rows={4}
          value={props.ctrl.magnetInput()}
          onInput={(e) => props.ctrl.setMagnetInput(e.currentTarget.value)}
          placeholder={"magnet:?xt=urn:btih:...\nmagnet:?xt=urn:btih:..."}
          class="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:border-indigo-500 outline-none resize-y"
        />
        <p class="text-[10px] text-slate-500 mt-1">
          Embedded BitTorrent engine with DHT, fast peer discovery, and public tracker
          re-announcing.
        </p>
      </div>
    </div>
  );
}

export function TorrentFileTab(props: { ctrl: AddDownloadController }): JSX.Element {
  let fileInputRef: HTMLInputElement | undefined;

  return (
    <div class="space-y-4">
      <div>
        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
          Upload .torrent File(s)
        </label>
        <input
          ref={fileInputRef}
          type="file"
          accept=".torrent"
          multiple
          onChange={(e) => props.ctrl.setSelectedFiles(Array.from(e.currentTarget.files || []))}
          class="hidden"
        />
        <div
          onClick={() => fileInputRef?.click()}
          class="border-2 border-dashed border-slate-700/80 hover:border-indigo-500/60 rounded-2xl p-6 text-center cursor-pointer transition-all bg-slate-900/30 hover:bg-slate-900/60"
        >
          <div class="flex justify-center mb-2 text-indigo-400">{Icons.folder("w-8 h-8")}</div>
          <div class="text-xs font-semibold text-slate-200">
            Click to select one or multiple .torrent files
          </div>
          <div class="text-[10px] text-slate-500 mt-1">
            Supports multiple torrent batch queueing with full file tree inspection
          </div>
        </div>

        <Show when={props.ctrl.selectedFiles().length > 0}>
          <div class="mt-2.5 space-y-1.5 max-h-36 overflow-y-auto pr-1 scrollbar-thin">
            <For each={props.ctrl.selectedFiles()}>
              {(file, i) => (
                <div class="flex items-center justify-between p-2 rounded-xl bg-slate-900/80 border border-slate-800 text-xs">
                  <div class="flex items-center gap-2 truncate">
                    <span class="inline-flex">{Icons.magnet("w-3.5 h-3.5 text-purple-400")}</span>
                    <span class="font-medium text-slate-200 truncate">{file.name}</span>
                    <span class="text-[10px] text-slate-500 font-mono">
                      ({formatBytes(file.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      props.ctrl.setSelectedFiles(
                        props.ctrl.selectedFiles().filter((_, idx) => idx !== i())
                      )
                    }
                    class="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                  >
                    {Icons.close("w-3.5 h-3.5")}
                  </button>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}

export function TorrentTab(props: {
  ctrl: AddDownloadController;
  mode: "torrent" | "file";
}): JSX.Element {
  return (
    <Show
      when={props.mode === "torrent"}
      fallback={<TorrentFileTab ctrl={props.ctrl} />}
    >
      <MagnetTab ctrl={props.ctrl} />
    </Show>
  );
}
