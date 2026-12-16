import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { showConfirm } from "@/lib/dialog";
import {
  totalLogsSignal,
  loadingSignal,
  unreadCountSignal,
  muteToastsSignal,
  toggleMuteToasts,
  toastFilterSignal,
  setToastFilter,
  viewTabSignal,
  fetchLogs,
  clearLogs,
  exportLogs,
  markAllRead,
} from "../signals";

async function confirmAndClearLogs(isRaw: boolean): Promise<void> {
  const ok = await showConfirm(
    isRaw
      ? {
          title: "Clear Developer Logs",
          message: "Clear Developer Logs — permanently clear the developer log buffer and logs.txt?",
          confirmText: "Clear Logs",
          variant: "danger",
        }
      : {
          title: "Clear Notification History?",
          message: "Are you sure you want to permanently clear all notification history?",
          confirmText: "Clear All",
          variant: "danger",
        }
  );
  if (ok) void clearLogs();
}

function NotificationTitleBlock(props: { total: number; unread: number; isRaw: boolean }): JSX.Element {
  return (
    <div>
      <div class="flex items-center gap-2.5">
        <span class="text-slate-300 flex items-center">{Icons.bell("w-6 h-6")}</span>
        <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">Notifications</h1>
        <Show when={props.unread > 0}>
          <span class="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-rose-500 text-white shadow-sm shadow-rose-500/30 animate-pulse">
            {props.unread} New
          </span>
        </Show>
      </div>
      <p class="text-xs sm:text-sm text-slate-400 mt-1">
        {props.isRaw
          ? `Raw developer log stream (${props.total} records)`
          : `Recent activity, post-download uploads, transfers, and alerts (${props.total} records)`}
      </p>
    </div>
  );
}

function ToastFilterToggle(props: { filterMode: string }): JSX.Element {
  return (
    <div class="flex items-center bg-slate-900 border border-slate-800 rounded-xl p-0.5 text-xs">
      <button
        type="button"
        onClick={() => setToastFilter("important")}
        class={`px-2.5 py-1.5 rounded-lg font-semibold transition-all flex items-center gap-1.5 ${
          props.filterMode === "important" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
        }`}
        title="Floating toasts only show Starts, Fails, Completions, and high-priority alerts"
      >
        <span>{Icons.zap("w-3.5 h-3.5")}</span>
        <span>Important Only</span>
      </button>
      <button
        type="button"
        onClick={() => setToastFilter("errors_only")}
        class={`px-2.5 py-1.5 rounded-lg font-semibold transition-all flex items-center gap-1.5 ${
          props.filterMode === "errors_only" ? "bg-rose-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
        }`}
        title="Floating toasts only show Errors and Failures"
      >
        <span>{Icons.alert("w-3.5 h-3.5")}</span>
        <span>Errors Only</span>
      </button>
    </div>
  );
}

function RefreshFeedButton(props: { loading: boolean }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => { markAllRead(); void fetchLogs(); }}
      class="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700 transition-all shadow-sm"
      title="Refresh Feed"
    >
      <svg class={`w-4 h-4 ${props.loading ? "animate-spin" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
      </svg>
    </button>
  );
}

function MuteToastsButton(props: { isMuted: boolean }): JSX.Element {
  return (
    <button
      type="button"
      onClick={toggleMuteToasts}
      class={`px-3 py-2 rounded-xl border text-xs font-semibold transition-all flex items-center gap-1.5 ${
        props.isMuted
          ? "bg-amber-500/10 border-amber-500/20 text-amber-300 hover:bg-amber-500/20"
          : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700"
      }`}
      title={props.isMuted ? "Unmute floating toasts" : "Mute floating toasts"}
    >
      <span>{props.isMuted ? Icons.bellOff("w-3.5 h-3.5") : Icons.bell("w-3.5 h-3.5")}</span>
      <span class="hidden sm:inline">{props.isMuted ? "Toasts Muted" : "Active"}</span>
    </button>
  );
}

function ExportAndClearButtons(props: { isRaw: boolean }): JSX.Element {
  return (
    <>
      <button
        type="button"
        onClick={() => void exportLogs()}
        class="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-200 font-semibold text-xs transition-all flex items-center gap-1.5 shadow-sm"
        title="Export as Text File"
      >
        <span>{Icons.download("w-3.5 h-3.5")}</span>
        <span>Export</span>
      </button>
      <button
        type="button"
        onClick={() => void confirmAndClearLogs(props.isRaw)}
        class="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-300 font-semibold text-xs transition-all flex items-center gap-1.5 shadow-sm"
        title={props.isRaw ? "Clear developer logs" : "Clear all notifications"}
      >
        <span>{Icons.trash("w-3.5 h-3.5")}</span>
        <span>Clear</span>
      </button>
    </>
  );
}

function NotificationActionBar(props: {
  loading: boolean;
  isMuted: boolean;
  filterMode: string;
  isRaw: boolean;
}): JSX.Element {
  return (
    <div class="flex flex-wrap items-center gap-2 sm:gap-2.5">
      <ToastFilterToggle filterMode={props.filterMode} />
      <RefreshFeedButton loading={props.loading} />
      <MuteToastsButton isMuted={props.isMuted} />
      <ExportAndClearButtons isRaw={props.isRaw} />
    </div>
  );
}

export function NotificationHeader(): JSX.Element {
  const isRaw = () => viewTabSignal.value === "RAW_LOGS";
  return (
    <div class="flex flex-col md:flex-row md:items-center justify-between pb-4 sm:pb-6 border-b border-slate-800 gap-3 sm:gap-4">
      <NotificationTitleBlock total={totalLogsSignal.value} unread={unreadCountSignal.value} isRaw={isRaw()} />
      <NotificationActionBar
        loading={loadingSignal.value}
        isMuted={muteToastsSignal.value}
        filterMode={toastFilterSignal.value}
        isRaw={isRaw()}
      />
    </div>
  );
}

export default NotificationHeader;
