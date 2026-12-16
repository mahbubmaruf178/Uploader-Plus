import { Show, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { FriendlyNotification } from "../../helpers";
import { CopyActionButton } from "./CopyActionButton";
import { copyWithReset } from "./detailHelpers";

function InfoStatBox(props: { label: string; value: string; span?: boolean; mono?: boolean }): JSX.Element {
  return (
    <div class={`bg-slate-900/50 border border-slate-800/80 rounded-xl p-3 ${props.span ? "col-span-2" : ""}`}>
      <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider block mb-1">{props.label}</span>
      <span class={props.mono ? "font-mono text-slate-300 text-[11px]" : "font-semibold text-slate-200"}>{props.value}</span>
    </div>
  );
}

function SavedPathBox(props: { path: string; copied: boolean; onCopy: () => void }): JSX.Element {
  return (
    <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-3 col-span-2 space-y-1.5">
      <div class="flex items-center justify-between">
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Saved Location</span>
        <CopyActionButton
          copied={props.copied}
          label="Copy Path"
          copiedLabel="Path Copied"
          onClick={props.onCopy}
          class="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1"
        />
      </div>
      <div class="font-mono text-[11px] text-slate-300 break-all bg-slate-950 p-2 rounded-lg border border-slate-800/60 select-all">
        {props.path}
      </div>
    </div>
  );
}

function WatchUrlBox(props: { url: string; copied: boolean; onCopy: () => void }): JSX.Element {
  return (
    <div class="bg-slate-900/50 border border-slate-800/80 rounded-xl p-3 col-span-2 space-y-1.5">
      <div class="flex items-center justify-between">
        <span class="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Direct Watch URL</span>
        <CopyActionButton
          copied={props.copied}
          label="Copy Link"
          copiedLabel="Copied"
          onClick={props.onCopy}
          class="text-[11px] text-indigo-400 hover:text-indigo-300 font-semibold inline-flex items-center gap-1"
        />
      </div>
      <a
        href={props.url}
        target="_blank"
        rel="noopener noreferrer"
        class="font-mono text-[11px] text-indigo-400 hover:underline break-all flex items-center justify-between bg-slate-950 p-2 rounded-lg border border-slate-800/60"
      >
        <span class="truncate">{props.url}</span>
        {Icons.externalLink("w-3.5 h-3.5 ml-1 shrink-0")}
      </a>
    </div>
  );
}

export function FriendlyDetailGrid(props: { friendly: FriendlyNotification; timestampText: string }): JSX.Element {
  const [copiedPath, setCopiedPath] = createSignal(false);
  const copyValue = (val: string) => copyWithReset(val, setCopiedPath);
  return (
    <div class="grid grid-cols-2 gap-3 text-xs">
      <InfoStatBox label="Service / Host" value={props.friendly.host || "System"} />
      <InfoStatBox label="File Size" value={props.friendly.size || "N/A"} />
      <InfoStatBox label="Event Timestamp" value={props.timestampText} span mono />
      <Show when={props.friendly.savedPath}>
        <SavedPathBox path={props.friendly.savedPath} copied={copiedPath()} onCopy={() => copyValue(props.friendly.savedPath)} />
      </Show>
      <Show when={props.friendly.url}>
        <WatchUrlBox url={props.friendly.url} copied={copiedPath()} onCopy={() => copyValue(props.friendly.url)} />
      </Show>
    </div>
  );
}
