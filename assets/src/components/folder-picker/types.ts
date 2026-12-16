import type { Accessor } from "solid-js";

export interface BrowseDirEntry {
  name: string;
  path: string;
}

export interface BrowseShortcut {
  label: string;
  path: string;
  kind: string;
}

export interface FolderPickerModalProps {
  open: boolean;
  initialPath: string;
  title?: string;
  subtitle?: string;
  onSelect: (path: string) => void;
  onClose: () => void;
}

export interface FolderPickerState {
  roots: Accessor<BrowseDirEntry[]>;
  shortcuts: Accessor<BrowseShortcut[]>;
  childrenMap: Accessor<Record<string, BrowseDirEntry[]>>;
  expandedPaths: Accessor<Set<string>>;
  loadingPaths: Accessor<Set<string>>;
  selectedPath: Accessor<string>;
  isRowSelected: (path: string) => boolean;
  pathInput: Accessor<string>;
  showPathBar: Accessor<boolean>;
  setShowPathBar: (v: boolean) => void;
  showHidden: Accessor<boolean>;
  acItems: Accessor<BrowseDirEntry[]>;
  acOpen: Accessor<boolean>;
  setAcOpen: (v: boolean) => void;
  acIndex: Accessor<number>;
  setAcIndex: (v: number) => void;
  error: Accessor<string>;
  initializing: Accessor<boolean>;
  showNewFolder: Accessor<boolean>;
  setShowNewFolder: (v: boolean) => void;
  newFolderName: Accessor<string>;
  setNewFolderName: (v: string) => void;
  creatingFolder: Accessor<boolean>;
  openAndExpandTarget: (path: string, fallback?: boolean) => Promise<void>;
  toggleExpand: (path: string) => Promise<void>;
  refreshTree: () => Promise<void>;
  toggleShowHidden: () => Promise<void>;
  selectNode: (entry: BrowseDirEntry) => void;
  onPathInput: (val: string) => void;
  onPathChevronClick: () => void;
  pickCompletion: (entry: BrowseDirEntry, keepCompleting?: boolean) => void;
  handlePathKeyDown: (e: KeyboardEvent) => void;
  createFolder: () => Promise<void>;
  confirmSelection: () => void;
}
