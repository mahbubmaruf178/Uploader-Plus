import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import { fileStore, actions } from "../../signals";
import { computeMenuPosition, computeSubmenuPosition, type MenuPosition } from "./positioning";

export function useContextMenu() {
  let menuRef: HTMLDivElement | undefined;
  let uploadTriggerRef: HTMLButtonElement | undefined;
  let submenuRef: HTMLDivElement | undefined;
  let closeSubTimer: ReturnType<typeof setTimeout> | null = null;

  const [pos, setPos] = createSignal<MenuPosition>({ left: 0, top: 0 });
  const [subPos, setSubPos] = createSignal<MenuPosition>({ left: 0, top: 0 });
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
    const next = computeSubmenuPosition(uploadTriggerRef, menuRef, submenuRef);
    if (next) setSubPos(next);
  };

  const openUploadSubmenu = () => {
    cancelSubClose();
    setUploadSubOpen(true);
    queueMicrotask(updateSubmenuPos);
  };

  const toggleUploadSubmenu = () => {
    if (uploadSubOpen()) {
      cancelSubClose();
      setUploadSubOpen(false);
    } else {
      openUploadSubmenu();
    }
  };

  const toggleHostExpanded = (hostId: string) => {
    setExpandedHost((prev) => (prev === hostId ? null : hostId));
  };

  createEffect(() => {
    void menu().open;
    void menu().item?.name;
    cancelSubClose();
    setUploadSubOpen(false);
    setExpandedHost(null);
  });

  onCleanup(cancelSubClose);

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
    const updatePos = () => setPos(computeMenuPosition(m.x, m.y, menuRef));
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

  return {
    menu,
    pos,
    subPos,
    uploadSubOpen,
    expandedHost,
    totalConfiguredAccounts,
    setMenuRef: (el: HTMLDivElement) => { menuRef = el; },
    setUploadTriggerRef: (el: HTMLButtonElement) => { uploadTriggerRef = el; },
    setSubmenuRef: (el: HTMLDivElement) => { submenuRef = el; },
    cancelSubClose,
    scheduleSubClose,
    openUploadSubmenu,
    toggleUploadSubmenu,
    toggleHostExpanded,
  };
}
