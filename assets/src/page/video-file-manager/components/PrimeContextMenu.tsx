import { For, Show, createEffect, createMemo, createSignal, onCleanup, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  IconCut,
  IconCopy,
  IconPaste,
  IconRename,
  IconShare,
  IconBookmark,
  IconPreview,
  IconTrash,
  IconExternal,
  IconCode,
  IconHash,
  IconChevron,
} from "../icons";
import {
  canDownloadToLocal,
  canSyncFromSource,
  resolveItemShareURL,
  type RemoteItem,
} from "../helpers";
import type { ClipboardItem, CloudAccountEntry } from "../signals";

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
  isFavorite: boolean;
  onClose: () => void;
  onCut: (item: RemoteItem) => void;
  onCopy: (item: RemoteItem) => void;
  onPaste: (item: RemoteItem | null) => void;
  onCopyToHost?: (item: RemoteItem, targetAccount: CloudAccountEntry) => void;
  onSyncFolderDialog?: (item: RemoteItem) => void;
  onDownloadToLocal?: (item: RemoteItem) => void;
  onRename: (item: RemoteItem) => void;
  onShareAction: (mode: "link" | "embed" | "id" | "open", item: RemoteItem) => void;
  onToggleFavorite: (item: RemoteItem) => void;
  onPreview: (item: RemoteItem) => void;
  onDelete: (item: RemoteItem) => void;
}

interface MenuSeparator {
  kind: "separator";
}

interface MenuAction {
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

type MenuEntry = MenuSeparator | MenuAction;

export default function PrimeContextMenu(props: PrimeContextMenuProps): JSX.Element {
  let menuRef: HTMLDivElement | undefined;
  const [focusIdx, setFocusIdx] = createSignal(-1);
  const [activeSubmenu, setActiveSubmenu] = createSignal<"share" | "copy_to_host" | null>(null);

  const item = createMemo(() => props.menuState?.item || null);
  const x = () => props.menuState?.x ?? 0;
  const y = () => props.menuState?.y ?? 0;

  const otherAccounts = createMemo(() =>
    (props.accounts || []).filter(
      (a) => !(a.hostname === props.hostname && (a.title || "") === (props.accountTitle || ""))
    )
  );

  const actions = createMemo<MenuEntry[]>(() => {
    const it = item();
    if (!it) return [];
    const clip = props.clipboardItem;
    const isFav = props.isFavorite;
    const others = otherAccounts();
    const canSyncSrc = canSyncFromSource(props.hostname);
    const canDlLocal = canDownloadToLocal(props.hostname);
    const isTelegram = (props.hostname || "").toLowerCase().trim() === "telegram";

    const list: MenuEntry[] = [
      {
        kind: "action",
        id: "cut",
        label: "Cut",
        icon: () => <IconCut />,
        disabled: it._type === "folder",
        run: () => {
          props.onCut(it);
          props.onClose();
        },
      },
    ];

    if (it._type !== "folder" || canSyncSrc) {
      list.push({
        kind: "action",
        id: "copy",
        label: it._type === "folder" ? "Copy Folder (Sync)" : "Copy",
        icon: () => <IconCopy />,
        disabled: false,
        run: () => {
          props.onCopy(it);
          props.onClose();
        },
      });
    }

    list.push({
      kind: "action",
      id: "paste",
      label: clip
        ? `Paste (${clip.mode === "cut" ? "Move" : "Copy"} from ${
            clip.srcHostname === "local" ? "Local File" : clip.srcHostname || props.hostname
          })`
        : "Paste",
      icon: () => <IconPaste />,
      disabled: !clip,
      run: () => {
        if (clip) {
          props.onPaste(it);
          props.onClose();
        }
      },
    });

    if (it._type === "folder" && canSyncSrc && props.onSyncFolderDialog) {
      list.push({
        kind: "action",
        id: "sync_folder_dialog",
        label: "Sync Folder (Options)...",
        icon: () => Icons.refresh("w-3.5 h-3.5"),
        disabled: false,
        run: () => {
          props.onSyncFolderDialog?.(it);
          props.onClose();
        },
      });
    }

    if (others.length > 0 && props.onCopyToHost && (it._type !== "folder" || canSyncSrc)) {
      list.push({
        kind: "action",
        id: "copy_to_host",
        label: it._type === "folder" ? "Sync Folder to Host" : "Copy to Host",
        icon: () => <IconCopy />,
        hasSubmenu: true,
        submenuType: "copy_to_host",
        disabled: false,
        run: () => setActiveSubmenu("copy_to_host"),
      });
    }

    if (it._type !== "folder" && canDlLocal && props.onDownloadToLocal) {
      list.push({
        kind: "action",
        id: "download_to_local",
        label: isTelegram ? "Download to Local (MTProto)" : "Download to Local (Multi-Seg)",
        icon: () => Icons.download("w-3.5 h-3.5"),
        disabled: false,
        run: () => {
          props.onDownloadToLocal?.(it);
          props.onClose();
        },
      });
    }

    list.push(
      {
        kind: "action",
        id: "rename",
        label: "Rename",
        icon: () => <IconRename />,
        disabled: false,
        run: () => {
          props.onRename(it);
          props.onClose();
        },
      },
      { kind: "separator" },
      {
        kind: "action",
        id: "share",
        label: "Share",
        icon: () => <IconShare />,
        hasSubmenu: true,
        submenuType: "share",
        disabled: false,
        run: () => setActiveSubmenu("share"),
      },
      {
        kind: "action",
        id: "favorite",
        label: isFav ? "Remove from favorites" : "Add to favorites",
        icon: () => <IconBookmark filled={isFav} />,
        disabled: false,
        run: () => {
          props.onToggleFavorite(it);
          props.onClose();
        },
      },
      {
        kind: "action",
        id: "preview",
        label: it._type === "folder" ? "Open Folder" : "Preview",
        icon: () => <IconPreview />,
        disabled: false,
        run: () => {
          props.onPreview(it);
          props.onClose();
        },
      },
      { kind: "separator" },
      {
        kind: "action",
        id: "delete",
        label: "Delete",
        icon: () => <IconTrash />,
        danger: true,
        disabled: false,
        run: () => {
          props.onDelete(it);
          props.onClose();
        },
      }
    );

    return list;
  });

  const navigableIndices = createMemo(() =>
    actions()
      .map((a, idx) => (a.kind === "action" && !a.disabled ? idx : -1))
      .filter((idx) => idx !== -1)
  );

  createEffect(() => {
    const it = item();
    if (!it) {
      setFocusIdx(-1);
      setActiveSubmenu(null);
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      const nav = navigableIndices();
      const acts = actions();
      const fIdx = focusIdx();

      if (e.key === "Escape") {
        e.preventDefault();
        props.onClose();
        return;
      }
      if (e.key === "ArrowDown" && nav.length > 0) {
        e.preventDefault();
        setFocusIdx((prev) => {
          const pos = nav.indexOf(prev);
          return nav[(pos + 1) % nav.length];
        });
      } else if (e.key === "ArrowUp" && nav.length > 0) {
        e.preventDefault();
        setFocusIdx((prev) => {
          const pos = nav.indexOf(prev);
          return nav[(pos - 1 + nav.length) % nav.length];
        });
      } else if (e.key === "ArrowRight") {
        const cur = acts[fIdx];
        if (cur && cur.kind === "action" && cur.hasSubmenu && cur.submenuType) {
          e.preventDefault();
          setActiveSubmenu(cur.submenuType);
        }
      } else if (e.key === "ArrowLeft") {
        if (activeSubmenu()) {
          e.preventDefault();
          setActiveSubmenu(null);
        }
      } else if (e.key === "Enter" || e.key === " ") {
        const cur = acts[fIdx];
        if (fIdx >= 0 && cur && cur.kind === "action" && !cur.disabled) {
          e.preventDefault();
          cur.run();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => window.removeEventListener("keydown", handleKeyDown));
  });

  const layout = createMemo(() => {
    const menuWidth = 228;
    const menuHeight = 368;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const clampedX = Math.max(8, Math.min(x(), vw - menuWidth - 12));
    const clampedY = Math.max(8, Math.min(y(), vh - menuHeight - 12));
    const flipSubmenuLeft = clampedX + menuWidth + 230 > vw;
    const flipSubmenuUp = clampedY + 280 > vh;
    return { clampedX, clampedY, flipSubmenuLeft, flipSubmenuUp };
  });

  return (
    <Show when={item()}>
      {(it) => (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Context Menu"
          class="pr-cm-root"
          style={`left:${layout().clampedX}px;top:${layout().clampedY}px;`}
          onClick={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div class="pr-cm-group-label">Edit</div>

          <For each={actions()}>
            {(act, idx) => {
              if (act.kind === "separator") {
                return <div role="separator" class="pr-cm-separator" />;
              }
              const isFocused = () => focusIdx() === idx();
              const isSubOpen = () => Boolean(act.hasSubmenu && activeSubmenu() === act.submenuType);

              return (
                <div
                  role="menuitem"
                  tabIndex={-1}
                  aria-disabled={act.disabled ? "true" : "false"}
                  aria-haspopup={act.hasSubmenu ? "true" : undefined}
                  aria-expanded={act.hasSubmenu ? (isSubOpen() ? "true" : "false") : undefined}
                  class={`pr-cm-item ${act.danger ? "pr-cm-item-danger" : ""} ${
                    act.disabled ? "pr-cm-item-disabled" : ""
                  } ${isFocused() ? "pr-cm-item-focused" : ""}`}
                  onMouseEnter={() => {
                    setFocusIdx(idx());
                    if (act.hasSubmenu && act.submenuType) {
                      setActiveSubmenu(act.submenuType);
                    } else {
                      setActiveSubmenu(null);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!act.disabled) act.run();
                  }}
                >
                  <span class="pr-cm-item-icon">{act.icon()}</span>
                  <span class="pr-cm-item-label">{act.label}</span>
                  <Show when={act.hasSubmenu}>
                    <span class="pr-cm-submenu-arrow">
                      <IconChevron />
                    </span>
                  </Show>

                  <Show when={act.submenuType === "copy_to_host" && isSubOpen()}>
                    <div
                      role="menu"
                      aria-label="Copy to Host submenu"
                      class={`pr-cm-submenu ${layout().flipSubmenuLeft ? "pr-cm-submenu-left" : ""} ${
                        layout().flipSubmenuUp ? "pr-cm-submenu-up" : ""
                      }`}
                      style="max-height:280px;overflow-y:auto;min-width:225px;"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div class="pr-cm-group-label">Target Host Account</div>
                      <For each={otherAccounts()}>
                        {(acc) => (
                          <div
                            role="menuitem"
                            class="pr-cm-item"
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onCopyToHost?.(it(), acc);
                              props.onClose();
                            }}
                          >
                            <span class="pr-cm-item-icon inline-flex">
                              {typeof acc.emoji === "function"
                                ? acc.emoji("w-3.5 h-3.5")
                                : Icons.cloud("w-3.5 h-3.5")}
                            </span>
                            <span class="pr-cm-item-label" style="overflow:hidden;text-overflow:ellipsis;">
                              {acc.title || acc.label}{" "}
                              <span style="color:#64748b;font-size:11px;">({acc.serviceName})</span>
                            </span>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>

                  <Show when={act.submenuType === "share" && isSubOpen()}>
                    {(() => {
                      const shareUrl = resolveItemShareURL(props.hostname, it());
                      const hasValidUrl =
                        it()._type !== "folder" && /^https?:\/\//i.test(shareUrl);
                      return (
                        <div
                          role="menu"
                          aria-label="Share submenu"
                          class={`pr-cm-submenu ${layout().flipSubmenuLeft ? "pr-cm-submenu-left" : ""} ${
                            layout().flipSubmenuUp ? "pr-cm-submenu-up" : ""
                          }`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Show when={hasValidUrl}>
                            <div
                              role="menuitem"
                              class="pr-cm-item"
                              onClick={() => {
                                props.onShareAction("link", it());
                                props.onClose();
                              }}
                            >
                              <span class="pr-cm-item-icon">
                                <IconShare />
                              </span>
                              <span class="pr-cm-item-label">Copy Share Link</span>
                            </div>
                            <div
                              role="menuitem"
                              class="pr-cm-item"
                              onClick={() => {
                                props.onShareAction("embed", it());
                                props.onClose();
                              }}
                            >
                              <span class="pr-cm-item-icon">
                                <IconCode />
                              </span>
                              <span class="pr-cm-item-label">Copy Embed HTML</span>
                            </div>
                          </Show>
                          <div
                            role="menuitem"
                            class="pr-cm-item"
                            onClick={() => {
                              props.onShareAction("id", it());
                              props.onClose();
                            }}
                          >
                            <span class="pr-cm-item-icon">
                              <IconHash />
                            </span>
                            <span class="pr-cm-item-label">
                              Copy {it()._type === "folder" ? "Folder" : "File"} ID
                            </span>
                          </div>
                          <Show when={hasValidUrl}>
                            <div role="separator" class="pr-cm-separator" />
                            <div
                              role="menuitem"
                              class="pr-cm-item"
                              onClick={() => {
                                props.onShareAction("open", it());
                                props.onClose();
                              }}
                            >
                              <span class="pr-cm-item-icon">
                                <IconExternal />
                              </span>
                              <span class="pr-cm-item-label">Open in New Tab</span>
                            </div>
                          </Show>
                        </div>
                      );
                    })()}
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      )}
    </Show>
  );
}
