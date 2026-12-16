import { Suspense, lazy, type Component, type JSX } from "solid-js";
import { Route, Router } from "@solidjs/router";
import Dashboard from "@/page/dashboard/page";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { DialogHost } from "@/components/DialogHost";
import { TooltipHost } from "@/components/TooltipHost";
import { PageSkeleton } from "@/components/Skeleton";
import { AppShell } from "@/components/app-shell/AppShell";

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
