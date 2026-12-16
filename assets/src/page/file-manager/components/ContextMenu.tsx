import { Show, type JSX } from "solid-js";
import { fileStore, type LocalFileEntry } from "../signals";
import { CloudClipboardSection } from "./context-menu/CloudClipboardSection";
import { DirectoryActionsSection } from "./context-menu/DirectoryActionsSection";
import { ItemOperationsSection } from "./context-menu/ItemOperationsSection";
import { MenuHeader } from "./context-menu/MenuHeader";
import { UploadSubmenu } from "./context-menu/UploadSubmenu";
import { UploadTrigger } from "./context-menu/UploadTrigger";
import { useContextMenu } from "./context-menu/useContextMenu";

export default function ContextMenu(): JSX.Element {
  const ctx = useContextMenu();

  return (
    <Show when={ctx.menu().open && ctx.menu().item ? ctx.menu().item : null}>
      {(itemAcc) => {
        const item = (): LocalFileEntry => itemAcc();
        const isFile = () => item().type !== "folder";
        const ext = () =>
          isFile() ? (item().name.split(".").pop() || "FILE").toLowerCase() : "FOLDER";

        return (
          <>
            <div
              ref={ctx.setMenuRef}
              class="context-menu fixed z-50 bg-[#0D1424]/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl shadow-2xl overflow-y-auto max-h-[82dvh] scrollbar-thin w-64 max-w-[92vw] py-1.5 animate-fadeIn origin-top-left ring-1 ring-white/5 select-none"
              style={`top:${ctx.pos().top}px;left:${ctx.pos().left}px;`}
            >
              <MenuHeader item={item()} ext={ext()} />

              <Show when={isFile()}>
                <UploadTrigger
                  open={ctx.uploadSubOpen()}
                  providerCount={fileStore.configuredProviders.value.length}
                  triggerRef={ctx.setUploadTriggerRef}
                  onMouseEnter={ctx.openUploadSubmenu}
                  onMouseLeave={ctx.scheduleSubClose}
                  onToggle={ctx.toggleUploadSubmenu}
                />
                <div class="border-t border-slate-800/90 my-1 mx-2" />
                <CloudClipboardSection item={item()} />
                <div class="border-t border-slate-800/90 my-1 mx-2" />
              </Show>

              <ItemOperationsSection item={item()} />
              <div class="border-t border-slate-800/90 my-1 mx-2" />
              <DirectoryActionsSection />
            </div>

            <Show when={isFile() && ctx.uploadSubOpen()}>
              <UploadSubmenu
                item={item()}
                subPos={ctx.subPos()}
                expandedHost={ctx.expandedHost()}
                totalAccounts={ctx.totalConfiguredAccounts()}
                submenuRef={ctx.setSubmenuRef}
                onMouseEnter={ctx.cancelSubClose}
                onMouseLeave={ctx.scheduleSubClose}
                onToggleHost={ctx.toggleHostExpanded}
              />
            </Show>
          </>
        );
      }}
    </Show>
  );
}
