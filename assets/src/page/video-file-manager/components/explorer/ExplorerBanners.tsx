import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import ws from "@/lib/ws";
import type { CopyStatus } from "./types";
import type { ExplorerController } from "./useExplorerState";

function CopyCancelButton(props: { taskId: string | null; showToast: (m: string) => void }): JSX.Element {
  return (
    <Show when={props.taskId}>
      {(tid) => (
        <button
          type="button"
          onClick={() => { ws.send("host/copyfolder-cancel", { task_id: tid() }); props.showToast("Canceling folder sync..."); }}
          class="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[10px] font-bold cursor-pointer"
        >
          Cancel
        </button>
      )}
    </Show>
  );
}

function CopyStatusBanner(props: { copyStatus: CopyStatus | null; taskId: string | null; showToast: (m: string) => void }): JSX.Element {
  return (
    <Show when={props.copyStatus}>
      {(cs) => (
        <div style="margin:8px 16px 0;padding:10px 14px;background:rgba(79,70,229,0.14);border:1px solid rgba(99,102,241,0.35);border-radius:10px;display:flex;flex-direction:column;gap:6px;">
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:600;color:#e0e7ff;">
            <span class="inline-flex items-center gap-1.5">{Icons.refresh("w-3.5 h-3.5 animate-spin")} <span>{cs().text}</span></span>
            <div class="flex items-center gap-2 shrink-0">
              <span>{Math.round(cs().pct || 0)}%</span>
              <CopyCancelButton taskId={props.taskId} showToast={props.showToast} />
            </div>
          </div>
          <div style="height:5px;background:#1e293b;border-radius:999px;overflow:hidden;">
            <div style={`height:100%;width:${Math.max(4, Math.min(100, cs().pct || 5))}%;background:linear-gradient(90deg,#6366f1,#38bdf8);transition:width 0.25s ease;`} />
          </div>
        </div>
      )}
    </Show>
  );
}

function SelectionBanner(props: { count: number; busy: boolean; onDelete: () => void; onClear: () => void }): JSX.Element {
  return (
    <Show when={props.count > 0}>
      <div style="margin:8px 16px 0;padding:8px 14px;background:rgba(15,23,42,0.85);border:1px solid rgba(99,102,241,0.35);border-radius:10px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12px;">
        <span style="color:#c7d2fe;font-weight:700;">{props.count} selected</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <button
            type="button"
            disabled={props.busy}
            onClick={props.onDelete}
            class="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {Icons.trash("w-3.5 h-3.5")}
            <span>{props.busy ? "Deleting..." : "Delete Selected"}</span>
          </button>
          <button type="button" disabled={props.busy} onClick={props.onClear} class="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer disabled:opacity-50">
            Clear
          </button>
        </div>
      </div>
    </Show>
  );
}

function ErrorBanner(props: { error: string | null; onRetry: () => void }): JSX.Element {
  return (
    <Show when={props.error}>
      <div class="fm-error-bar">
        <span class="inline-flex mr-1.5 text-rose-400">{Icons.alertTriangle("w-4 h-4")}</span>
        <span>{props.error}</span>
        <button class="fm-error-retry" onClick={props.onRetry}>Retry</button>
      </div>
    </Show>
  );
}

export default function ExplorerBanners(props: { ctrl: ExplorerController }): JSX.Element {
  const { sig, nav, showToast, deleteSelectedItems } = props.ctrl;
  return (
    <>
      <CopyStatusBanner copyStatus={sig.copyStatus[0]()} taskId={sig.activeFolderTaskId[0]()} showToast={showToast} />
      <SelectionBanner
        count={sig.selected[0]().size}
        busy={sig.batchDeleting[0]()}
        onDelete={deleteSelectedItems}
        onClear={() => sig.selected[1](new Set<string>())}
      />
      <ErrorBanner error={sig.error[0]()} onRetry={nav.reload} />
    </>
  );
}
