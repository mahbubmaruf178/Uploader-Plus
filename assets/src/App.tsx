import {
  For,
  Show,
  Suspense,
  createEffect,
  createSignal,
  lazy,
  onCleanup,
  type Component,
  type JSX,
} from "solid-js";
import { A, Route, Router, useLocation, type RouteSectionProps } from "@solidjs/router";

import Dashboard from "@/page/dashboard/page";
import { ToastContainer } from "@/page/notifications/components/ToastContainer";
import { unreadCountSignal, initLogWebSocket } from "@/page/notifications/signals";
import { initTelemetry } from "@/lib/telemetry";
import { initProviders } from "@/lib/providers";

import Sidebar from "@/components/Sidebar";
import AppLogo from "@/components/AppLogo";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { DialogHost } from "@/components/DialogHost";
import { TooltipHost } from "@/components/TooltipHost";
import { PageSkeleton } from "@/components/Skeleton";
import { NavIcons, NAV_GROUPS } from "@/components/NavIcons";
import { LoginPage } from "@/page/login/LoginPage";
import { authRequiredSignal, isAuthenticatedSignal } from "@/lib/auth";
import { themeSignal, toggleTheme } from "@/lib/theme";
import { Icons } from "@/components/Icons";

// Lazy-load secondary pages so the initial startup bundle stays lightweight and fast to parse.
const DownloadManagerPage = lazy(() => import("@/page/download-manager/page"));
const UploadManagerPage = lazy(() => import("@/page/uploader-manager/page"));
const FileManager = lazy(() =>
  import("@/page/file-manager/page").then((m) => ({ default: m.FileManager }))
);
const HostManager = lazy(() =>
  import("@/page/host-manager/page").then((m) => ({ default: m.HostManager }))
);
const VideoFileManager = lazy(() =>
  import("@/page/video-file-manager/page").then((m) => ({ default: m.VideoFileManager }))
);
const FolderComparePage = lazy(() =>
  import("@/page/folder-compare/page").then((m) => ({ default: m.FolderComparePage }))
);
const AutoMotionManager = lazy(() =>
  import("@/page/automotion-manager/page").then((m) => ({ default: m.AutoMotionManager }))
);
const TaskRunnerPage = lazy(() =>
  import("@/page/task-runner/page").then((m) => ({ default: m.TaskRunnerPage }))
);
const SettingsManager = lazy(() =>
  import("@/page/settings-manager/page").then((m) => ({ default: m.SettingsManager }))
);
const NotificationPage = lazy(() => import("@/page/notifications/page"));

function wrapRoute(Comp: Component<any>, routePath: string): Component<any> {
  return function WrappedRoute(props: any) {
    return (
      <main class="min-h-full w-full">
        <ErrorBoundary name={`Route:${routePath}`} route={routePath} variant="page">
          <Suspense fallback={<PageSkeleton />}>
            <Comp {...props} />
          </Suspense>
        </ErrorBoundary>
      </main>
    );
  };
}

function AppShell(props: RouteSectionProps): JSX.Element {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = createSignal(false);
  let mainScrollRef: HTMLDivElement | undefined;
  let prevPath = "";

  createEffect(() => {
    const req = authRequiredSignal.value;
    const authed = isAuthenticatedSignal.value;
    if (req && !authed) return;
    const unsubTelemetry = initTelemetry();
    const unsubProviders = initProviders();
    // Defer notification/log history hydration slightly so primary page data paints first
    let unsubLogs: (() => void) | undefined;
    const logTimer = setTimeout(() => {
      unsubLogs = initLogWebSocket();
    }, 350);
    onCleanup(() => {
      clearTimeout(logTimer);
      if (unsubLogs) unsubLogs();
      if (unsubTelemetry) unsubTelemetry();
      if (unsubProviders) unsubProviders();
    });
  });

  createEffect(() => {
    const path = location.pathname;
    if (prevPath && path !== prevPath) {
      setMobileMenuOpen(false);
      if (mainScrollRef) {
        mainScrollRef.scrollTo({ top: 0, behavior: "instant" });
      }
    }
    prevPath = path;
  });

  const allNavLinks = NAV_GROUPS.flatMap((g) => g.links);
  const currentUrl = () => location.pathname || "/";
  const activeNav = () => {
    if (currentUrl() === "/notifications") {
      return {
        href: "/notifications",
        label: "Notifications",
        shortLabel: "Alerts",
        icon: NavIcons.bell,
      };
    }
    return allNavLinks.find((l) => l.href === currentUrl()) || allNavLinks[0];
  };

  return (
    <Show
      when={!authRequiredSignal.value || isAuthenticatedSignal.value}
      fallback={
        <ErrorBoundary name="LoginPage" route="/login" variant="page">
          <LoginPage />
        </ErrorBoundary>
      }
    >
      <div class="flex flex-col lg:flex-row h-dvh w-full overflow-hidden bg-[#090D16] text-slate-100 font-sans antialiased">
        <header class="lg:hidden flex items-center justify-between px-3.5 py-2.5 bg-[#0B0F19] border-b border-slate-800 shrink-0 z-30">
          <div class="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              class="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 transition-colors cursor-pointer shrink-0"
              aria-label="Open navigation menu"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <AppLogo size="w-7 h-7" />
            <div class="min-w-0">
              <div class="text-xs font-bold text-white truncate flex items-center gap-1.5">
                <span class="w-4 h-4 shrink-0 flex items-center justify-center">{activeNav()?.icon()}</span>
                <span class="truncate">{activeNav()?.label || "Uploader Plus"}</span>
              </div>
            </div>
          </div>

          <div class="hidden sm:flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[55vw]">
            <For each={allNavLinks}>
              {(link) => (
                <A
                  href={link.href}
                  class={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
                    currentUrl() === link.href
                      ? "bg-indigo-600 text-white"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                  }`}
                >
                  <span class="w-3.5 h-3.5 shrink-0 flex items-center justify-center">{link.icon()}</span>
                  <span>{link.shortLabel}</span>
                </A>
              )}
            </For>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleTheme()}
              class="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-amber-400 transition-colors cursor-pointer shrink-0 flex items-center justify-center"
              title={themeSignal.value === "dark" ? "Switch to White (Light) Mode" : "Switch to Dark Mode"}
              aria-label="Toggle Dark/Light theme"
            >
              {themeSignal.value === "dark" ? Icons.sun("w-4 h-4") : Icons.moon("w-4 h-4 text-indigo-400")}
            </button>
            <A
              href="/notifications"
              class="relative p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition-colors shrink-0"
              title="Notifications & System Logs"
            >
              {NavIcons.bell()}
              <Show when={unreadCountSignal.value > 0}>
                <span class="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-rose-500 text-white shadow-sm shadow-rose-500/40">
                  {unreadCountSignal.value > 99 ? "99+" : unreadCountSignal.value}
                </span>
              </Show>
            </A>
          </div>
        </header>

        <ErrorBoundary name="Sidebar" variant="inline">
          <Sidebar currentUrl={currentUrl()} mobileOpen={mobileMenuOpen()} setMobileOpen={setMobileMenuOpen} />
        </ErrorBoundary>

        <div class="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative">
          <div ref={mainScrollRef} class="flex-1 overflow-y-auto overflow-x-hidden min-h-0 scrollbar-thin">
            <ErrorBoundary name="AppRouter" route={currentUrl()} resetKey={currentUrl()} variant="page">
              {props.children}
            </ErrorBoundary>
          </div>

          <ErrorBoundary name="ToastContainer" variant="silent">
            <ToastContainer />
          </ErrorBoundary>

          <nav class="sm:hidden flex items-center justify-around bg-[#0B0F19]/95 backdrop-blur-md border-t border-slate-800 px-1 py-1.5 shrink-0 z-30 overflow-x-auto no-scrollbar">
            <For each={allNavLinks}>
              {(link) => (
                <A
                  href={link.href}
                  class={`flex flex-col items-center justify-center px-2 py-1 rounded-xl min-w-[48px] transition-all ${
                    currentUrl() === link.href
                      ? "text-indigo-400 bg-indigo-500/10 font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span class="w-4 h-4 shrink-0 flex items-center justify-center">{link.icon()}</span>
                  <span class="text-[9px] mt-0.5 truncate max-w-[54px]">{link.shortLabel}</span>
                </A>
              )}
            </For>
          </nav>
        </div>
      </div>
    </Show>
  );
}

const WrappedDashboard = wrapRoute(Dashboard, "/");
const WrappedDownload = wrapRoute(DownloadManagerPage, "/download");
const WrappedUpload = wrapRoute(UploadManagerPage, "/uploder");
const WrappedFiles = wrapRoute(FileManager, "/files");
const WrappedHost = wrapRoute(HostManager, "/host");
const WrappedCloudFiles = wrapRoute(VideoFileManager, "/Cloud-files");
const WrappedFolderCompare = wrapRoute(FolderComparePage, "/compare");
const WrappedAutoMotion = wrapRoute(AutoMotionManager, "/automotion");
const WrappedTaskRunner = wrapRoute(TaskRunnerPage, "/tasks");
const WrappedSettings = wrapRoute(SettingsManager, "/settings");
const WrappedNotifications = wrapRoute(NotificationPage, "/notifications");

export function App(): JSX.Element {
  return (
    <ErrorBoundary name="RootApp" variant="page">
      <Router root={AppShell}>
        <Route path="/" component={WrappedDashboard} />
        <Route path="/download" component={WrappedDownload} />
        <Route path="/uploder" component={WrappedUpload} />
        <Route path="/files" component={WrappedFiles} />
        <Route path="/host" component={WrappedHost} />
        <Route path="/Cloud-files" component={WrappedCloudFiles} />
        <Route path="/compare" component={WrappedFolderCompare} />
        <Route path="/automotion" component={WrappedAutoMotion} />
        <Route path="/tasks" component={WrappedTaskRunner} />
        <Route path="/settings" component={WrappedSettings} />
        <Route path="/notifications" component={WrappedNotifications} />
        <Route path="*404" component={WrappedDashboard} />
      </Router>
      <DialogHost />
      <TooltipHost />
    </ErrorBoundary>
  );
}

export default App;
