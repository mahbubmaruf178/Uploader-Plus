import { Show, type JSX } from "solid-js";
import { useSidebarState, type SidebarStateController } from "./sidebar/useSidebarState";
import { SidebarBrand } from "./sidebar/SidebarBrand";
import { SidebarNav } from "./sidebar/SidebarNav";
import { SidebarSystemStats } from "./sidebar/SidebarSystemStats";
import { SidebarFooter, SidebarUpdateBanner } from "./sidebar/SidebarFooter";

export interface SidebarProps {
  currentUrl: string;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

function SidebarContent(props: {
  state: SidebarStateController;
  currentUrl: string;
  onCloseMobile: () => void;
}): JSX.Element {
  return (
    <>
      <SidebarBrand
        appVersion={props.state.appVersion()}
        onCloseMobile={props.onCloseMobile}
      />
      <SidebarNav currentUrl={props.currentUrl} onNavigate={props.onCloseMobile} />
      <SidebarUpdateBanner state={props.state} />
      <div class="p-3 border-t border-slate-800/80 bg-slate-950/40 space-y-2 shrink-0">
        <SidebarSystemStats />
        <SidebarFooter state={props.state} />
      </div>
    </>
  );
}

export function Sidebar(props: SidebarProps): JSX.Element {
  const state = useSidebarState();
  const closeMobile = () => props.setMobileOpen?.(false);

  return (
    <>
      <aside class="hidden lg:flex w-60 xl:w-64 bg-[#0B0F19] border-r border-slate-800 flex-col h-full shrink-0 select-none">
        <SidebarContent
          state={state}
          currentUrl={props.currentUrl}
          onCloseMobile={closeMobile}
        />
      </aside>

      <Show when={props.mobileOpen}>
        <div class="fixed inset-0 z-50 lg:hidden flex">
          <div
            class="fixed inset-0 bg-slate-950/75 backdrop-blur-xs transition-opacity"
            onClick={() => props.setMobileOpen(false)}
          />
          <aside class="relative z-10 w-72 max-w-[82vw] bg-[#0B0F19] border-r border-slate-800 flex flex-col h-full shadow-2xl select-none">
            <SidebarContent
              state={state}
              currentUrl={props.currentUrl}
              onCloseMobile={closeMobile}
            />
          </aside>
        </div>
      </Show>
    </>
  );
}

export default Sidebar;
