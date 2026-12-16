import type { JSX } from "solid-js";
import type { RemoteItem } from "../../helpers";
import type { ClipboardItem, CloudAccountEntry } from "../../signals";

export interface ContextMenuState {
  item: RemoteItem;
  x: number;
  y: number;
}

export interface PrimeContextMenuProps {
  menuState: ContextMenuState | null;
  hostname: string;
  accountTitle?: string;
  accounts?: CloudAccountEntry[];
  clipboardItem: ClipboardItem | null;
  onClose: () => void;
  onCut: (item: RemoteItem) => void;
  onCopy: (item: RemoteItem) => void;
  onPaste: (item: RemoteItem | null) => void;
  onCopyToHost?: (item: RemoteItem, targetAccount: CloudAccountEntry) => void;
  onSyncFolderDialog?: (item: RemoteItem) => void;
  onDownloadToLocal?: (item: RemoteItem) => void;
  onRename: (item: RemoteItem) => void;
  onShareAction: (mode: "link" | "embed" | "id" | "open", item: RemoteItem) => void;
  onPreview: (item: RemoteItem) => void;
  onDelete: (item: RemoteItem) => void;
}

export interface MenuSeparator {
  kind: "separator";
}

export interface MenuAction {
  kind: "action";
  id: string;
  label: string;
  icon: () => JSX.Element;
  disabled: boolean;
  danger?: boolean;
  hasSubmenu?: boolean;
  submenuType?: "share" | "copy_to_host";
  run: () => void;
}

export type MenuEntry = MenuSeparator | MenuAction;
