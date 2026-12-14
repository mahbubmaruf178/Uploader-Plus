import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  contextMenuSignal,
  selectedTaskIdSignal,
  handlePause,
  handleResume,
  openDeleteModal,
  openRefreshUrlModal,
  handleTorrentAction,
  showNotification,
} from "../signals";
import { canPauseDownload, canResumeDownload } from "../helpers";

export function ContextMenu(): JSX.Element {
  const closeMenu = () => {
    contextMenuSignal.value = null;
  };

  return (
    <Show when={contextMenuSignal.value?.task ? contextMenuSignal.value : null}>
      {(menu) => {
        const task = () => menu().task;
        const isSelected = () => selectedTaskIdSignal.value === task().id;
        const canPause = () => canPauseDownload(task().status);
        const canResume = () => canResumeDownload(task().status);
        const isCompleted = () => task().status === "COMPLETED";
        const copyableLink = () => task().magnet || task().url || "";
        const copyLinkLabel = () =>
          task().magnet
            ? "Copy Magnet URI"
            : task().engine === "TORRENT"
              ? "Copy Torrent Path"
              : "Copy Download URL";

        return (
          <div
            style={{
              position: "fixed",
              left: `${menu().x}px`,
              top: `${menu().y}px`,
              "z-index": 100,
            }}
            class="w-56 bg-[#0D1424] border border-slate-700/80 rounded-xl shadow-2xl py-1.5 text-xs text-slate-200 select-none animate-fadeIn"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="px-3 py-1.5 border-b border-slate-800 text-[10px] font-bold text-slate-400 truncate">
              {task().name}
            </div>

            <button
              onClick={() => {
                selectedTaskIdSignal.value = isSelected() ? null : task().id;
                closeMenu();
              }}
              class="w-full px-3 py-2 text-left hover:bg-indigo-500/15 text-indigo-300 font-semibold flex items-center gap-2 transition-colors"
            >
              <span>ℹ️</span>
              <span>{isSelected() ? "Hide Details" : "Show Details"}</span>
            </button>

            <Show when={canResume() || canPause() || (task().engine === "HTTP" && !isCompleted())}>
              <div class="border-t border-slate-800 my-1" />
            </Show>

            <Show when={canResume()}>
              <button
                onClick={() => {
                  void handleResume(task().id);
                  closeMenu();
                }}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer"
              >
                {Icons.play("w-3.5 h-3.5 text-emerald-400")} <span>Resume / Force Start</span>
              </button>
            </Show>

            <Show when={canPause()}>
              <button
                onClick={() => {
                  void handlePause(task().id);
                  closeMenu();
                }}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer"
              >
                {Icons.pause("w-3.5 h-3.5 text-amber-400")} <span>Pause</span>
              </button>
            </Show>

            <Show when={task().engine === "HTTP" && !isCompleted()}>
              <button
                onClick={() => {
                  openRefreshUrlModal(task());
                  closeMenu();
                }}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 text-indigo-300 transition-colors cursor-pointer"
              >
                {Icons.refresh("w-3.5 h-3.5")} <span>Refresh Download Address</span>
              </button>
            </Show>

            <Show when={task().engine === "TORRENT"}>
              <div class="border-t border-slate-800 my-1" />
              <button
                onClick={() => {
                  void handleTorrentAction(task().id, "toggle_sequential");
                  closeMenu();
                }}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer"
              >
                {Icons.signal("w-3.5 h-3.5 text-sky-400")} <span>Toggle Sequential Download</span>
              </button>
              <button
                onClick={() => {
                  void handleTorrentAction(task().id, "toggle_first_last");
                  closeMenu();
                }}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer"
              >
                {Icons.film("w-3.5 h-3.5 text-purple-400")} <span>Toggle First/Last Piece Priority</span>
              </button>
              <button
                onClick={() => {
                  void handleTorrentAction(task().id, "recheck");
                  closeMenu();
                }}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer"
              >
                {Icons.search("w-3.5 h-3.5 text-slate-400")} <span>Force Recheck Data</span>
              </button>
              <button
                onClick={() => {
                  void handleTorrentAction(task().id, "reannounce");
                  closeMenu();
                }}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer"
              >
                {Icons.antenna("w-3.5 h-3.5 text-amber-400")} <span>Force Reannounce Trackers</span>
              </button>
            </Show>

            <div class="border-t border-slate-800 my-1" />

            <Show when={copyableLink()}>
              <button
                onClick={() => {
                  const link = copyableLink();
                  if (!link) return;
                  void navigator.clipboard.writeText(link);
                  showNotification("Link copied to clipboard!");
                  closeMenu();
                }}
                class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer"
              >
                {Icons.copy("w-3.5 h-3.5 text-slate-400")} <span>{copyLinkLabel()}</span>
              </button>
            </Show>

            <button
              onClick={() => {
                openDeleteModal(task());
                closeMenu();
              }}
              class="w-full px-3 py-2 text-left hover:bg-rose-500/15 text-rose-400 flex items-center gap-2 transition-colors cursor-pointer"
            >
              {Icons.trash("w-3.5 h-3.5 text-rose-400")} <span>Delete Task...</span>
            </button>
          </div>
        );
      }}
    </Show>
  );
}
