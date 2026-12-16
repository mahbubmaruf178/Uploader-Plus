import type { RemoteItem } from "../../helpers";
import type { ClipboardItem, CloudAccountEntry } from "../../signals";

export interface DoodstreamManagerProps {
  hostname?: string;
  accountTitle?: string;
  accounts?: CloudAccountEntry[];
  clipboardItem?: ClipboardItem | null;
  setClipboardItem?: (item: ClipboardItem | null) => void;
  onBack?: () => void;
}

export interface BreadcrumbEntry {
  id: string;
  name: string;
}

export interface CopyStatus {
  text: string;
  pct: number;
}

export type SortField = "name" | "views" | "uploaded" | "size";
export type ShareMode = "link" | "embed" | "id" | "open";

export interface RemoteListPage {
  folders: RemoteItem[];
  files: RemoteItem[];
  nextToken: string;
  hasMore: boolean;
}

export interface ExplorerAccountCtx {
  hostname: string;
  accountTitle: string;
  currentFldID: string;
  currentFldName: string;
}
