import { Show, createSignal, type JSX } from "solid-js";
import type { RouteSectionProps } from "@solidjs/router";
import Sidebar from "@/components/Sidebar";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { LoginPage } from "@/page/login/LoginPage";
import { ToastContainer } from "@/page/notifications/components/ToastContainer";
import { authRequiredSignal, isAuthenticatedSignal } from "@/lib/auth";
import { MobileTopBar } from "./MobileTopBar";
import { MobileBottomNav } from "./MobileBottomNav";
import { useAppShellServices, useRouteScrollReset } from "./useAppShellLifecycle";

function AppShellLayout(props: {
  currentUrl: string;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  setScrollRef: (el: HTMLDivElement) => void;
  children: JSX.Element;
}): JSX.Element {
  return (
    <div class="flex flex-col lg:flex-row h-dvh w-full overflow-hidden bg-[#090D16] text-slate-100 font-sans antialiased">
      <MobileTopBar currentUrl={props.currentUrl} onOpenMenu={() => props.setMobileMenuOpen(true)} />
      <ErrorBoundary name="Sidebar" variant="inline">
        <Sidebar currentUrl={props.currentUrl} mobileOpen={props.mobileMenuOpen} setMobileOpen={props.setMobileMenuOpen} />
      </ErrorBoundary>
      <div class="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative">
        <div ref={props.setScrollRef} class="flex-1 overflow-y-auto overflow-x-hidden min-h-0 scrollbar-thin">
          <ErrorBoundary name="AppRouter" route={props.currentUrl} resetKey={props.currentUrl} variant="page">
            {props.children}
          </ErrorBoundary>
        </div>
        <ErrorBoundary name="ToastContainer" variant="silent"><ToastContainer /></ErrorBoundary>
        <MobileBottomNav currentUrl={props.currentUrl} />
      </div>
    </div>
  );
}

export function AppShell(props: RouteSectionProps): JSX.Element {
  const [mobileMenuOpen, setMobileMenuOpen] = createSignal(false);
  let mainScrollRef: HTMLDivElement | undefined;
  useAppShellServices();
  const currentUrl = useRouteScrollReset(() => mainScrollRef, setMobileMenuOpen);

  return (
    <Show
      when={!authRequiredSignal.value || isAuthenticatedSignal.value}
      fallback={<ErrorBoundary name="LoginPage" route="/login" variant="page"><LoginPage /></ErrorBoundary>}
    >
      <AppShellLayout
        currentUrl={currentUrl()}
        mobileMenuOpen={mobileMenuOpen()}
        setMobileMenuOpen={setMobileMenuOpen}
        setScrollRef={(el) => { mainScrollRef = el; }}
      >
        {props.children}
      </AppShellLayout>
    </Show>
  );
}
