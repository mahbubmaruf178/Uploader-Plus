import { For, Show, createEffect, createMemo, createSignal, onCleanup, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import { getFileFormatIcon, formatBytes, joinPath } from "../helpers";
import { fileStore, actions, type LocalFileEntry } from "../signals";
import { setSharedClipboard } from "@/page/video-file-manager/signals";

export default function ContextMenu(): JSX.Element {
  let menuRef: HTMLDivElement | undefined;
  let uploadTriggerRef: HTMLButtonElement | undefined;
  let submenuRef: HTMLDivElement | undefined;
  let closeSubTimer: ReturnType<typeof setTimeout> | null = null;

  const [pos, setPos] = createSignal({ left: 0, top: 0 });
  const [subPos, setSubPos] = createSignal({ left: 0, top: 0 });
  const [uploadSubOpen, setUploadSubOpen] = createSignal(false);
  const [expandedHost, setExpandedHost] = createSignal<string | null>(null);

  const menu = () => fileStore.menu.value;

  const cancelSubClose = () => {
    if (closeSubTimer) {
      clearTimeout(closeSubTimer);
      closeSubTimer = null;
    }
  };

  const scheduleSubClose = () => {
    cancelSubClose();
    closeSubTimer = setTimeout(() => {
      setUploadSubOpen(false);
      setExpandedHost(null);
    }, 150);
  };

  const updateSubmenuPos = () => {
    const trigger = uploadTriggerRef;
    const parent = menuRef;
    if (!trigger && !parent) return;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
    const vh = typeof window !== "undefined" ? window.innerHeight : 768;
    const pRect = parent?.getBoundingClientRect();
    const tRect = trigger?.getBoundingClientRect() ?? pRect;
    if (!tRect) return;

    const subW = submenuRef ? submenuRef.offsetWidth : 256;
    const subH = submenuRef ? submenuRef.offsetHeight : 320;
    const rightEdge = pRect ? pRect.right : tRect.right;
    const leftEdge = pRect ? pRect.left : tRect.left;

    // Prefer opening to the right; flip to the left if it would overflow viewport
    let nextLeft = rightEdge + 6;
    if (nextLeft + subW > vw - 10) {
      const flippedLeft = leftEdge - subW - 6;
      nextLeft = flippedLeft >= 10 ? flippedLeft : Math.max(10, vw - subW - 10);
    }
    const nextTop = Math.max(10, Math.min(tRect.top - 6, vh - subH - 12));
    setSubPos({ left: nextLeft, top: nextTop });
  };

  const openUploadSubmenu = () => {
    cancelSubClose();
    setUploadSubOpen(true);
    queueMicrotask(updateSubmenuPos);
  };

  createEffect(() => {
    void menu().open;
    void menu().item?.name;
    cancelSubClose();
    setUploadSubOpen(false);
    setExpandedHost(null);
  });

  onCleanup(() => {
    cancelSubClose();
  });

  createEffect(() => {
    if (!menu().open) return;
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest?.(".context-menu")) actions.closeMenu();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") actions.closeMenu();
    };
    document.addEventListener("click", handleClick);
    document.addEventListener("keydown", handleKey);
    onCleanup(() => {
      document.removeEventListener("click", handleClick);
      document.removeEventListener("keydown", handleKey);
    });
  });

  createEffect(() => {
    const m = menu();
    if (!m.open || !m.item) return;

    const updatePos = () => {
      const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
      const vh = typeof window !== "undefined" ? window.innerHeight : 768;
      const el = menuRef;
      const rectW = el ? el.offsetWidth : 260;
      const rectH = el ? el.offsetHeight : 340;
      const nextLeft = Math.max(10, Math.min(m.x, vw - rectW - 12));
      const nextTop = Math.max(10, Math.min(m.y, vh - rectH - 12));
      setPos({ left: nextLeft, top: nextTop });
    };

    updatePos();
    queueMicrotask(updatePos);
  });

  createEffect(() => {
    if (!uploadSubOpen()) return;
    void expandedHost();
    void fileStore.configuredProviders.value.length;
    void pos();
    updateSubmenuPos();
    queueMicrotask(updateSubmenuPos);
  });

  const totalConfiguredAccounts = createMemo(() =>
    fileStore.configuredProviders.value.reduce((sum, p) => sum + p.accounts.length, 0)
  );

  return (
    <Show when={menu().open && menu().item ? menu().item : null}>
      {(itemAcc) => {
        const item = (): LocalFileEntry => itemAcc();
        const ext = () =>
          item().type === "folder"
            ? "FOLDER"
            : (item().name.split(".").pop() || "FILE").toLowerCase();

        const doRename = () => {
          const it = item();
          actions.closeMenu();
          actions.openModal("rename", it);
        };

        const doDelete = () => {
          const it = item();
          actions.closeMenu();
          actions.openModal("delete", it);
        };

        const doDownload = () => {
          const it = item();
          actions.closeMenu();
          actions.downloadItem(it);
        };

        const doCopyToCloud = () => {
          const it = item();
          actions.closeMenu();
          const fullPath = it.path || joinPath(fileStore.currentPath.value, it.name);
          setSharedClipboard({
            mode: "copy",
            srcHostname: "local",
            srcAccountTitle: "Local Disk",
            fileId: fullPath,
            fileName: it.name,
            fileSize: it.size,
            item: it,
          });
          actions.showToast(
            `Copied "${it.name}" — Open Cloud Files and click Paste into any folder!`,
            "success"
          );
        };

        const doCutToCloud = () => {
          const it = item();
          actions.closeMenu();
          const fullPath = it.path || joinPath(fileStore.currentPath.value, it.name);
          setSharedClipboard({
            mode: "cut",
            srcHostname: "local",
            srcAccountTitle: "Local Disk",
            fileId: fullPath,
            fileName: it.name,
            fileSize: it.size,
            item: it,
          });
          actions.showToast(
            `Cut "${it.name}" — Open Cloud Files and click Paste into any folder!`,
            "success"
          );
        };

        return (
          <>
          <div
            ref={menuRef}
            class="context-menu fixed z-50 bg-[#0D1424]/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl overflow-y-auto max-h-[82dvh] scrollbar-thin w-64 max-w-[92vw] py-1.5 animate-fadeIn origin-top-left ring-1 ring-white/5 select-none"
            style={`top:${pos().top}px;left:${pos().left}px;`}
          >
            {/* Item Header */}
            <div class="px-3.5 py-2.5 bg-slate-900/70 border-b border-slate-800/90 flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-lg bg-slate-800/90 border border-slate-700/70 flex items-center justify-center shrink-0">
                {item().type === "folder"
                  ? Icons.folderOpen("w-4 h-4 text-amber-400")
                  : getFileFormatIcon(ext(), "w-4 h-4")}
              </div>
              <div class="min-w-0 flex-1">
                <div class="text-slate-100 text-xs font-bold truncate" title={item().name}>
                  {item().name}
                </div>
                <div class="flex items-center gap-1.5 mt-0.5">
                  <span class="text-[9px] font-mono font-bold uppercase px-1.5 py-0.2 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                    {ext()}
                  </span>
                  <Show when={item().type !== "folder"}>
                    <span class="text-slate-400 text-[10px] font-mono">
                      {formatBytes(item().size)}
                    </span>
                  </Show>
                </div>
              </div>
            </div>

            {/* Upload to Host Submenu Trigger (For Files Only) */}
            <Show when={item().type !== "folder"}>
              <div class="p-1.5">
                <button
                  ref={uploadTriggerRef}
                  type="button"
                  onMouseEnter={openUploadSubmenu}
                  onMouseLeave={scheduleSubClose}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (uploadSubOpen()) {
                      cancelSubClose();
                      setUploadSubOpen(false);
                    } else {
                      openUploadSubmenu();
                    }
                  }}
                  aria-haspopup="menu"
                  aria-expanded={uploadSubOpen()}
                  class={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    uploadSubOpen()
                      ? "bg-indigo-500/20 text-white"
                      : "text-emerald-300 hover:bg-indigo-500/15 hover:text-white"
                  }`}
                >
                  <span class="flex items-center gap-2.5 min-w-0">
                    <span class="inline-flex shrink-0">
                      {Icons.cloudUpload("w-3.5 h-3.5 text-emerald-400")}
                    </span>
                    <span class="truncate">Upload to Host</span>
                  </span>
                  <span class="flex items-center gap-1.5 shrink-0">
                    <span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {fileStore.configuredProviders.value.length}
                    </span>
                    <svg
                      class="w-3.5 h-3.5 text-slate-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M9 5l7 7-7 7"
                      />
                    </svg>
                  </span>
                </button>
              </div>
              <div class="border-t border-slate-800/90 my-1 mx-2" />
            </Show>

            {/* Copy / Cut to Cloud Host (For Files Only) */}
            <Show when={item().type !== "folder"}>
              <div class="p-1.5 space-y-0.5">
                <button
                  class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold text-indigo-300 hover:bg-indigo-500/20 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                  onClick={doCopyToCloud}
                >
                  <span class="flex items-center gap-2.5">
                    <span class="inline-flex">{Icons.copy("w-3.5 h-3.5 text-indigo-400")}</span>
                    <span>Copy to Cloud Host</span>
                  </span>
                  <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                    Paste in Cloud
                  </span>
                </button>
                <button
                  class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                  onClick={doCutToCloud}
                >
                  <span class="flex items-center gap-2.5">
                    <span class="inline-flex">{Icons.scissors("w-3.5 h-3.5 text-amber-400")}</span>
                    <span>Cut (Move to Cloud Host)</span>
                  </span>
                </button>
              </div>
              <div class="border-t border-slate-800/90 my-1 mx-2" />
            </Show>

            {/* File / Folder Operations */}
            <div class="p-1.5 space-y-0.5">
              <Show when={item().type !== "folder"}>
                <button
                  class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-indigo-300 hover:bg-indigo-500/15 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                  onClick={() => {
                    const it = item();
                    const isAlreadyOpen = fileStore.selectedFile.value?.name === it.name;
                    fileStore.selectedFile.value = isAlreadyOpen ? null : it;
                    actions.closeMenu();
                  }}
                >
                  <span class="flex items-center gap-2.5">
                    <svg
                      class="w-3.5 h-3.5 text-indigo-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                    <span>
                      {fileStore.selectedFile.value?.name === item().name
                        ? "Hide Details"
                        : "Show Details"}
                    </span>
                  </span>
                  <span class="text-[10px] font-mono text-indigo-400/70">Info</span>
                </button>
              </Show>

              <Show when={item().type !== "folder"}>
                <button
                  class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                  onClick={doDownload}
                >
                  <span class="flex items-center gap-2.5">
                    <svg
                      class="w-3.5 h-3.5 text-indigo-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                      />
                    </svg>
                    <span>Download File</span>
                  </span>
                </button>
              </Show>

              <button
                class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                onClick={doRename}
              >
                <span class="flex items-center gap-2.5">
                  <svg
                    class="w-3.5 h-3.5 text-indigo-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                    />
                  </svg>
                  <span>Rename</span>
                </span>
                <span class="text-[10px] font-mono text-slate-500">F2</span>
              </button>

              <button
                class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors flex items-center justify-between gap-2.5 cursor-pointer"
                onClick={doDelete}
              >
                <span class="flex items-center gap-2.5">
                  <svg
                    class="w-3.5 h-3.5 text-rose-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                  <span>Delete</span>
                </span>
                <span class="text-[10px] font-mono text-rose-400/60">Del</span>
              </button>
            </div>

            <div class="border-t border-slate-800/90 my-1 mx-2" />

            {/* Directory Actions */}
            <div class="p-1.5 space-y-0.5">
              <button
                class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center gap-2.5 cursor-pointer"
                onClick={() => {
                  actions.closeMenu();
                  actions.openModal("newFolder");
                }}
              >
                <svg
                  class="w-3.5 h-3.5 text-emerald-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                  />
                </svg>
                <span>New Folder</span>
              </button>
              <button
                class="w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors flex items-center gap-2.5 cursor-pointer"
                onClick={() => {
                  void actions.fetchList();
                  void actions.fetchHostConfigs();
                  actions.closeMenu();
                }}
              >
                <svg
                  class="w-3.5 h-3.5 text-slate-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Child Submenu: Upload to Host */}
          <Show when={item().type !== "folder" && uploadSubOpen()}>
            <div
              ref={submenuRef}
              onMouseEnter={cancelSubClose}
              onMouseLeave={scheduleSubClose}
              class="context-menu fixed z-[60] bg-[#0D1424]/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl overflow-y-auto max-h-[75dvh] scrollbar-thin w-64 max-w-[90vw] p-1.5 animate-fadeIn ring-1 ring-white/5 select-none"
              style={`top:${subPos().top}px;left:${subPos().left}px;`}
              role="menu"
            >
              <div class="px-2.5 py-1.5 flex items-center justify-between border-b border-slate-800/80 mb-1">
                <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  Upload to Host
                </span>
                <span class="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {fileStore.configuredProviders.value.length} active
                </span>
              </div>

              <Show
                when={fileStore.configuredProviders.value.length > 0}
                fallback={
                  <div class="px-2.5 py-2.5 rounded-xl bg-slate-900/60 border border-dashed border-slate-800 text-center space-y-1.5 my-1">
                    <p class="text-[11px] text-slate-400">No host accounts configured yet</p>
                    <A
                      href="/host"
                      onClick={() => actions.closeMenu()}
                      class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      {Icons.settings("w-3.5 h-3.5")}
                      <span>Configure Hosts</span>
                    </A>
                  </div>
                }
              >
                <div class="space-y-0.5">
                  <For each={fileStore.configuredProviders.value}>
                    {(provider) => {
                      const hasMultiple = () => provider.accounts.length > 1;
                      const isExpanded = () => expandedHost() === provider.id;
                      const singleAccTitle = () => provider.accounts[0]?.title || "";

                      return (
                        <div class="rounded-xl overflow-hidden">
                          <div class="flex items-center">
                            <button
                              type="button"
                              class={`flex-1 text-left px-2.5 py-2 rounded-lg text-xs font-semibold ${provider.colorClass} transition-colors flex items-center justify-between gap-2 min-w-0 cursor-pointer`}
                              onClick={() => {
                                const it = item();
                                actions.closeMenu();
                                actions.openHostUpload(it, provider.id, singleAccTitle());
                              }}
                            >
                              <span class="flex items-center gap-2 min-w-0">
                                <span class="inline-flex shrink-0">
                                  {typeof provider.icon === "function"
                                    ? provider.icon("w-3.5 h-3.5")
                                    : provider.icon}
                                </span>
                                <span class="truncate">{provider.label}</span>
                              </span>
                              <Show when={!hasMultiple() && singleAccTitle()}>
                                <span
                                  class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900/80 text-slate-400 border border-slate-800 truncate max-w-[85px]"
                                  title={singleAccTitle()}
                                >
                                  {singleAccTitle()}
                                </span>
                              </Show>
                            </button>

                            <Show when={hasMultiple()}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedHost(isExpanded() ? null : provider.id);
                                }}
                                title="Choose specific account"
                                class="px-2 py-1.5 mr-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-[10px] font-mono font-bold text-indigo-300 border border-slate-800 flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                              >
                                <span>{provider.accounts.length}</span>
                                <svg
                                  class={`w-2.5 h-2.5 transition-transform ${
                                    isExpanded() ? "rotate-180" : ""
                                  }`}
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                >
                                  <path
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="M19 9l-7 7-7-7"
                                  />
                                </svg>
                              </button>
                            </Show>
                          </div>

                          <Show when={hasMultiple() && isExpanded()}>
                            <div class="ml-5 mr-1 my-1 pl-2 border-l-2 border-indigo-500/30 space-y-0.5">
                              <For each={provider.accounts}>
                                {(acc) => (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const it = item();
                                      actions.closeMenu();
                                      actions.openHostUpload(it, provider.id, acc.title);
                                    }}
                                    class="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 hover:bg-indigo-500/15 hover:text-white flex items-center justify-between gap-2 transition-colors cursor-pointer"
                                  >
                                    <span class="truncate inline-flex items-center gap-1">
                                      {Icons.key("w-3 h-3 text-amber-400")}
                                      <span>{acc.title}</span>
                                    </span>
                                    <span class="text-[9px] text-indigo-400 font-bold shrink-0">
                                      Upload →
                                    </span>
                                  </button>
                                )}
                              </For>
                            </div>
                          </Show>
                        </div>
                      );
                    }}
                  </For>

                  <Show when={fileStore.configuredProviders.value.length > 1}>
                    <button
                      type="button"
                      class="w-full text-left px-2.5 py-2 mt-1 rounded-xl text-xs text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 transition-colors flex items-center justify-between gap-2 font-bold cursor-pointer"
                      onClick={() => {
                        const it = item();
                        actions.closeMenu();
                        actions.openHostUpload(it, "all");
                      }}
                    >
                      <span class="flex items-center gap-2">
                        <span class="inline-flex">{Icons.cloudUpload("w-3.5 h-3.5")}</span>
                        <span>Upload to All Configured</span>
                      </span>
                      <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-500/30">
                        {totalConfiguredAccounts()} acc
                      </span>
                    </button>
                  </Show>
                </div>
              </Show>
            </div>
          </Show>
          </>
        );
      }}
    </Show>
  );
}
