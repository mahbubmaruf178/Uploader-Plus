import { For, Show, createMemo, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { formatBytes } from "../../helpers";
import { getResolvedBadgeLabel, type ResolvedResource } from "./types";
import { AdvancedHeadersAccordion, ConnectionPresets } from "./AdvancedOptions";
import type { AddDownloadController } from "./useAddDownload";

function ResolvedItemRow(props: {
  item: ResolvedResource;
  index: number;
  ctrl: AddDownloadController;
}): JSX.Element {
  const isPlaylist = () =>
    Array.isArray(props.item.playlistUrls) && props.item.playlistUrls.length > 0;

  return (
    <div
      class={`p-2.5 rounded-lg border space-y-2 ${
        props.item.error
          ? "bg-rose-950/20 border-rose-500/30"
          : "bg-slate-950/60 border-slate-800/80"
      }`}
    >
      <div class="flex items-start gap-2.5">
        <Show when={props.item.thumbnail}>
          <img
            src={props.item.thumbnail}
            class="w-14 h-10 object-cover rounded border border-slate-800 shrink-0 bg-slate-900"
            alt="thumbnail"
          />
        </Show>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <Show when={props.item.error}>
              <span class="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-rose-500/15 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1">
                {Icons.alertTriangle("w-2.5 h-2.5")}
                <span>Probe Failed</span>
              </span>
            </Show>
            <Show when={!props.item.error}>
              <Show when={props.item.extractor}>
                <span class="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {props.item.extractor}
                </span>
              </Show>
              <span class="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                {getResolvedBadgeLabel(props.item)}
              </span>
              <Show when={props.item.isHls}>
                <span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 inline-flex items-center gap-1">
                  {Icons.zap("w-2.5 h-2.5")}
                  <span>Multi-Seg</span>
                </span>
              </Show>
              <Show when={(props.item.size || 0) > 0}>
                <span class="text-[10px] font-mono text-slate-400">
                  {formatBytes(props.item.size)}
                </span>
              </Show>
            </Show>
          </div>
          <div
            class="text-xs font-semibold text-slate-200 truncate mt-1"
            title={props.item.title || props.item.name || props.item.url}
          >
            {props.item.title || props.item.name || props.item.url || "Download Item"}
          </div>
          <Show when={props.item.error}>
            <div class="text-[11px] font-mono text-rose-300 break-words mt-1">
              {props.item.error}
            </div>
          </Show>
        </div>
      </div>

      <Show when={isPlaylist()}>
        <button
          type="button"
          onClick={() => props.ctrl.handleExpandPlaylist(props.item)}
          class="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow cursor-pointer"
        >
          <span class="inline-flex">{Icons.fileText("w-3.5 h-3.5")}</span>
          <span>Expand {props.item.playlistUrls?.length} Videos to Queue</span>
        </button>
      </Show>

      <Show when={Array.isArray(props.item.formats) && props.item.formats.length > 0}>
        <div class="flex items-center gap-2 pt-1">
          <span class="text-[10px] font-bold text-slate-400 shrink-0">SELECT VIDEO QUALITY:</span>
          <select
            value={props.item.selectedFormatId}
            onChange={(e) =>
              props.ctrl.handleSelectResolvedFormat(props.index, e.currentTarget.value)
            }
            class="flex-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-amber-300 outline-none"
          >
            <For each={props.item.formats || []}>
              {(fmt) => (
                <option
                  value={fmt.formatId}
                  selected={fmt.formatId === props.item.selectedFormatId}
                >
                  {fmt.quality || fmt.formatId}
                  {fmt.protocol === "m3u8_native" ? " (HLS → MP4)" : " (HTTP Direct)"}
                  {(fmt.size || 0) > 0 ? ` — ${formatBytes(fmt.size)}` : ""}
                </option>
              )}
            </For>
          </select>
        </div>
      </Show>
    </div>
  );
}

function ResolvedResourcesCard(props: { ctrl: AddDownloadController }): JSX.Element {
  const verifiedCount = createMemo(
    () => props.ctrl.resolvedList().filter((r) => !r.error).length
  );
  const failedCount = createMemo(
    () => props.ctrl.resolvedList().filter((r) => Boolean(r.error)).length
  );
  const totalSize = createMemo(() =>
    props.ctrl.resolvedList().reduce((acc, r) => acc + (r.error ? 0 : r.size || 0), 0)
  );

  return (
    <div class="p-3.5 rounded-xl bg-slate-900/80 border border-indigo-500/30 space-y-3">
      <div class="flex items-center justify-between gap-2 text-[11px] font-bold flex-wrap">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-emerald-400 flex items-center gap-1.5">
            <span class="inline-flex">{Icons.check("w-3.5 h-3.5")}</span>
            <span>
              VERIFIED {verifiedCount()} {verifiedCount() === 1 ? "ITEM" : "ITEMS"}
            </span>
          </span>
          <Show when={failedCount() > 0}>
            <span class="px-1.5 py-0.5 rounded text-[10px] bg-rose-500/15 text-rose-300 border border-rose-500/30 inline-flex items-center gap-1">
              {Icons.alertTriangle("w-3 h-3")}
              <span>{failedCount()} FAILED</span>
            </span>
          </Show>
        </div>
        <span class="text-slate-400 font-mono text-[10px]">
          TOTAL: {totalSize() > 0 ? formatBytes(totalSize()) : "—"}
        </span>
      </div>

      <div class="space-y-2.5 max-h-56 overflow-y-auto scrollbar-thin pr-1">
        <For each={props.ctrl.resolvedList()}>
          {(resItem, idx) => (
            <ResolvedItemRow item={resItem} index={idx()} ctrl={props.ctrl} />
          )}
        </For>
      </div>
    </div>
  );
}

export function HttpTab(props: { ctrl: AddDownloadController }): JSX.Element {
  return (
    <div class="space-y-4">
      <div>
        <div class="flex justify-between items-center mb-1.5">
          <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Download URLs (One or Multiple — 1 per line)
          </label>
          <div class="flex items-center gap-2">
            <span class="text-[10px] text-indigo-400 font-mono font-bold bg-indigo-500/10 px-2 py-0.5 rounded-full border border-indigo-500/20">
              {props.ctrl.urlLinesCount()} {props.ctrl.urlLinesCount() === 1 ? "link" : "links"}
            </span>
            <button
              type="button"
              onClick={() => void props.ctrl.handleResolveUrl()}
              disabled={props.ctrl.resolvingUrl() || props.ctrl.urlLinesCount() === 0}
              class="px-2.5 py-0.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 text-[10px] font-bold flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <span class="inline-flex">
                {props.ctrl.resolvingUrl()
                  ? Icons.hourglass("w-3 h-3 animate-spin")
                  : Icons.search("w-3 h-3")}
              </span>
              <span>{props.ctrl.resolvingUrl() ? "Probing..." : "Grab File Info"}</span>
            </button>
          </div>
        </div>
        <textarea
          rows={4}
          value={props.ctrl.urlInput()}
          onInput={(e) => {
            props.ctrl.setUrlInput(e.currentTarget.value);
            props.ctrl.setResolvedList([]);
          }}
          placeholder={
            "https://example.com/file.zip\nhttps://www.xvideos.com/video...\nhttps://www.pornhub.com/view_video.php?viewkey=..."
          }
          class="w-full p-3 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono focus:border-indigo-500 outline-none resize-y"
        />
        <p class="text-[10px] text-slate-400 mt-1 flex items-center gap-1 flex-wrap">
          <span class="text-indigo-400 font-bold inline-flex items-center gap-1">
            {Icons.film("w-3 h-3")} yt-dlp Extractors:
          </span>
          <span>
            YouTube, TikTok, X/Twitter, Instagram, Facebook, Reddit, Vimeo, Dailymotion, Twitch,
            Pornhub, XVideos, XNXX, xHamster, SpankBang &amp; HLS (.m3u8)
          </span>
        </p>
      </div>

      <Show when={props.ctrl.resolvedList().length > 0}>
        <ResolvedResourcesCard ctrl={props.ctrl} />
      </Show>

      <ConnectionPresets ctrl={props.ctrl} />
      <AdvancedHeadersAccordion ctrl={props.ctrl} />
    </div>
  );
}
