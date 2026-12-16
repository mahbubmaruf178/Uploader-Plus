import { createSignal, onCleanup, onMount } from "solid-js";
import ws from "@/lib/ws";

export type WsConnectionState = "connecting" | "connected" | "disconnected";

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export function formatSpeedBps(bytesPerSec: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return "0 B/s";
  return `${formatBytes(bytesPerSec)}/s`;
}

export function useSidebarState() {
  const [wsState, setWsState] = createSignal<WsConnectionState>("connecting");
  const [appVersion, setAppVersion] = createSignal("1.0.0-beta");
  const [checkingUpdate, setCheckingUpdate] = createSignal(false);
  const [updateStatusMsg, setUpdateStatusMsg] = createSignal<{
    type: string;
    text: string;
  } | null>(null);
  const [updateInfo, setUpdateInfo] = createSignal<Record<string, any> | null>(null);
  const [updateProgress, setUpdateProgress] = createSignal<Record<string, any> | null>(null);

  onMount(() => {
    if (ws.socket && ws.socket.readyState === WebSocket.OPEN) {
      setWsState("connected");
    }
    const handleOpen = () => setWsState("connected");
    const handleClose = () => setWsState("disconnected");
    const handleError = () => setWsState("disconnected");
    const handleUpdateProgress = (payload: any) => {
      const data = payload?.data || payload;
      if (!data) return;
      setUpdateProgress(data);
      if (data.stage === "restarting") {
        setTimeout(() => window.location.reload(), 3000);
      }
    };

    ws.on("ws/open", handleOpen);
    ws.on("ws/close", handleClose);
    ws.on("ws/error", handleError);
    ws.on("system/update-progress", handleUpdateProgress);

    onCleanup(() => {
      ws.off("ws/open", handleOpen);
      ws.off("ws/close", handleClose);
      ws.off("ws/error", handleError);
      ws.off("system/update-progress", handleUpdateProgress);
    });
  });

  const handleManualCheckUpdate = async () => {
    if (checkingUpdate()) return;
    setCheckingUpdate(true);
    setUpdateStatusMsg(null);
    try {
      const res = await ws.request("system/update-check", { force: true });
      if (res) {
        if (res.current_version) setAppVersion(res.current_version);
        if (res.status === "ok") {
          if (res.update_available) {
            setUpdateInfo(res);
          } else {
            setUpdateInfo(null);
            setUpdateStatusMsg({
              type: "ok",
              text: `Up to date (v${res.current_version || appVersion()})`,
            });
            setTimeout(() => setUpdateStatusMsg(null), 4000);
          }
        } else {
          setUpdateStatusMsg({ type: "error", text: res.message || "Check failed" });
          setTimeout(() => setUpdateStatusMsg(null), 5000);
        }
      }
    } catch (err: any) {
      setUpdateStatusMsg({ type: "error", text: err?.message || "Check failed" });
      setTimeout(() => setUpdateStatusMsg(null), 5000);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async () => {
    const info = updateInfo();
    const prog = updateProgress();
    if (!info || prog?.stage === "downloading" || prog?.stage === "restarting") return;
    setUpdateProgress({
      stage: "downloading",
      percent: 0,
      message: `Starting v${info.latest_version}...`,
    });
    try {
      const res = await ws.request("system/update-apply", { restart: true });
      if (res && res.status !== "ok") {
        setUpdateProgress({
          stage: "error",
          percent: 0,
          message: res.message || "Update failed",
        });
      } else if (res && res.updated === false) {
        setUpdateProgress(null);
        setUpdateInfo(null);
        setUpdateStatusMsg({ type: "ok", text: res.message || "Already up to date" });
        setTimeout(() => setUpdateStatusMsg(null), 4000);
      }
    } catch (err: any) {
      setUpdateProgress({
        stage: "error",
        percent: 0,
        message: err?.message || "Update failed",
      });
    }
  };

  return {
    wsState,
    appVersion,
    checkingUpdate,
    updateStatusMsg,
    updateInfo,
    setUpdateInfo,
    updateProgress,
    setUpdateProgress,
    handleManualCheckUpdate,
    handleInstallUpdate,
  };
}

export type SidebarStateController = ReturnType<typeof useSidebarState>;
