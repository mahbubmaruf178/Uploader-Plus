import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { DownloadTask } from "@/types/app";
import {
  contextMenuSignal,
  selectedTaskIdSignal,
  handlePause,
  handleResume,
  openDeleteModal,
  openRefreshUrlModal,
  handleTorrentAction,
  showNotification,
  type DownloadContextMenuState,
} from "../signals";
import { canPauseDownload, canResumeDownload } from "../helpers";

interface TorrentMenuAction {
  action: string;
  label: string;
  icon: () => JSX.Element;
}

const TORRENT_MENU_ACTIONS: TorrentMenuAction[] = [
  { action: "toggle_sequential", label: "Toggle Sequential Download", icon: () => Icons.signal("w-3.5 h-3.5 text-sky-400") },
  { action: "toggle_first_last", label: "Toggle First/Last Piece Priority", icon: () => Icons.film("w-3.5 h-3.5 text-purple-400") },
  { action: "recheck", label: "Force Recheck Data", icon: () => Icons.search("w-3.5 h-3.5 text-slate-400") },
  { action: "reannounce", label: "Force Reannounce Trackers", icon: () => Icons.antenna("w-3.5 h-3.5 text-amber-400") },
];

const DEFAULT_ROW_CLASS =
  "w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 transition-colors cursor-pointer";

function closeMenu(): void {
  contextMenuSignal.value = null;
}

function getCopyLinkInfo(task: DownloadTask): { link: string; label: string } {
  const link = task.magnet || task.url || "";
  const label = task.magnet
    ? "Copy Magnet URI"
    : task.engine === "TORRENT"
      ? "Copy Torrent Path"
      : "Copy Download URL";
  return { link, label };
}

function MenuActionRow(props: {
  icon?: JSX.Element;
  label: string;
  onClick: () => void;
  class?: string;
}): JSX.Element {
  return (
    <button onClick={props.onClick} class={props.class ?? DEFAULT_ROW_CLASS}>
      {props.icon}
      <span>{props.label}</span>
    </button>
  );
}

function DetailsToggleItem(props: { task: DownloadTask }): JSX.Element {
  const isSelected = () => selectedTaskIdSignal.value === props.task.id;
  return (
    <MenuActionRow
      icon={<span>ℹ️</span>}
      label={isSelected() ? "Hide Details" : "Show Details"}
      class="w-full px-3 py-2 text-left hover:bg-indigo-500/15 text-indigo-300 font-semibold flex items-center gap-2 transition-colors"
      onClick={() => {
        selectedTaskIdSignal.value = isSelected() ? null : props.task.id;
        closeMenu();
      }}
    />
  );
}

function TransferActionItems(props: { task: DownloadTask }): JSX.Element {
  const canPause = () => canPauseDownload(props.task.status);
  const canResume = () => canResumeDownload(props.task.status);
  const canRefresh = () => props.task.engine === "HTTP" && props.task.status !== "COMPLETED";
  return (
    <>
      <Show when={canResume() || canPause() || canRefresh()}>
        <div class="border-t border-slate-800 my-1" />
      </Show>
      <Show when={canResume()}>
        <MenuActionRow icon={Icons.play("w-3.5 h-3.5 text-emerald-400")} label="Resume / Force Start" onClick={() => { void handleResume(props.task.id); closeMenu(); }} />
      </Show>
      <Show when={canPause()}>
        <MenuActionRow icon={Icons.pause("w-3.5 h-3.5 text-amber-400")} label="Pause" onClick={() => { void handlePause(props.task.id); closeMenu(); }} />
      </Show>
      <Show when={canRefresh()}>
        <MenuActionRow
          icon={Icons.refresh("w-3.5 h-3.5")}
          label="Refresh Download Address"
          class="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center gap-2 text-indigo-300 transition-colors cursor-pointer"
          onClick={() => { openRefreshUrlModal(props.task); closeMenu(); }}
        />
      </Show>
    </>
  );
}

function TorrentMenuSection(props: { taskId: string }): JSX.Element {
  return (
    <>
      <div class="border-t border-slate-800 my-1" />
      <For each={TORRENT_MENU_ACTIONS}>
        {(item) => (
          <MenuActionRow
            icon={item.icon()}
            label={item.label}
            onClick={() => { void handleTorrentAction(props.taskId, item.action); closeMenu(); }}
          />
        )}
      </For>
    </>
  );
}

function CopyAndDeleteItems(props: { task: DownloadTask }): JSX.Element {
  const info = () => getCopyLinkInfo(props.task);
  const handleCopy = () => {
    const { link } = info();
    if (!link) return;
    void navigator.clipboard.writeText(link);
    showNotification("Link copied to clipboard!");
    closeMenu();
  };
  return (
    <>
      <Show when={info().link}>
        <MenuActionRow
          icon={Icons.copy("w-3.5 h-3.5 text-slate-400")}
          label={info().label}
          onClick={handleCopy}
        />
      </Show>
      <MenuActionRow
        icon={Icons.trash("w-3.5 h-3.5 text-rose-400")}
        label="Delete Task..."
        class="w-full px-3 py-2 text-left hover:bg-rose-500/15 text-rose-400 flex items-center gap-2 transition-colors cursor-pointer"
        onClick={() => { openDeleteModal(props.task); closeMenu(); }}
      />
    </>
  );
}

function ContextMenuPanel(props: { menu: DownloadContextMenuState }): JSX.Element {
  return (
    <div
      style={{ position: "fixed", left: `${props.menu.x}px`, top: `${props.menu.y}px`, "z-index": 100 }}
      class="w-56 bg-[#0D1424] border border-slate-700/80 rounded-xl shadow-2xl py-1.5 text-xs text-slate-200 select-none animate-fadeIn"
      onClick={(e) => e.stopPropagation()}
    >
      <div class="px-3 py-1.5 border-b border-slate-800 text-[10px] font-bold text-slate-400 truncate">
        {props.menu.task.name}
      </div>
      <DetailsToggleItem task={props.menu.task} />
      <TransferActionItems task={props.menu.task} />
      <Show when={props.menu.task.engine === "TORRENT"}>
        <TorrentMenuSection taskId={props.menu.task.id} />
      </Show>
      <div class="border-t border-slate-800 my-1" />
      <CopyAndDeleteItems task={props.menu.task} />
    </div>
  );
}

export function ContextMenu(): JSX.Element {
  return (
    <Show when={contextMenuSignal.value?.task ? contextMenuSignal.value : null}>
      {(menu) => <ContextMenuPanel menu={menu()} />}
    </Show>
  );
}
