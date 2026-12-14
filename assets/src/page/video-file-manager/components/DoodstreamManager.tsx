import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type JSX,
} from "solid-js";
import { Icons } from "@/components/Icons";
import { showAlert, showConfirm, showPrompt } from "@/lib/dialog";
import ws from "@/lib/ws";
import {
  formatBytes,
  formatCreatedAt,
  formatDuration,
  formatSpeed,
  loadFavoritesSet,
  saveFavoritesSet,
  resolveItemName,
  resolveItemID,
  resolveItemShareURL,
  type RemoteItem,
} from "../helpers";
import {
  IconFolder,
  IconFile,
  IconReload,
  IconSearch,
  IconHome,
  IconChevron,
  IconSort,
} from "../icons";
import type { ClipboardItem, CloudAccountEntry } from "../signals";
import SkeletonRow from "./SkeletonRow";
import PrimeContextMenu, { type ContextMenuState } from "./PrimeContextMenu";
import RenameModal from "./RenameModal";
import PreviewModal from "./PreviewModal";
import UploadModal from "./UploadModal";
import FolderSyncModal from "./FolderSyncModal";

export interface DoodstreamManagerProps {
  hostname?: string;
  accountTitle?: string;
  accounts?: CloudAccountEntry[];
  clipboardItem?: ClipboardItem | null;
  setClipboardItem?: (item: ClipboardItem | null) => void;
  onBack?: () => void;
}

interface BreadcrumbEntry {
  id: string;
  name: string;
}

interface CopyStatus {
  text: string;
  pct: number;
}

type SortField = "name" | "views" | "uploaded" | "size";

function getInitialPageSize(): number {
  try {
    const saved = parseInt(localStorage.getItem("up_cloud_page_size") || "25", 10);
    if ([10, 25, 50, 100, 200].includes(saved)) return saved;
  } catch (_) {}
  return 25;
}

function buildPageNumbers(curr: number, total: number): Array<number | string> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const nums: Array<number | string> = [1];
  const left = Math.max(2, curr - 1);
  const right = Math.min(total - 1, curr + 1);
  if (left > 2) nums.push("…");
  for (let p = left; p <= right; p++) nums.push(p);
  if (right < total - 1) nums.push("…");
  nums.push(total);
  return nums;
}

export default function DoodstreamManager(props: DoodstreamManagerProps): JSX.Element {
  const hostname = () => props.hostname || "doodstream";
  const accountTitle = () => props.accountTitle || "";
  const accounts = () => props.accounts || [];
  const clipboardItem = () => props.clipboardItem ?? null;
  const setClipboardItem = (item: ClipboardItem | null) => {
    if (props.setClipboardItem) props.setClipboardItem(item);
  };

  // breadcrumbs: array of { id, name }
  const [breadcrumbs, setBreadcrumbs] = createSignal<BreadcrumbEntry[]>([{ id: "", name: "Home" }]);
  const [folders, setFolders] = createSignal<RemoteItem[]>([]);
  const [files, setFiles] = createSignal<RemoteItem[]>([]);
  const [page, setPage] = createSignal(1);
  const [pageSize, setPageSize] = createSignal<number>(getInitialPageSize());
  const [sortBy, setSortBy] = createSignal<SortField>("name");
  const [sortDir, setSortDir] = createSignal<"asc" | "desc">("asc");
  const [loading, setLoading] = createSignal(false);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [nextToken, setNextToken] = createSignal("");
  const [hasMore, setHasMore] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [selected, setSelected] = createSignal<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = createSignal<ContextMenuState | null>(null);
  const [favorites, setFavorites] = createSignal<Set<string>>(loadFavoritesSet());
  const [renameTarget, setRenameTarget] = createSignal<RemoteItem | null>(null);
  const [previewTarget, setPreviewTarget] = createSignal<RemoteItem | null>(null);
  const [toastMsg, setToastMsg] = createSignal<string | null>(null);
  const [copyStatus, setCopyStatus] = createSignal<CopyStatus | null>(null);
  const [showUploadModal, setShowUploadModal] = createSignal(false);
  const [syncFolderTarget, setSyncFolderTarget] = createSignal<RemoteItem | null>(null);
  const [activeFolderTaskId, setActiveFolderTaskId] = createSignal<string | null>(null);
  const [batchDeleting, setBatchDeleting] = createSignal(false);

  let loadSeq = 0;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToastMsg(null), 2600);
  };

  onCleanup(() => {
    if (toastTimer) clearTimeout(toastTimer);
  });

  const currentFldID = createMemo(() => {
    const b = breadcrumbs();
    const last = b[b.length - 1];
    return last?.id !== undefined && last?.id !== null ? String(last.id) : "";
  });

  const load = (fldID: string, noCache = false, pageToken = "") => {
    const seq = ++loadSeq;
    const cleanToken = (pageToken || "").trim();
    const appending = Boolean(cleanToken);
    if (appending) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setLoadingMore(false);
      setNextToken("");
      setHasMore(false);
      setSelected(new Set<string>());
    }
    setError(null);
    const cleanID = fldID !== undefined && fldID !== null ? String(fldID) : "";
    const reqHost = hostname();
    const reqTitle = accountTitle();
    void ws
      .request(
        `host/${reqHost}-files`,
        {
          title: reqTitle,
          fld_id: cleanID,
          folder_id: cleanID,
          page_token: cleanToken,
          no_cache: noCache,
        },
        30000
      )
      .then((data: any) => {
        if (seq !== loadSeq) return;
        setLoading(false);
        setLoadingMore(false);
        if (!data || data.status === "error") {
          setError(data?.message || "Failed to load folder");
          return;
        }

        let nextFolders: RemoteItem[] = [];
        let nextFiles: RemoteItem[] = [];
        if (Array.isArray(data.list)) {
          for (const item of data.list as RemoteItem[]) {
            if (item?.type === "folder") {
              nextFolders.push(item);
            } else {
              nextFiles.push(item);
            }
          }
        } else {
          const r = data.data?.result || data.data || {};
          nextFolders = Array.isArray(r.folders) ? r.folders : [];
          nextFiles = Array.isArray(r.files) ? r.files : [];
        }

        const pg = data.pagination || data.data?.pagination || {};
        const tok = typeof pg.next_token === "string" ? pg.next_token.trim() : "";
        setNextToken(tok);
        setHasMore(Boolean(pg.has_more && tok));

        if (appending) {
          setFolders((prev) => {
            const seen = new Set(prev.map((x) => resolveItemID(x) || x.name || ""));
            const merged = [...prev];
            for (const f of nextFolders) {
              const k = resolveItemID(f) || f.name || "";
              if (!k || !seen.has(k)) {
                if (k) seen.add(k);
                merged.push(f);
              }
            }
            return merged;
          });
          setFiles((prev) => {
            const seen = new Set(prev.map((x) => resolveItemID(x) || x.name || x.title || ""));
            const merged = [...prev];
            for (const f of nextFiles) {
              const k = resolveItemID(f) || f.name || f.title || "";
              if (!k || !seen.has(k)) {
                if (k) seen.add(k);
                merged.push(f);
              }
            }
            return merged;
          });
        } else {
          setFolders(nextFolders);
          setFiles(nextFiles);
        }
      })
      .catch((err: any) => {
        if (seq !== loadSeq) return;
        setLoading(false);
        setLoadingMore(false);
        setError(err?.message || "Failed to load folder");
      });
  };

  const loadMore = () => {
    const tok = nextToken();
    if (!tok || loadingMore() || loading()) return;
    load(currentFldID(), false, tok);
  };

  const reload = () => load(currentFldID(), true);

  let prevAccountIdentity = `${hostname()}:${accountTitle()}`;
  createEffect(() => {
    const identity = `${hostname()}:${accountTitle()}`;
    if (identity !== prevAccountIdentity) {
      prevAccountIdentity = identity;
      setBreadcrumbs([{ id: "", name: "Home" }]);
      setSearch("");
      setPage(1);
    }
  });

  onMount(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener("click", closeMenu);
    window.addEventListener("scroll", closeMenu, true);
    onCleanup(() => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("scroll", closeMenu, true);
    });
  });

  // Register WS listeners before issuing initial load
  createEffect(() => {
    const h = hostname();
    // Track accountTitle too so listeners re-bind cleanly if account changes
    void accountTitle();

    const createFolderHandler = (data: any) => {
      if (data.status === "error") {
        void showAlert({ title: "Create Folder Failed", message: data.message, variant: "error" });
        setLoading(false);
      } else {
        reload();
      }
    };
    ws.on(`host/${h}-createfolder`, createFolderHandler);

    const deleteHandler = (data: any) => {
      if (batchDeleting()) return;
      if (data.status === "error") {
        void showAlert({ title: "Delete Failed", message: data.message, variant: "error" });
        setLoading(false);
      } else {
        reload();
      }
    };
    ws.on(`host/${h}-deletefile`, deleteHandler);
    ws.on(`host/${h}-deletefolder`, deleteHandler);

    const copyProgressHandler = (data: any) => {
      const pct = Number(data?.percent || 0).toFixed(1);
      const speedBps =
        data?.speed !== undefined && data?.speed !== null
          ? Number(data.speed)
          : data?.speed_mbps
          ? Number(data.speed_mbps) * 1024 * 1024
          : 0;
      const formattedSpeed = formatSpeed(speedBps);
      const speed = formattedSpeed ? ` (${formattedSpeed})` : "";
      setCopyStatus({
        text: `${data?.mode === "cut" ? "Moving" : "Copying"} "${data?.file_name || "file"}" (${data?.src_hostname} → ${data?.dst_hostname}) — ${pct}%${speed}`,
        pct: Number(data?.percent || 0),
      });
    };
    const copyDoneHandler = (data: any) => {
      setCopyStatus(null);
      if (data?.status === "error") {
        setError(data.message || "Cross-host copy failed");
        showToast(`Copy failed: ${data.message || "Unknown error"}`);
      } else if (data?.status === "cancelled") {
        showToast(data?.message || "Transfer canceled");
      } else {
        if ((data?.mode === "cut" || data?.mode === "move") && !data?.warning) {
          const clip = clipboardItem();
          if (clip && clip.mode === "cut") {
            setClipboardItem(null);
          }
        }
        showToast(data?.message || "File copied successfully");
        reload();
      }
    };
    const copyFolderProgressHandler = (data: any) => {
      if (data?.task_id) setActiveFolderTaskId(String(data.task_id));
      const pct = Number(data?.percent || 0).toFixed(1);
      const done = Number(data?.completed_files || 0) + Number(data?.updated_files || 0);
      const skipped = Number(data?.skipped_files || 0);
      const deleted = Number(data?.deleted_files || 0);
      const total = Number(data?.total_files || 0);
      const phase = data?.phase ? `[${String(data.phase).toUpperCase()}] ` : "";
      const activeCount = Array.isArray(data?.active_transfers) ? data.active_transfers.length : 0;
      const curFile =
        activeCount > 1
          ? ` — ${activeCount} active transfers`
          : data?.current_file
            ? ` — ${data.current_file}`
            : "";
      const skipPart = skipped > 0 ? `, ${skipped} skipped` : "";
      const delPart = deleted > 0 ? `, ${deleted} deleted` : "";
      const speedPart = data?.speed_bps > 0 ? ` (${formatSpeed(data.speed_bps)})` : "";
      setCopyStatus({
        text: `${phase}"${data?.folder_name || "folder"}" (${done}/${total}${skipPart}${delPart}) ${pct}%${speedPart}${curFile}`,
        pct: Number(data?.percent || 0),
      });
    };
    const copyFolderDoneHandler = (data: any) => {
      if (data?.started || data?.dry_run) return;
      setCopyStatus(null);
      setActiveFolderTaskId(null);
      if (data?.status === "error") {
        setError(data.message || "Folder sync failed");
        showToast(`Folder sync failed: ${data.message || "Unknown error"}`);
      } else {
        showToast(data?.message || "Folder synced successfully");
        reload();
      }
    };
    ws.on("host/copy-progress", copyProgressHandler);
    ws.on("host/copyfile", copyDoneHandler);
    ws.on("host/copyfolder-progress", copyFolderProgressHandler);
    ws.on("host/copyfolder", copyFolderDoneHandler);

    onCleanup(() => {
      ws.off(`host/${h}-createfolder`, createFolderHandler);
      ws.off(`host/${h}-deletefile`, deleteHandler);
      ws.off(`host/${h}-deletefolder`, deleteHandler);
      ws.off("host/copy-progress", copyProgressHandler);
      ws.off("host/copyfile", copyDoneHandler);
      ws.off("host/copyfolder-progress", copyFolderProgressHandler);
      ws.off("host/copyfolder", copyFolderDoneHandler);
    });
  });

  createEffect(() => {
    const fld = currentFldID();
    void hostname();
    void accountTitle();
    load(fld);
  });

  const navigateInto = (folder: RemoteItem) => {
    const rawFid =
      folder.fld_id !== undefined && folder.fld_id !== null && folder.fld_id !== ""
        ? folder.fld_id
        : folder.id !== undefined && folder.id !== null
          ? folder.id
          : "";
    const fid = String(rawFid);
    setBreadcrumbs((prev) => [...prev, { id: fid, name: folder.name || "Folder" }]);
    setSearch("");
    setPage(1);
  };

  const navigateTo = (idx: number) => {
    setBreadcrumbs((prev) => prev.slice(0, idx + 1));
    setSearch("");
    setPage(1);
  };

  const createFolder = async () => {
    const name = await showPrompt({
      title: "Create New Folder",
      message: "Enter a name for the new remote folder:",
      placeholder: "New folder name...",
      confirmText: "Create Folder",
    });
    if (!name) return;
    setLoading(true);
    ws.send(`host/${hostname()}-createfolder`, {
      title: accountTitle(),
      parent_id: currentFldID(),
      name,
    });
  };

  const deleteItem = async (item: RemoteItem) => {
    const label = item.name || item.title || item.file_code;
    const confirmed = await showConfirm({
      title: item._type === "folder" ? "Delete Remote Folder" : "Delete Remote File",
      message: `Are you sure you want to permanently delete "${label}"?`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!confirmed) return;
    setLoading(true);
    if (item._type === "folder") {
      const fid =
        item.fld_id !== undefined && item.fld_id !== null
          ? String(item.fld_id)
          : String(item.id || item.code || "");
      ws.send(`host/${hostname()}-deletefolder`, {
        title: accountTitle(),
        folder_id: fid,
        fld_id: fid,
      });
    } else {
      const fid = item.file_code || item.filecode || item.code || item.id;
      ws.send(`host/${hostname()}-deletefile`, { title: accountTitle(), file_id: String(fid) });
    }
  };

  // Filter by search & sort (always keep folders grouped before files)
  const filteredFolders = createMemo<RemoteItem[]>(() => {
    const searchLower = search().trim().toLowerCase();
    const dirMul = sortDir() === "asc" ? 1 : -1;
    const list = folders()
      .filter((f) => !searchLower || (f.name || "").toLowerCase().includes(searchLower))
      .map((f, idx) => ({
        ...f,
        _type: "folder" as const,
        _key: "f_" + (f.fld_id ?? f.id ?? f.code ?? idx),
      }));
    list.sort((a, b) => (a.name || "").localeCompare(b.name || "") * dirMul);
    return list;
  });

  const filteredFiles = createMemo<RemoteItem[]>(() => {
    const searchLower = search().trim().toLowerCase();
    const field = sortBy();
    const dirMul = sortDir() === "asc" ? 1 : -1;
    const list = files()
      .filter(
        (f) =>
          !searchLower ||
          (f.title || f.name || f.file_code || f.filecode || "").toLowerCase().includes(searchLower)
      )
      .map((f, idx) => ({
        ...f,
        _type: "file" as const,
        _key: "fi_" + (f.file_code || f.filecode || f.code || f.id || idx),
      }));
    list.sort((a, b) => {
      if (field === "views") {
        return (parseInt(String(a.views || 0), 10) - parseInt(String(b.views || 0), 10)) * dirMul;
      }
      if (field === "size") {
        return (
          (parseInt(String(a.size || 0), 10) - parseInt(String(b.size || 0), 10)) * dirMul
        );
      }
      if (field === "uploaded") {
        return (
          String(a.uploaded ?? a.created_at ?? "").localeCompare(
            String(b.uploaded ?? b.created_at ?? "")
          ) * dirMul
        );
      }
      const nameA = a.title || a.name || a.file_code || "";
      const nameB = b.title || b.name || b.file_code || "";
      return nameA.localeCompare(nameB) * dirMul;
    });
    return list;
  });

  const allItems = createMemo(() => [...filteredFolders(), ...filteredFiles()]);
  const totalItems = createMemo(() => allItems().length);
  const totalPages = createMemo(() => Math.max(1, Math.ceil(totalItems() / pageSize())));
  const safePage = createMemo(() => Math.min(Math.max(1, page()), totalPages()));
  const startIdx = createMemo(() => (safePage() - 1) * pageSize());
  const endIdx = createMemo(() => Math.min(startIdx() + pageSize(), totalItems()));
  const pageItems = createMemo(() => allItems().slice(startIdx(), endIdx()));

  createEffect(() => {
    if (page() > totalPages()) {
      setPage(totalPages());
    }
  });

  const handleSortClick = (field: SortField) => {
    if (sortBy() === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir(field === "name" ? "asc" : "desc");
    }
    setPage(1);
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    try {
      localStorage.setItem("up_cloud_page_size", String(nextSize));
    } catch (_) {}
  };

  const toggleSelect = (key: string) => {
    setSelected((prev) => {
      const s = new Set(prev);
      if (s.has(key)) s.delete(key);
      else s.add(key);
      return s;
    });
  };

  const allPageSelected = createMemo(() => {
    const items = pageItems();
    const sel = selected();
    return items.length > 0 && items.every((i) => sel.has(i._key || ""));
  });

  const toggleAll = () => {
    const items = pageItems();
    const wasAll = allPageSelected();
    setSelected((prev) => {
      const next = new Set(prev);
      if (wasAll) {
        items.forEach((i) => next.delete(i._key || ""));
      } else {
        items.forEach((i) => next.add(i._key || ""));
      }
      return next;
    });
  };

  const deleteSelectedItems = async () => {
    const selKeys = selected();
    if (selKeys.size === 0 || batchDeleting()) return;
    const targets = allItems().filter((it) => selKeys.has(it._key || ""));
    if (targets.length === 0) return;

    const confirmed = await showConfirm({
      title: `Delete ${targets.length} Selected Item(s)`,
      message: `Are you sure you want to permanently delete ${targets.length} selected item(s) from ${hostname()}?`,
      confirmText: `Delete (${targets.length})`,
      variant: "danger",
    });
    if (!confirmed) return;

    setBatchDeleting(true);
    let deletedCount = 0;
    let failedCount = 0;
    let firstErr = "";
    try {
      for (const item of targets) {
        const route =
          item._type === "folder"
            ? `host/${hostname()}-deletefolder`
            : `host/${hostname()}-deletefile`;
        const id = resolveItemID(item);
        const payload =
          item._type === "folder"
            ? { title: accountTitle(), folder_id: id, fld_id: id }
            : { title: accountTitle(), file_id: id };
        const res = await ws.request(route, payload, 20000);
        if (res?.status === "ok") {
          deletedCount++;
        } else {
          failedCount++;
          if (!firstErr) firstErr = res?.message || "Delete failed";
        }
      }
    } finally {
      setBatchDeleting(false);
    }

    setSelected(new Set<string>());
    reload();
    if (failedCount > 0) {
      showToast(
        `Deleted ${deletedCount} item(s), ${failedCount} failed${firstErr ? ` (${firstErr})` : ""}`
      );
    } else {
      showToast(`Deleted ${deletedCount} selected item(s)`);
    }
  };

  const openContextMenuAt = (e: MouseEvent, item: RemoteItem) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ item, x: e.clientX, y: e.clientY });
  };

  const openContextMenuFromBtn = (e: MouseEvent, item: RemoteItem) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setContextMenu({ item, x: rect.left - 180, y: rect.bottom + 6 });
  };

  const handleCutItem = (item: RemoteItem) => {
    const fileId = resolveItemID(item);
    const fileName = resolveItemName(item);
    const downloadUrl = resolveItemShareURL(hostname(), item);
    setClipboardItem({
      mode: "cut",
      srcHostname: hostname(),
      srcAccountTitle: accountTitle(),
      fileId,
      fileName,
      downloadUrl,
      item,
    });
    void navigator.clipboard?.writeText(fileId);
    showToast(`Cut "${fileName}" — switch folder or host account and click Paste`);
  };

  const handleCopyItem = (item: RemoteItem) => {
    const fileId = resolveItemID(item);
    const fileName = resolveItemName(item);
    const downloadUrl = resolveItemShareURL(hostname(), item);
    const isFolder = item._type === "folder";
    setClipboardItem({
      mode: "copy",
      srcHostname: hostname(),
      srcAccountTitle: accountTitle(),
      isFolder,
      fileId,
      fileName,
      downloadUrl,
      item,
    });
    void navigator.clipboard?.writeText(downloadUrl || fileName);
    showToast(
      isFolder
        ? `Copied folder "${fileName}" — switch to target host/folder and click Paste to sync`
        : `Copied "${fileName}" — switch folder or host account and click Paste`
    );
  };

  const handlePasteItem = (clickedItem: RemoteItem | null) => {
    const clip = clipboardItem();
    if (!clip) return;
    const targetFolderID =
      clickedItem && clickedItem._type === "folder" ? resolveItemID(clickedItem) : currentFldID();
    const fileName = clip.fileName || resolveItemName(clip.item);
    const srcHost = clip.srcHostname || hostname();
    const isLocal = srcHost === "local";
    const srcHostLabel = isLocal ? "Local File" : srcHost;

    if (clip.isFolder && !isLocal) {
      setCopyStatus({
        text: `Copying folder "${fileName}" (${srcHostLabel} → ${accountTitle() || hostname()})...`,
        pct: 5,
      });
      ws.send("host/copyfolder", {
        mode: "copy",
        compare_mode: "size_mtime",
        delete_mode: "never",
        skip_existing: true,
        src_hostname: srcHost,
        src_title: clip.srcAccountTitle ?? accountTitle(),
        src_folder_id: clip.fileId || resolveItemID(clip.item),
        src_folder_name: fileName,
        dst_hostname: hostname(),
        dst_title: accountTitle(),
        dst_folder_id: targetFolderID || "",
      });
      return;
    }

    setCopyStatus({
      text: `${clip.mode === "cut" ? "Moving" : "Copying"} "${fileName}" (${srcHostLabel} → ${accountTitle() || hostname()})...`,
      pct: 5,
    });
    ws.send("host/copyfile", {
      mode: clip.mode || "copy",
      src_hostname: srcHost,
      src_title: clip.srcAccountTitle ?? (isLocal ? "Local Disk" : accountTitle()),
      file_id: clip.fileId || resolveItemID(clip.item),
      file_name: fileName,
      download_url: clip.downloadUrl || (isLocal ? "" : resolveItemShareURL(srcHost, clip.item)),
      dst_hostname: hostname(),
      dst_title: accountTitle(),
      dst_folder_id: targetFolderID || "",
    });
  };

  const handleCopyToHost = (item: RemoteItem, targetAccount: CloudAccountEntry) => {
    if (!item || !targetAccount) return;
    const fileId = resolveItemID(item);
    const fileName = resolveItemName(item);
    if (item._type === "folder") {
      setCopyStatus({
        text: `Copying folder "${fileName}" (${hostname()} → ${targetAccount.serviceName || targetAccount.hostname})...`,
        pct: 5,
      });
      ws.send("host/copyfolder", {
        mode: "copy",
        compare_mode: "size_mtime",
        delete_mode: "never",
        skip_existing: true,
        src_hostname: hostname(),
        src_title: accountTitle(),
        src_folder_id: fileId,
        src_folder_name: fileName,
        dst_hostname: targetAccount.hostname,
        dst_title: targetAccount.title || "",
        dst_folder_id: "",
      });
      return;
    }
    const downloadUrl = resolveItemShareURL(hostname(), item);
    setCopyStatus({
      text: `Copying "${fileName}" (${hostname()} → ${targetAccount.serviceName || targetAccount.hostname})...`,
      pct: 5,
    });
    ws.send("host/copyfile", {
      mode: "copy",
      src_hostname: hostname(),
      src_title: accountTitle(),
      file_id: fileId,
      file_name: fileName,
      download_url: downloadUrl,
      dst_hostname: targetAccount.hostname,
      dst_title: targetAccount.title || "",
      dst_folder_id: "",
    });
  };

  const handleDownloadToLocal = async (item: RemoteItem) => {
    if (!item || item._type === "folder") return;
    const fileId = resolveItemID(item);
    const fileName = resolveItemName(item);
    const downloadUrl = resolveItemShareURL(hostname(), item);
    showToast(`Sending "${fileName}" to Download Manager...`);
    try {
      const res = await ws.request(
        "host/download-to-local",
        {
          hostname: hostname(),
          title: accountTitle(),
          file_id: fileId,
          file_name: fileName,
          download_url: downloadUrl,
        },
        45000
      );
      if (res?.status === "ok") {
        showToast(res.message || `Queued "${fileName}" in Download Manager`);
      } else if (res?.status === "exists") {
        const overwrite = await showConfirm({
          title: "File Already Exists",
          message: `"${fileName}" already exists in your Downloads folder. Re-download and overwrite it?`,
          confirmText: "Overwrite & Download",
          variant: "warning",
        });
        if (overwrite) {
          const retryRes = await ws.request(
            "host/download-to-local",
            {
              hostname: hostname(),
              title: accountTitle(),
              file_id: fileId,
              file_name: fileName,
              download_url: downloadUrl,
              force: true,
            },
            45000
          );
          if (retryRes?.status === "ok") {
            showToast(retryRes.message || `Queued "${fileName}" in Download Manager`);
          } else {
            void showAlert({
              title: "Download Failed",
              message: retryRes?.message || "Failed to enqueue download",
              variant: "error",
            });
          }
        }
      } else {
        const errMsg = res?.message || "Failed to start download";
        void showAlert({
          title: /not supported/i.test(errMsg)
            ? "Cloud Download Not Supported"
            : "Cloud Download Failed",
          message: errMsg,
          variant: "error",
        });
      }
    } catch (err: any) {
      void showAlert({
        title: "Download Failed",
        message: err?.message || "Failed to send file to Download Manager",
        variant: "error",
      });
    }
  };

  const handleShareAction = (mode: "link" | "embed" | "id" | "open", item: RemoteItem) => {
    const url = resolveItemShareURL(hostname(), item);
    const hasHttpUrl = /^https?:\/\//i.test(url);
    const id = resolveItemID(item);
    if (mode === "link") {
      if (!hasHttpUrl) {
        showToast("No shareable link available for this item");
        return;
      }
      void navigator.clipboard?.writeText(url);
      showToast("Share link copied to clipboard");
    } else if (mode === "embed") {
      if (!hasHttpUrl) {
        showToast("No embed URL available for this item");
        return;
      }
      const embedCode = `<iframe src="${url}" width="640" height="360" frameborder="0" allowfullscreen></iframe>`;
      void navigator.clipboard?.writeText(embedCode);
      showToast("Embed HTML copied to clipboard");
    } else if (mode === "id") {
      void navigator.clipboard?.writeText(id);
      showToast(`Copied ID: ${id}`);
    } else if (mode === "open") {
      if (hasHttpUrl) {
        window.open(url, "_blank", "noopener,noreferrer");
      } else {
        setPreviewTarget(item);
      }
    }
  };

  const handleToggleFavorite = (item: RemoteItem) => {
    const favKey = `${hostname()}:${resolveItemID(item)}`;
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(favKey)) {
        next.delete(favKey);
        showToast(`Removed "${resolveItemName(item)}" from favorites`);
      } else {
        next.add(favKey);
        showToast(`Added "${resolveItemName(item)}" to favorites`);
      }
      saveFavoritesSet(next);
      return next;
    });
  };

  const handlePreviewItem = (item: RemoteItem) => {
    if (item._type === "folder") {
      navigateInto(item);
    } else {
      setPreviewTarget(item);
    }
  };

  const isContextMenuFavorite = createMemo(() => {
    const cm = contextMenu();
    if (!cm?.item) return false;
    return favorites().has(`${hostname()}:${resolveItemID(cm.item)}`);
  });

  const pageNumbers = createMemo(() => buildPageNumbers(safePage(), totalPages()));

  return (
    <div class="fm-root">
      {/* Toolbar */}
      <div class="fm-toolbar">
        <div class="fm-toolbar-left">
          <Show when={props.onBack}>
            <button class="fm-tool-btn fm-tool-btn-back" onClick={() => props.onBack?.()}>
              ← Back to Accounts
            </button>
          </Show>
          <button
            class="fm-tool-btn fm-tool-btn-primary inline-flex items-center gap-1.5"
            onClick={() => setShowUploadModal(true)}
          >
            {Icons.cloudUpload("w-3.5 h-3.5")}
            <span>Upload</span>
          </button>
          <button class="fm-tool-btn inline-flex items-center gap-1.5" onClick={() => void createFolder()}>
            {Icons.folder("w-3.5 h-3.5")}
            <span>Create Folder</span>
          </button>
          <button class="fm-tool-btn" onClick={reload}>
            <IconReload /> Reload
          </button>
          <Show when={clipboardItem()}>
            {(clip) => (
              <>
                <button
                  class="fm-tool-btn inline-flex items-center gap-1.5"
                  style="background:rgba(79,70,229,0.2);border-color:rgba(99,102,241,0.5);color:#c7d2fe;"
                  onClick={() => handlePasteItem(null)}
                  title={`Paste "${clip().fileName}" from ${
                    clip().srcHostname === "local" ? "Local File" : clip().srcHostname
                  } into this folder`}
                >
                  {Icons.copy("w-3.5 h-3.5")}
                  <span>
                    Paste "{clip().fileName}" (
                    {clip().srcHostname === "local" ? "Local File" : clip().srcHostname})
                  </span>
                </button>
                <button
                  class="fm-tool-btn inline-flex items-center"
                  style="padding:5px 8px;color:#94a3b8;"
                  onClick={() => setClipboardItem(null)}
                  title="Clear clipboard"
                >
                  {Icons.close("w-3 h-3")}
                </button>
              </>
            )}
          </Show>
        </div>
        <Show when={accountTitle()}>
          <div class="fm-account-pill">
            <span class="fm-account-dot" />
            <span class="fm-account-pill-label">Account:</span>
            <strong class="fm-account-pill-title">{accountTitle()}</strong>
          </div>
        </Show>
      </div>

      <Show when={copyStatus()}>
        {(cs) => (
          <div style="margin:8px 16px 0;padding:10px 14px;background:rgba(79,70,229,0.14);border:1px solid rgba(99,102,241,0.35);border-radius:10px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;color:#e0e7ff;">
              <span class="inline-flex items-center gap-1.5">
                {Icons.refresh("w-3.5 h-3.5 animate-spin")} <span>{cs().text}</span>
              </span>
              <div class="flex items-center gap-2 shrink-0">
                <span>{Math.round(cs().pct || 0)}%</span>
                <Show when={activeFolderTaskId()}>
                  {(tid) => (
                    <button
                      type="button"
                      onClick={() => {
                        ws.send("host/copyfolder-cancel", { task_id: tid() });
                        showToast("Canceling folder sync...");
                      }}
                      class="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[10px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </Show>
              </div>
            </div>
            <div style="height:5px;background:#1e293b;border-radius:999px;overflow:hidden;">
              <div
                style={`height:100%;width:${Math.max(4, Math.min(100, cs().pct || 5))}%;background:linear-gradient(90deg,#6366f1,#38bdf8);transition:width 0.25s ease;`}
              />
            </div>
          </div>
        )}
      </Show>

      {/* Breadcrumbs + Search */}
      <div class="fm-nav-bar">
        <div class="fm-breadcrumbs">
          <For each={breadcrumbs()}>
            {(crumb, i) => (
              <span class="fm-crumb-wrap">
                <Show when={i() > 0}>
                  <span class="fm-crumb-sep">
                    <IconChevron />
                  </span>
                </Show>
                <button
                  class={`fm-crumb ${i() === breadcrumbs().length - 1 ? "fm-crumb-active" : ""}`}
                  onClick={() => navigateTo(i())}
                >
                  <Show when={i() === 0}>
                    <IconHome />
                  </Show>
                  {crumb.name}
                </button>
              </span>
            )}
          </For>
        </div>
        <div class="fm-search-wrap">
          <IconSearch />
          <input
            class="fm-search"
            type="text"
            placeholder="Input search text"
            value={search()}
            onInput={(e) => {
              setSearch(e.currentTarget.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <Show when={selected().size > 0}>
        <div style="margin:8px 16px 0;padding:8px 14px;background:rgba(15,23,42,0.85);border:1px solid rgba(99,102,241,0.35);border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;">
          <span style="color:#c7d2fe;font-weight:700;">
            {selected().size} selected
          </span>
          <div style="display:flex;align-items:center;gap:8px;">
            <button
              type="button"
              disabled={batchDeleting()}
              onClick={() => void deleteSelectedItems()}
              class="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {Icons.trash("w-3.5 h-3.5")}
              <span>{batchDeleting() ? "Deleting..." : "Delete Selected"}</span>
            </button>
            <button
              type="button"
              disabled={batchDeleting()}
              onClick={() => setSelected(new Set<string>())}
              class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Clear
            </button>
          </div>
        </div>
      </Show>

      <Show when={error()}>
        <div class="fm-error-bar">
          <span class="inline-flex mr-1.5 text-rose-400">{Icons.alertTriangle("w-4 h-4")}</span>
          <span>{error()}</span>
          <button class="fm-error-retry" onClick={reload}>
            Retry
          </button>
        </div>
      </Show>

      {/* Table */}
      <div class="fm-table-wrap">
        <table class="fm-table">
          <thead>
            <tr>
              <th class="fm-th fm-th-check">
                <input
                  type="checkbox"
                  class="fm-checkbox"
                  checked={allPageSelected()}
                  onChange={toggleAll}
                  title="Select all items on this page"
                />
              </th>
              <th class="fm-th fm-th-name">
                <button type="button" class="fm-sort-btn" onClick={() => handleSortClick("name")}>
                  Name <IconSort />
                </button>
              </th>
              <th class="fm-th fm-th-filter" aria-label="Actions" />
              <th class="fm-th">
                <button type="button" class="fm-sort-btn" onClick={() => handleSortClick("views")}>
                  Views <IconSort />
                </button>
              </th>
              <th class="fm-th">
                <button type="button" class="fm-sort-btn" onClick={() => handleSortClick("uploaded")}>
                  Created At <IconSort />
                </button>
              </th>
              <th class="fm-th">
                <button type="button" class="fm-sort-btn" onClick={() => handleSortClick("size")}>
                  Size <IconSort />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <Show
              when={!loading()}
              fallback={<For each={[1, 2, 3, 4, 5, 6, 7]}>{() => <SkeletonRow />}</For>}
            >
              <Show
                when={allItems().length > 0 || error()}
                fallback={
                  <tr>
                    <td colSpan={6} class="fm-empty-cell">
                      <div class="fm-empty">
                        <div class="fm-empty-icon flex justify-center text-slate-600 mb-2">
                          {Icons.folderOpen("w-8 h-8")}
                        </div>
                        <p class="fm-empty-title">
                          {search().trim() ? "No items match your search" : "This folder is empty"}
                        </p>
                        <p class="fm-empty-sub">
                          {search().trim()
                            ? "Try a different search term or clear the filter"
                            : "No files or folders found here"}
                        </p>
                      </div>
                    </td>
                  </tr>
                }
              >
                <For each={pageItems()}>
                  {(item) => {
                    const itemKey = item._key || "";
                    const isFav = () => favorites().has(`${hostname()}:${resolveItemID(item)}`);
                    const isMenuOpen = () => contextMenu()?.item?._key === itemKey;
                    const isSel = () => selected().has(itemKey);

                    return (
                      <Show
                        when={item._type === "folder"}
                        fallback={
                          <tr
                            class={`fm-row ${isSel() || isMenuOpen() ? "fm-row-selected" : ""}`}
                            onContextMenu={(e) => openContextMenuAt(e, item)}
                          >
                            <td class="fm-td fm-td-check">
                              <input
                                type="checkbox"
                                class="fm-checkbox"
                                checked={isSel()}
                                onChange={() => toggleSelect(itemKey)}
                              />
                            </td>
                            <td class="fm-td fm-td-name">
                              <span class="fm-file-icon">
                                <IconFile />
                              </span>
                              <span
                                class="fm-file-name"
                                style="cursor:pointer;"
                                onClick={() => setPreviewTarget(item)}
                              >
                                {item.title || item.name || item.file_code}
                              </span>
                              <Show when={isFav()}>
                                <span
                                  class="pr-cm-fav-badge inline-flex items-center"
                                  title="Favorited"
                                >
                                  {Icons.star("w-3 h-3 text-amber-400 fill-amber-400")}
                                </span>
                              </Show>
                            </td>
                            <td class="fm-td fm-td-action" style="position: relative">
                              <button
                                class="fm-action-dots"
                                title="Right-click or click for actions"
                                onClick={(e) => openContextMenuFromBtn(e, item)}
                              >
                                ···
                              </button>
                            </td>
                            <td class="fm-td fm-meta">
                              {parseInt(String(item.views || 0), 10).toLocaleString()}
                            </td>
                            <td class="fm-td fm-meta">
                              {formatCreatedAt(item.uploaded ?? item.created_at)}
                            </td>
                            <td class="fm-td fm-meta">
                              {(() => {
                                const sz = Number(item.size || 0);
                                if (sz > 0) return formatBytes(sz);
                                const dur = Number(item.length || 0);
                                if (dur > 0) return formatDuration(dur);
                                return "—";
                              })()}
                            </td>
                          </tr>
                        }
                      >
                        <tr
                          class={`fm-row ${isSel() || isMenuOpen() ? "fm-row-selected" : ""}`}
                          onContextMenu={(e) => openContextMenuAt(e, item)}
                        >
                          <td class="fm-td fm-td-check">
                            <input
                              type="checkbox"
                              class="fm-checkbox"
                              checked={isSel()}
                              onChange={() => toggleSelect(itemKey)}
                            />
                          </td>
                          <td class="fm-td fm-td-name">
                            <button class="fm-folder-btn" onClick={() => navigateInto(item)}>
                              <span class="fm-folder-icon">
                                <IconFolder />
                              </span>
                              <span>{item.name}</span>
                              <Show when={isFav()}>
                                <span
                                  class="pr-cm-fav-badge inline-flex items-center"
                                  title="Favorited"
                                >
                                  {Icons.star("w-3 h-3 text-amber-400 fill-amber-400")}
                                </span>
                              </Show>
                            </button>
                          </td>
                          <td class="fm-td fm-td-action" style="position: relative">
                            <button
                              class="fm-action-dots"
                              title="Right-click or click for actions"
                              onClick={(e) => openContextMenuFromBtn(e, item)}
                            >
                              ···
                            </button>
                          </td>
                          <td class="fm-td fm-dash">—</td>
                          <td class="fm-td fm-dash">—</td>
                          <td class="fm-td fm-dash">—</td>
                        </tr>
                      </Show>
                    );
                  }}
                </For>
              </Show>
            </Show>
          </tbody>
        </table>

        <Show when={!loading() && (totalItems() > 0 || (hasMore() && nextToken()))}>
          <div class="fm-pagination">
            <div class="fm-page-summary">
              <Show
                when={totalItems() > 0}
                fallback={<span>0 matching items on loaded pages</span>}
              >
                Showing <strong>{startIdx() + 1}–{endIdx()}</strong> of{" "}
                <strong>{totalItems().toLocaleString()}</strong>
                <span class="fm-page-breakdown">
                  ({filteredFolders().length}{" "}
                  {filteredFolders().length === 1 ? "folder" : "folders"},{" "}
                  {filteredFiles().length} {filteredFiles().length === 1 ? "file" : "files"})
                </span>
              </Show>
            </div>

            <div class="fm-page-controls">
              <button
                type="button"
                class="fm-page-btn"
                disabled={safePage() <= 1}
                onClick={() => setPage(1)}
                title="First page"
              >
                «
              </button>
              <button
                type="button"
                class="fm-page-btn"
                disabled={safePage() <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                title="Previous page"
              >
                ‹ Prev
              </button>

              <For each={pageNumbers()}>
                {(num) => (
                  <Show
                    when={typeof num === "number"}
                    fallback={<span class="fm-page-ellipsis">{num}</span>}
                  >
                    <button
                      type="button"
                      class={`fm-page-btn ${num === safePage() ? "fm-page-btn-active" : ""}`}
                      onClick={() => setPage(num as number)}
                    >
                      {num}
                    </button>
                  </Show>
                )}
              </For>

              <button
                type="button"
                class="fm-page-btn"
                disabled={safePage() >= totalPages()}
                onClick={() => setPage((p) => Math.min(totalPages(), p + 1))}
                title="Next page"
              >
                Next ›
              </button>
              <button
                type="button"
                class="fm-page-btn"
                disabled={safePage() >= totalPages()}
                onClick={() => setPage(totalPages())}
                title="Last page"
              >
                »
              </button>
            </div>

            <div class="fm-page-size-wrap">
              <Show when={hasMore() && nextToken()}>
                <button
                  type="button"
                  class="fm-page-btn fm-page-btn-active"
                  disabled={loadingMore()}
                  onClick={loadMore}
                  title="Fetch next page from remote provider"
                >
                  {loadingMore() ? "Loading more..." : "Load More"}
                </button>
              </Show>
              <span class="fm-page-info">Per page:</span>
              <select
                class="fm-page-size-select"
                value={pageSize()}
                onChange={(e) => handlePageSizeChange(Number(e.currentTarget.value) || 25)}
              >
                <For each={[10, 25, 50, 100, 200]}>
                  {(sz) => (
                    <option value={sz} selected={pageSize() === sz}>
                      {sz}
                    </option>
                  )}
                </For>
              </select>
            </div>
          </div>
        </Show>
      </div>

      <Show when={toastMsg()}>
        <div class="pr-cm-toast">{toastMsg()}</div>
      </Show>

      <PrimeContextMenu
        menuState={contextMenu()}
        hostname={hostname()}
        accountTitle={accountTitle()}
        accounts={accounts()}
        clipboardItem={clipboardItem()}
        isFavorite={isContextMenuFavorite()}
        onClose={() => setContextMenu(null)}
        onCut={handleCutItem}
        onCopy={handleCopyItem}
        onPaste={handlePasteItem}
        onCopyToHost={handleCopyToHost}
        onSyncFolderDialog={(item) => setSyncFolderTarget(item)}
        onDownloadToLocal={(item) => void handleDownloadToLocal(item)}
        onRename={(item) => setRenameTarget(item)}
        onShareAction={handleShareAction}
        onToggleFavorite={handleToggleFavorite}
        onPreview={handlePreviewItem}
        onDelete={(item) => void deleteItem(item)}
      />

      <Show when={renameTarget()}>
        {(target) => (
          <RenameModal
            item={target()}
            hostname={hostname()}
            accountTitle={accountTitle()}
            onClose={() => setRenameTarget(null)}
            onSuccess={(newName) => {
              showToast(`Renamed to "${newName}"`);
              reload();
            }}
          />
        )}
      </Show>

      <Show when={previewTarget()}>
        {(target) => (
          <PreviewModal
            item={target()}
            hostname={hostname()}
            onClose={() => setPreviewTarget(null)}
            onCopyToast={showToast}
          />
        )}
      </Show>

      <Show when={showUploadModal()}>
        <UploadModal
          hostname={hostname()}
          accountTitle={accountTitle()}
          currentFolderID={currentFldID()}
          onClose={() => setShowUploadModal(false)}
          onComplete={reload}
        />
      </Show>

      <Show when={syncFolderTarget()}>
        {(folder) => (
          <FolderSyncModal
            srcFolder={folder()}
            srcHostname={hostname()}
            srcAccountTitle={accountTitle()}
            accounts={accounts()}
            onClose={() => setSyncFolderTarget(null)}
            onStarted={(taskId, label) => {
              if (taskId) setActiveFolderTaskId(taskId);
              setCopyStatus({ text: `Starting ${label}...`, pct: 3 });
              showToast(`Started ${label}`);
            }}
            onSaved={(msg) => {
              showToast(msg);
            }}
          />
        )}
      </Show>
    </div>
  );
}
