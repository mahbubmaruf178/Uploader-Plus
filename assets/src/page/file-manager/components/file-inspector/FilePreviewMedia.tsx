import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  getFileFormatIcon,
  isMediaAudio,
  isMediaVideo,
  isPreviewImage,
  isPreviewText,
} from "../../helpers";

function VideoPreview(props: { url: string }): JSX.Element {
  return (
    <div class="space-y-2">
      <video
        controls
        preload="metadata"
        class="w-full rounded-xl max-h-48 bg-black/90 shadow border border-slate-800"
        src={props.url}
      >
        Your browser does not support the video tag.
      </video>
      <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono px-1">
        <span>Video Preview</span>
        <a href={props.url} target="_blank" class="text-indigo-400 hover:underline">
          Open in tab ↗
        </a>
      </div>
    </div>
  );
}

function AudioPreview(props: { url: string }): JSX.Element {
  return (
    <div class="space-y-2">
      <div class="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col items-center">
        {Icons.music("w-8 h-8 text-indigo-400 mb-2")}
        <audio controls preload="metadata" class="w-full" src={props.url}>
          Your browser does not support the audio element.
        </audio>
      </div>
      <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono px-1">
        <span>Audio Preview</span>
        <a href={props.url} target="_blank" class="text-indigo-400 hover:underline">
          Open in tab ↗
        </a>
      </div>
    </div>
  );
}

function ImagePreview(props: { url: string; name: string }): JSX.Element {
  return (
    <div class="space-y-2">
      <div class="relative group rounded-xl overflow-hidden bg-black/40 border border-slate-800 max-h-52 flex items-center justify-center p-2">
        <img
          src={props.url}
          alt={props.name}
          class="max-h-48 max-w-full object-contain rounded-lg"
          loading="lazy"
        />
      </div>
      <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono px-1">
        <span>Image Preview</span>
        <a href={props.url} target="_blank" class="text-indigo-400 hover:underline">
          Open full size ↗
        </a>
      </div>
    </div>
  );
}

function TextPreview(props: { text: string; loading: boolean }): JSX.Element {
  return (
    <div class="space-y-1.5">
      <div class="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
        <span>Text Snippet Preview</span>
        <Show when={props.loading}>
          <span class="text-indigo-400 animate-pulse">Loading...</span>
        </Show>
      </div>
      <pre class="w-full max-h-48 p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto overflow-y-auto whitespace-pre-wrap select-text scrollbar-thin">
        {props.text || (props.loading ? "Reading file contents..." : "(empty file)")}
      </pre>
    </div>
  );
}

function DefaultFilePreview(props: { ext: string }): JSX.Element {
  return (
    <div class="bg-gradient-to-br from-[#0D1424] to-[#121A2E] rounded-2xl border border-slate-800/80 p-6 flex flex-col items-center justify-center text-center shadow-md">
      <div class="flex justify-center text-indigo-400 mb-3">
        {getFileFormatIcon(props.ext, "w-12 h-12")}
      </div>
      <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
        {props.ext || "file"}
      </span>
    </div>
  );
}

export function FilePreview(props: {
  name: string;
  ext: string;
  url: string;
  text: string;
  loadingText: boolean;
}): JSX.Element {
  if (isMediaVideo(props.ext)) return <VideoPreview url={props.url} />;
  if (isMediaAudio(props.ext)) return <AudioPreview url={props.url} />;
  if (isPreviewImage(props.ext)) return <ImagePreview url={props.url} name={props.name} />;
  if (isPreviewText(props.ext)) return <TextPreview text={props.text} loading={props.loadingText} />;
  return <DefaultFilePreview ext={props.ext} />;
}
