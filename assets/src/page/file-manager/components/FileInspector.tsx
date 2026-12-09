import { For, Show, createEffect, createMemo, createSignal, onCleanup, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import {
  getFileFormatIcon,
  getFileExtension,
  formatBytes,
  joinPath,
  getStreamUrl,
  isMediaVideo,
  isMediaAudio,
  isPreviewImage,
  isPreviewText,
} from "../helpers";
import { fileStore, actions } from "../signals";

const filemanagerGroup = ws.group("filemanager");

export default function FileInspector(): JSX.Element {
  const [textContent, setTextContent] = createSignal("");
  const [loadingText, setLoadingText] = createSignal(false);

  const selectedFile = () => fileStore.selectedFile.value;
  const currentPath = () => fileStore.currentPath.value;
  const ext = createMemo(() => {
    const f = selectedFile();
    return f ? getFileExtension(f.name) : "";
  });
  const fullPath = createMemo(() => {
    const f = selectedFile();
    return f ? joinPath(currentPath(), f.name) : "";
  });
  const streamUrl = createMemo(() => getStreamUrl(fullPath()));

  createEffect(() => {
    const f = selectedFile();
    const fileExt = ext();
    const path = fullPath();

    if (!f || !isPreviewText(fileExt)) {
      setTextContent("");
      setLoadingText(false);
      return;
    }

    let cancelled = false;
    setLoadingText(true);
    setTextContent("");
    filemanagerGroup
      .get("read", { path })
      .then((res) => {
        if (cancelled) return;
        if (res && res.status && res.status !== "ok") {
          setTextContent("Error reading file content: " + (res.message || "Read failed"));
        } else {
          setTextContent(res?.content || "");
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setTextContent("Error reading file content: " + (err?.message || err));
      })
      .finally(() => {
        if (!cancelled) setLoadingText(false);
      });

    onCleanup(() => {
      cancelled = true;
    });
  });

  return (
    <Show when={selectedFile()}>
      {(file) => {
        const handleDownload = () => actions.downloadItem(file());
        const handleRename = () => actions.openModal("rename", file());
        const handleDelete = () => actions.openModal("delete", file());

        const renderPreview = () => {
          const e = ext();
          const url = streamUrl();
          if (isMediaVideo(e)) {
            return (
              <div class="space-y-2">
                <video
                  controls
                  preload="metadata"
                  class="w-full rounded-xl max-h-48 bg-black/90 shadow border border-slate-800"
                  src={url}
                >
                  Your browser does not support the video tag.
                </video>
                <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono px-1">
                  <span>Video Preview</span>
                  <a href={url} target="_blank" class="text-indigo-400 hover:underline">
                    Open in tab ↗
                  </a>
                </div>
              </div>
            );
          }

          if (isMediaAudio(e)) {
            return (
              <div class="space-y-2">
                <div class="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-col items-center">
                  {Icons.music("w-8 h-8 text-indigo-400 mb-2")}
                  <audio controls preload="metadata" class="w-full" src={url}>
                    Your browser does not support the audio element.
                  </audio>
                </div>
                <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono px-1">
                  <span>Audio Preview</span>
                  <a href={url} target="_blank" class="text-indigo-400 hover:underline">
                    Open in tab ↗
                  </a>
                </div>
              </div>
            );
          }

          if (isPreviewImage(e)) {
            return (
              <div class="space-y-2">
                <div class="relative group rounded-xl overflow-hidden bg-black/40 border border-slate-800 max-h-52 flex items-center justify-center p-2">
                  <img
                    src={url}
                    alt={file().name}
                    class="max-h-48 max-w-full object-contain rounded-lg"
                    loading="lazy"
                  />
                </div>
                <div class="flex items-center justify-between text-[11px] text-slate-400 font-mono px-1">
                  <span>Image Preview</span>
                  <a href={url} target="_blank" class="text-indigo-400 hover:underline">
                    Open full size ↗
                  </a>
                </div>
              </div>
            );
          }

          if (isPreviewText(e)) {
            return (
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <span>Text Snippet Preview</span>
                  <Show when={loadingText()}>
                    <span class="text-indigo-400 animate-pulse">Loading...</span>
                  </Show>
                </div>
                <pre class="w-full max-h-48 p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] font-mono text-slate-300 overflow-x-auto overflow-y-auto whitespace-pre-wrap select-text scrollbar-thin">
                  {textContent() || (loadingText() ? "Reading file contents..." : "(empty file)")}
                </pre>
              </div>
            );
          }

          // Default Format Card
          return (
            <div class="bg-gradient-to-br from-[#0D1424] to-[#121A2E] rounded-2xl border border-slate-800/80 p-6 flex flex-col items-center justify-center text-center shadow-md">
              <div class="flex justify-center text-indigo-400 mb-3">
                {getFileFormatIcon(e, "w-12 h-12")}
              </div>
              <span class="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                {e || "file"}
              </span>
            </div>
          );
        };

        return (
          <>
            <div
              class="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
              onClick={() => {
                fileStore.selectedFile.value = null;
              }}
            />
            <aside class="fixed inset-y-0 right-0 z-50 w-full sm:w-84 lg:static lg:z-auto lg:w-84 bg-[#0B0F19] border-l border-slate-800 flex flex-col h-full shrink-0 select-none shadow-2xl lg:shadow-none animate-slideLeft">
              {/* Inspector Header */}
              <div class="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
                <h2 class="text-sm font-bold text-slate-200">File Details</h2>
                <button
                  onClick={() => {
                    fileStore.selectedFile.value = null;
                  }}
                  class="p-1 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {Icons.close("w-4 h-4")}
                </button>
              </div>

              {/* Content Details */}
              <div class="flex-1 overflow-y-auto p-5 space-y-5 scrollbar-thin">
                {/* Media / Code / Badge Preview */}
                {renderPreview()}

                {/* Info Fields */}
                <div class="space-y-3.5">
                  <div>
                    <span class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      File Name
                    </span>
                    <p class="text-xs font-semibold text-slate-200 break-all select-text">
                      {file().name}
                    </p>
                  </div>
                  <div class="grid grid-cols-2 gap-3">
                    <div>
                      <span class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        File Size
                      </span>
                      <p class="text-xs font-bold text-slate-300 font-mono">
                        {formatBytes(file().size)}
                      </p>
                    </div>
                    <div>
                      <span class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                        Format
                      </span>
                      <p class="text-xs font-bold text-slate-300 font-mono uppercase">
                        {ext() || "Unknown"}
                      </p>
                    </div>
                  </div>
                  <div>
                    <span class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                      Date Modified
                    </span>
                    <p class="text-xs font-semibold text-slate-350 font-mono">{file().date}</p>
                  </div>
                </div>

                <div class="h-px bg-slate-800" />

                {/* Action Grid */}
                <div class="space-y-2.5">
                  <span class="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Actions
                  </span>
                  <button
                    onClick={handleDownload}
                    class="w-full px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                      />
                    </svg>
                    <span>Download to Computer</span>
                  </button>

                  <div class="grid grid-cols-2 gap-2">
                    <For each={fileStore.configuredProviders.value}>
                      {(provider) => (
                        <button
                          onClick={() => actions.openHostUpload(file(), provider.id)}
                          class={`px-3 py-2 ${provider.btnClass} text-xs font-bold rounded-xl border transition-all flex items-center justify-center gap-1.5 cursor-pointer`}
                        >
                          <span class="inline-flex">
                            {typeof provider.icon === "function"
                              ? provider.icon("w-3.5 h-3.5")
                              : provider.icon}
                          </span>
                          <span class="truncate">{provider.label}</span>
                        </button>
                      )}
                    </For>
                    <Show when={fileStore.configuredProviders.value.length > 1}>
                      <button
                        onClick={() => actions.openHostUpload(file(), "all")}
                        class="px-3 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-bold rounded-xl border border-amber-500/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span class="inline-flex">{Icons.cloudUpload("w-3.5 h-3.5")}</span>
                        <span class="truncate">All Configured</span>
                      </button>
                    </Show>
                  </div>

                  <div class="grid grid-cols-2 gap-2 pt-1">
                    <button
                      onClick={handleRename}
                      class="px-4 py-2 bg-slate-800 hover:bg-slate-700/80 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-all cursor-pointer"
                    >
                      Rename
                    </button>
                    <button
                      onClick={handleDelete}
                      class="px-4 py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-bold rounded-xl border border-rose-500/20 transition-all cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          </>
        );
      }}
    </Show>
  );
}
