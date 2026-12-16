import { batch, createEffect, createMemo, createSelector, createSignal, onCleanup, onMount } from "solid-js";
import { showConfirm } from "@/lib/dialog";
import ws from "@/lib/ws";
import { resolveItemID, resolveItemName, type RemoteItem } from "../../helpers";
import type { ContextMenuState } from "../PrimeContextMenu";
import {
  buildPageNumbers,
  extractRemoteList,
  filterAndSortFiles,
  filterAndSortFolders,
  getInitialPageSize,
  mergeUniqueItems,
  savePageSize,
} from "./listUtils";
import {
  buildClipboardEntry,
  confirmDeleteRemoteItem,
  downloadRemoteFileToLocal,
  promptCreateFolder,
  runBatchDelete,
  runShareAction,
  sendCopyFileToHost,
  sendCopyFolderToHost,
  sendPasteFile,
  sendPasteFolder,
} from "./remoteActions";
import type {
  BreadcrumbEntry,
  CopyStatus,
  DoodstreamManagerProps,
  ExplorerAccountCtx,
  ShareMode,
  SortField,
} from "./types";
import { bindExplorerWsEvents } from "./wsHandlers";

function createToastController() {
  const [toastMsg, setToastMsg] = createSignal<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;
  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => setToastMsg(null), 2600);
  };
  onCleanup(() => {
    if (timer) clearTimeout(timer);
  });
  return { toastMsg, showToast };
}

function createExplorerSignals() {
  return {
    breadcrumbs: createSignal<BreadcrumbEntry[]>([{ id: "", name: "Home" }]),
    folders: createSignal<RemoteItem[]>([]),
    files: createSignal<RemoteItem[]>([]),
    page: createSignal(1),
    pageSize: createSignal<number>(getInitialPageSize()),
    sortBy: createSignal<SortField>("name"),
    sortDir: createSignal<"asc" | "desc">("asc"),
    loading: createSignal(false),
    loadingMore: createSignal(false),
    nextToken: createSignal(""),
    hasMore: createSignal(false),
    error: createSignal<string | null>(null),
    search: createSignal(""),
    selected: createSignal<Set<string>>(new Set()),
    contextMenu: createSignal<ContextMenuState | null>(null),
    renameTarget: createSignal<RemoteItem | null>(null),
    previewTarget: createSignal<RemoteItem | null>(null),
    copyStatus: createSignal<CopyStatus | null>(null),
    showUploadModal: createSignal(false),
    syncFolderTarget: createSignal<RemoteItem | null>(null),
    activeFolderTaskId: createSignal<string | null>(null),
    batchDeleting: createSignal(false),
  };
}

type ExplorerSignals = ReturnType<typeof createExplorerSignals>;

function applyRemotePageResult(sig: ExplorerSignals, data: any, appending: boolean): void {
  const parsed = extractRemoteList(data);
  sig.nextToken[1](parsed.nextToken);
  sig.hasMore[1](parsed.hasMore);
  if (!appending) {
    sig.folders[1](parsed.folders);
    sig.files[1](parsed.files);
    return;
  }
  sig.folders[1]((prev) => mergeUniqueItems(prev, parsed.folders, (x) => x.name || ""));
  sig.files[1]((prev) => mergeUniqueItems(prev, parsed.files, (x) => x.name || x.title || ""));
}

function setLoadingFlags(sig: ExplorerSignals, appending: boolean): void {
  if (appending) {
    sig.loadingMore[1](true);
  } else {
    batch(() => {
      sig.loading[1](true);
      sig.loadingMore[1](false);
      sig.nextToken[1]("");
      sig.hasMore[1](false);
      sig.selected[1](new Set<string>());
    });
  }
  sig.error[1](null);
}

function createRemoteLoader(sig: ExplorerSignals, getAccountCtx: () => ExplorerAccountCtx) {
  let loadSeq = 0;
  const load = (fldID: string, noCache = false, pageToken = "") => {
    const seq = ++loadSeq;
    const tok = (pageToken || "").trim();
    const appending = Boolean(tok);
    setLoadingFlags(sig, appending);
    const { hostname, accountTitle } = getAccountCtx();
    const cleanID = fldID !== undefined && fldID !== null ? String(fldID) : "";
    const payload = { title: accountTitle, fld_id: cleanID, folder_id: cleanID, page_token: tok, no_cache: noCache };
    void ws.request(`host/${hostname}-files`, payload, 30000).then((data: any) => {
      if (seq !== loadSeq) return;
      sig.loading[1](false);
      sig.loadingMore[1](false);
      if (!data || data.status === "error") sig.error[1](data?.message || "Failed to load folder");
      else applyRemotePageResult(sig, data, appending);
    }).catch((err: any) => {
      if (seq !== loadSeq) return;
      sig.loading[1](false);
      sig.loadingMore[1](false);
      sig.error[1](err?.message || "Failed to load folder");
    });
  };
  return { load };
}

function createDerivedViews(sig: ExplorerSignals) {
  const filteredFolders = createMemo(() => filterAndSortFolders(sig.folders[0](), sig.search[0](), sig.sortDir[0]()));
  const filteredFiles = createMemo(() =>
    filterAndSortFiles(sig.files[0](), sig.search[0](), sig.sortBy[0](), sig.sortDir[0]())
  );
  const allItems = createMemo(() => [...filteredFolders(), ...filteredFiles()]);
  const totalItems = createMemo(() => allItems().length);
  const totalPages = createMemo(() => Math.max(1, Math.ceil(totalItems() / sig.pageSize[0]())));
  const safePage = createMemo(() => Math.min(Math.max(1, sig.page[0]()), totalPages()));
  const startIdx = createMemo(() => (safePage() - 1) * sig.pageSize[0]());
  const endIdx = createMemo(() => Math.min(startIdx() + sig.pageSize[0](), totalItems()));
  const pageItems = createMemo(() => allItems().slice(startIdx(), endIdx()));
  const pageNumbers = createMemo(() => buildPageNumbers(safePage(), totalPages()));
  createEffect(() => {
    if (sig.page[0]() > totalPages()) sig.page[1](totalPages());
  });
  return { filteredFolders, filteredFiles, allItems, totalItems, totalPages, safePage, startIdx, endIdx, pageItems, pageNumbers };
}

type DerivedViews = ReturnType<typeof createDerivedViews>;

function createSelectionHelpers(sig: ExplorerSignals, views: DerivedViews) {
  const isItemSelected = createSelector<Set<string>, string>(sig.selected[0], (k, s) => s.has(k));
  const isItemMenuOpen = createSelector<string, string>(() => sig.contextMenu[0]()?.item?._key || "");
  const allPageSelected = createMemo(() => {
    const items = views.pageItems();
    const sel = sig.selected[0]();
    return items.length > 0 && items.every((i) => sel.has(i._key || ""));
  });
  const toggleSelect = (key: string) => {
    sig.selected[1]((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const toggleAll = () => {
    const items = views.pageItems();
    const wasAll = allPageSelected();
    sig.selected[1]((prev) => {
      const next = new Set(prev);
      items.forEach((i) => (wasAll ? next.delete(i._key || "") : next.add(i._key || "")));
      return next;
    });
  };
  return { isItemSelected, isItemMenuOpen, allPageSelected, toggleSelect, toggleAll };
}

function createSortAndPageHandlers(sig: ExplorerSignals) {
  const handleSortClick = (field: SortField) => {
    if (sig.sortBy[0]() === field) sig.sortDir[1]((d) => (d === "asc" ? "desc" : "asc"));
    else batch(() => { sig.sortBy[1](field); sig.sortDir[1](field === "name" ? "asc" : "desc"); });
    sig.page[1](1);
  };
  const handlePageSizeChange = (nextSize: number) => {
    batch(() => { sig.pageSize[1](nextSize); sig.page[1](1); });
    savePageSize(nextSize);
  };
  return { handleSortClick, handlePageSizeChange };
}

function createNavHandlers(sig: ExplorerSignals, load: (f: string, n?: boolean, t?: string) => void, fldID: () => string) {
  const reload = () => load(fldID(), true);
  const loadMore = () => {
    const tok = sig.nextToken[0]();
    if (tok && !sig.loadingMore[0]() && !sig.loading[0]()) load(fldID(), false, tok);
  };
  const navigateInto = (folder: RemoteItem) => {
    const fid = folder.fld_id ? String(folder.fld_id) : String(folder.id ?? "");
    batch(() => { sig.breadcrumbs[1]((p) => [...p, { id: fid, name: folder.name || "Folder" }]); sig.search[1](""); sig.page[1](1); });
  };
  const navigateTo = (idx: number) => {
    batch(() => { sig.breadcrumbs[1]((p) => p.slice(0, idx + 1)); sig.search[1](""); sig.page[1](1); });
  };
  return { reload, loadMore, navigateInto, navigateTo, ...createSortAndPageHandlers(sig) };
}

function createClipboardHandlers(
  props: DoodstreamManagerProps,
  sig: ExplorerSignals,
  ctx: () => ExplorerAccountCtx,
  showToast: (m: string) => void
) {
  const setClip = (item: any) => props.setClipboardItem?.(item);
  const handleCutItem = (item: RemoteItem) => {
    const res = buildClipboardEntry(ctx(), item, "cut");
    setClip(res.clip);
    void navigator.clipboard?.writeText(res.clipText);
    showToast(res.toast);
  };
  const handleCopyItem = (item: RemoteItem) => {
    const res = buildClipboardEntry(ctx(), item, "copy");
    setClip(res.clip);
    void navigator.clipboard?.writeText(res.clipText);
    showToast(res.toast);
  };
  const handlePasteItem = (clicked: RemoteItem | null) => {
    const clip = props.clipboardItem ?? null;
    if (!clip) return;
    const isFolder = Boolean(clicked && clicked._type === "folder");
    const fldID = isFolder ? resolveItemID(clicked) : ctx().currentFldID;
    const fldName = isFolder ? resolveItemName(clicked) : ctx().currentFldName;
    const fn = clip.isFolder && clip.srcHostname !== "local" ? sendPasteFolder : sendPasteFile;
    sig.copyStatus[1](fn(ctx(), clip, fldID, fldName));
  };
  return { handleCutItem, handleCopyItem, handlePasteItem };
}

async function executeBatchDelete(
  sig: ExplorerSignals,
  views: DerivedViews,
  ctx: ExplorerAccountCtx,
  reload: () => void,
  showToast: (m: string) => void
): Promise<void> {
  const sel = sig.selected[0]();
  const targets = views.allItems().filter((it) => sel.has(it._key || ""));
  if (sel.size === 0 || sig.batchDeleting[0]() || targets.length === 0) return;
  const ok = await showConfirm({
    title: `Delete ${targets.length} Selected Item(s)`,
    message: `Are you sure you want to permanently delete ${targets.length} selected item(s) from ${ctx.hostname}?`,
    confirmText: `Delete (${targets.length})`,
    variant: "danger",
  });
  if (!ok) return;
  sig.batchDeleting[1](true);
  try {
    const { deletedCount, failedCount, firstErr } = await runBatchDelete(ctx, targets);
    sig.selected[1](new Set<string>());
    reload();
    const errSuffix = firstErr ? ` (${firstErr})` : "";
    showToast(failedCount > 0 ? `Deleted ${deletedCount} item(s), ${failedCount} failed${errSuffix}` : `Deleted ${deletedCount} selected item(s)`);
  } finally {
    sig.batchDeleting[1](false);
  }
}

function bindMenuDismissListeners(setContextMenu: ExplorerSignals["contextMenu"][1]): void {
  onMount(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener("click", closeMenu);
    window.addEventListener("scroll", closeMenu, true);
    onCleanup(() => { window.removeEventListener("click", closeMenu); window.removeEventListener("scroll", closeMenu, true); });
  });
}

function bindWsEventEffect(
  props: DoodstreamManagerProps,
  sig: ExplorerSignals,
  reload: () => void,
  showToast: (m: string) => void
): void {
  createEffect(() => {
    void (props.accountTitle || "");
    onCleanup(bindExplorerWsEvents({
      hostname: props.hostname || "doodstream",
      batchDeleting: sig.batchDeleting[0],
      getClipboard: () => props.clipboardItem ?? null,
      clearClipboard: () => props.setClipboardItem?.(null),
      setCopyStatus: sig.copyStatus[1],
      setActiveFolderTaskId: sig.activeFolderTaskId[1],
      setLoading: sig.loading[1],
      setError: sig.error[1],
      showToast,
      reload,
    }));
  });
}

function bindFolderLoadEffect(sig: ExplorerSignals, ctx: () => ExplorerAccountCtx, load: (fld: string) => void): void {
  let prevId = `${ctx().hostname}:${ctx().accountTitle}`;
  createEffect(() => {
    const id = `${ctx().hostname}:${ctx().accountTitle}`;
    const fld = ctx().currentFldID;
    if (id !== prevId) {
      prevId = id;
      batch(() => { sig.breadcrumbs[1]([{ id: "", name: "Home" }]); sig.search[1](""); sig.page[1](1); });
      if (fld !== "") return;
    }
    load(fld);
  });
}

function setupExplorerEffects(
  props: DoodstreamManagerProps,
  sig: ExplorerSignals,
  ctx: () => ExplorerAccountCtx,
  load: (fld: string) => void,
  reload: () => void,
  showToast: (m: string) => void
): void {
  bindMenuDismissListeners(sig.contextMenu[1]);
  bindWsEventEffect(props, sig, reload, showToast);
  bindFolderLoadEffect(sig, ctx, load);
}

function createActionHandlers(
  sig: ExplorerSignals,
  views: DerivedViews,
  accountCtx: () => ExplorerAccountCtx,
  nav: ReturnType<typeof createNavHandlers>,
  showToast: (m: string) => void
) {
  return {
    createFolder: () => void promptCreateFolder(accountCtx(), sig.loading[1]),
    deleteItem: (item: RemoteItem) => void confirmDeleteRemoteItem(accountCtx(), item, sig.loading[1]),
    deleteSelectedItems: () => void executeBatchDelete(sig, views, accountCtx(), nav.reload, showToast),
    handleCopyToHost: (item: RemoteItem, target: any) =>
      sig.copyStatus[1]((item._type === "folder" ? sendCopyFolderToHost : sendCopyFileToHost)(accountCtx(), item, target)),
    handleDownloadToLocal: (item: RemoteItem) => void downloadRemoteFileToLocal(accountCtx(), item, showToast),
    handleShareAction: (mode: ShareMode, item: RemoteItem) => runShareAction(accountCtx().hostname, mode, item, showToast, sig.previewTarget[1]),
    handlePreviewItem: (item: RemoteItem) => (item._type === "folder" ? nav.navigateInto(item) : sig.previewTarget[1](item)),
    openContextMenuAt: (e: MouseEvent, item: RemoteItem) => { e.preventDefault(); e.stopPropagation(); sig.contextMenu[1]({ item, x: e.clientX, y: e.clientY }); },
    openContextMenuFromBtn: (e: MouseEvent, item: RemoteItem) => {
      e.preventDefault(); e.stopPropagation();
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      sig.contextMenu[1]({ item, x: r.left - 180, y: r.bottom + 6 });
    },
  };
}

function createAccountCtxMemo(props: DoodstreamManagerProps, currentFldID: () => string, sig: ExplorerSignals) {
  const currentFldName = createMemo(() => {
    const name = sig.breadcrumbs[0]().at(-1)?.name;
    return name && name !== "Home" ? name : "Root";
  });
  return createMemo<ExplorerAccountCtx>(() => ({
    hostname: props.hostname || "doodstream",
    accountTitle: props.accountTitle || "",
    currentFldID: currentFldID(),
    currentFldName: currentFldName(),
  }));
}

export function useExplorerState(props: DoodstreamManagerProps) {
  const sig = createExplorerSignals();
  const { toastMsg, showToast } = createToastController();
  const currentFldID = createMemo(() => String(sig.breadcrumbs[0]().at(-1)?.id ?? ""));
  const accountCtx = createAccountCtxMemo(props, currentFldID, sig);
  const { load } = createRemoteLoader(sig, accountCtx);
  const views = createDerivedViews(sig);
  const sel = createSelectionHelpers(sig, views);
  const nav = createNavHandlers(sig, load, currentFldID);
  const clip = createClipboardHandlers(props, sig, accountCtx, showToast);
  setupExplorerEffects(props, sig, accountCtx, load, nav.reload, showToast);
  return { props, sig, views, sel, nav, clip, toastMsg, showToast, accountCtx, currentFldID, ...createActionHandlers(sig, views, accountCtx, nav, showToast) };
}

export type ExplorerController = ReturnType<typeof useExplorerState>;
