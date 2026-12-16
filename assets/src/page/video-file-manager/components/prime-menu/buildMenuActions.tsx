import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { canDownloadToLocal, canSyncFromSource, type RemoteItem } from "../../helpers";
import {
  IconCopy,
  IconCut,
  IconPaste,
  IconPreview,
  IconRename,
  IconShare,
  IconTrash,
} from "../../icons";
import type { MenuAction, MenuEntry, PrimeContextMenuProps } from "./types";

function makeAction(
  id: string,
  label: string,
  icon: () => JSX.Element,
  run: () => void,
  opts: Partial<Omit<MenuAction, "kind" | "id" | "label" | "icon" | "run">> = {}
): MenuAction {
  return { kind: "action", id, label, icon, disabled: false, run, ...opts };
}

function pasteLabel(props: PrimeContextMenuProps): string {
  const clip = props.clipboardItem;
  if (!clip) return "Paste";
  const src = clip.srcHostname === "local" ? "Local File" : clip.srcHostname || props.hostname;
  return `Paste (${clip.mode === "cut" ? "Move" : "Copy"} from ${src})`;
}

function buildClipboardEntries(props: PrimeContextMenuProps, it: RemoteItem, canSyncSrc: boolean): MenuEntry[] {
  const runAndClose = (fn: () => void) => () => { fn(); props.onClose(); };
  const list: MenuEntry[] = [
    makeAction("cut", "Cut", () => <IconCut />, runAndClose(() => props.onCut(it)), { disabled: it._type === "folder" }),
  ];
  if (it._type !== "folder" || canSyncSrc) {
    const label = it._type === "folder" ? "Copy Folder (Sync)" : "Copy";
    list.push(makeAction("copy", label, () => <IconCopy />, runAndClose(() => props.onCopy(it))));
  }
  list.push(
    makeAction("paste", pasteLabel(props), () => <IconPaste />, () => {
      if (props.clipboardItem) { props.onPaste(it); props.onClose(); }
    }, { disabled: !props.clipboardItem })
  );
  return list;
}

function buildTransferEntries(
  props: PrimeContextMenuProps,
  it: RemoteItem,
  othersCount: number,
  canSyncSrc: boolean,
  setSubmenu: (s: "share" | "copy_to_host" | null) => void
): MenuEntry[] {
  const list: MenuEntry[] = [];
  if (it._type === "folder" && canSyncSrc && props.onSyncFolderDialog) {
    list.push(makeAction("sync_folder_dialog", "Sync Folder (Options)...", () => Icons.refresh("w-3.5 h-3.5"), () => {
      props.onSyncFolderDialog?.(it); props.onClose();
    }));
  }
  if (othersCount > 0 && props.onCopyToHost && (it._type !== "folder" || canSyncSrc)) {
    const label = it._type === "folder" ? "Sync Folder to Host" : "Copy to Host";
    list.push(makeAction("copy_to_host", label, () => <IconCopy />, () => setSubmenu("copy_to_host"), {
      hasSubmenu: true, submenuType: "copy_to_host",
    }));
  }
  if (it._type !== "folder" && canDownloadToLocal(props.hostname) && props.onDownloadToLocal) {
    const isTg = (props.hostname || "").toLowerCase().trim() === "telegram";
    const label = isTg ? "Download to Local (MTProto)" : "Download to Local (Multi-Seg)";
    list.push(makeAction("download_to_local", label, () => Icons.download("w-3.5 h-3.5"), () => {
      props.onDownloadToLocal?.(it); props.onClose();
    }));
  }
  return list;
}

function buildTailEntries(
  props: PrimeContextMenuProps,
  it: RemoteItem,
  setSubmenu: (s: "share" | "copy_to_host" | null) => void
): MenuEntry[] {
  const closeAfter = (fn: () => void) => () => { fn(); props.onClose(); };
  return [
    makeAction("rename", "Rename", () => <IconRename />, closeAfter(() => props.onRename(it))),
    { kind: "separator" },
    makeAction("share", "Share", () => <IconShare />, () => setSubmenu("share"), { hasSubmenu: true, submenuType: "share" }),
    makeAction("preview", it._type === "folder" ? "Open Folder" : "Preview", () => <IconPreview />, closeAfter(() => props.onPreview(it))),
    { kind: "separator" },
    makeAction("delete", "Delete", () => <IconTrash />, closeAfter(() => props.onDelete(it)), { danger: true }),
  ];
}

export function buildMenuActions(
  props: PrimeContextMenuProps,
  it: RemoteItem | null,
  othersCount: number,
  setSubmenu: (s: "share" | "copy_to_host" | null) => void
): MenuEntry[] {
  if (!it) return [];
  const canSyncSrc = canSyncFromSource(props.hostname);
  return [
    ...buildClipboardEntries(props, it, canSyncSrc),
    ...buildTransferEntries(props, it, othersCount, canSyncSrc, setSubmenu),
    ...buildTailEntries(props, it, setSubmenu),
  ];
}
