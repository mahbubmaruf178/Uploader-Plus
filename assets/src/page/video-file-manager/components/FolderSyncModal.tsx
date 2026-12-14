import { For, Show, createMemo, createSignal, type JSX } from "solid-js";
import ws from "@/lib/ws";
import { Icons } from "@/components/Icons";
import { formatBytes, resolveItemID, resolveItemName, type RemoteItem } from "../helpers";
import type { CloudAccountEntry } from "../signals";

interface SyncPlanAction {
  action: "copy" | "update" | "skip" | "delete" | "mkdir" | "rmdir" | string;
  rel_path: string;
  size?: number;
  reason?: string;
}

interface DryRunSummary {
  mode: string;
  compare_mode: string;
  delete_mode: string;
  dry_run: boolean;
  checked_files: number;
  to_copy_count: number;
  to_update_count: number;
  to_delete_count: number;
  skipped_files: number;
  total_bytes: number;
  planned_actions?: SyncPlanAction[];
  errors?: string[];
}

export interface FolderSyncModalProps {
  srcFolder: RemoteItem;
  srcHostname: string;
  srcAccountTitle: string;
  accounts: CloudAccountEntry[];
  initialTargetAccount?: CloudAccountEntry | null;
  onClose: () => void;
  onStarted: (taskId: string, label: string) => void;
  onSaved?: (msg: string) => void;
}

const ACTION_BADGE: Record<string, string> = {
  copy: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  update: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  skip: "bg-slate-700/40 text-slate-400 border-slate-700",
  delete: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  mkdir: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  rmdir: "bg-rose-500/15 text-rose-300 border-rose-500/30",
};

export default function FolderSyncModal(props: FolderSyncModalProps): JSX.Element {
  const targetAccounts = createMemo(() =>
    props.accounts.filter(
      (a) => !(a.hostname === props.srcHostname && (a.title || "") === (props.srcAccountTitle || ""))
    )
  );

  const initialKey = () => {
    if (props.initialTargetAccount) return props.initialTargetAccount.key;
    return targetAccounts()[0]?.key || props.accounts[0]?.key || "";
  };

  const [selectedAccountKey, setSelectedAccountKey] = createSignal(initialKey());
  const [dstFolderId, setDstFolderId] = createSignal("");
  const [mode, setMode] = createSignal<"copy" | "sync" | "move">("copy");
  const [compareMode, setCompareMode] = createSignal<
    "size_mtime" | "size_only" | "ignore_existing" | "update_newer"
  >("size_mtime");
  const [deleteMode, setDeleteMode] = createSignal<"after" | "during" | "before" | "never">("after");
  const [transfers, setTransfers] = createSignal(4);
  const [checkers, setCheckers] = createSignal(4);
  const [maxDelete, setMaxDelete] = createSignal(0);
  const [maxRetries, setMaxRetries] = createSignal(3);
  const [includeGlobs, setIncludeGlobs] = createSignal("");
  const [excludeGlobs, setExcludeGlobs] = createSignal("*.tmp, *.part, .DS_Store");
  const [createEmpty, setCreateEmpty] = createSignal(false);

  const [dryRunning, setDryRunning] = createSignal(false);
  const [starting, setStarting] = createSignal(false);
  const [savingTask, setSavingTask] = createSignal(false);
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [dryRunResult, setDryRunResult] = createSignal<DryRunSummary | null>(null);

  const selectedTarget = createMemo(
    () =>
      props.accounts.find((a) => a.key === selectedAccountKey()) ||
      targetAccounts()[0] ||
      props.accounts[0] ||
      null
  );

  const parseGlobs = (raw: string): string[] =>
    raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const buildPayload = (dryRun: boolean) => {
    const target = selectedTarget();
    return {
      mode: mode(),
      compare_mode: compareMode(),
      delete_mode: mode() === "sync" ? deleteMode() : "never",
      max_delete: Math.max(0, maxDelete()),
      transfers: Math.max(1, Math.min(16, transfers())),
      checkers: Math.max(1, Math.min(16, checkers())),
      max_retries: Math.max(0, Math.min(8, maxRetries())),
      dry_run: dryRun,
      include_globs: parseGlobs(includeGlobs()),
      exclude_globs: parseGlobs(excludeGlobs()),
      create_empty_dirs: createEmpty(),
      src_hostname: props.srcHostname,
      src_title: props.srcAccountTitle,
      src_folder_id: resolveItemID(props.srcFolder),
      src_folder_name: resolveItemName(props.srcFolder),
      dst_hostname: target?.hostname || "",
      dst_title: target?.title || "",
      dst_folder_id: dstFolderId().trim(),
    };
  };

  const runDryRun = async () => {
    const target = selectedTarget();
    if (!target) {
      setErrorMsg("Select a destination cloud account first.");
      return;
    }
    setDryRunning(true);
    setErrorMsg(null);
    setDryRunResult(null);
    try {
      const res = await ws.request("host/copyfolder", buildPayload(true), 95000);
      if (res?.status === "ok" && res.summary) {
        setDryRunResult(res.summary as DryRunSummary);
      } else {
        setErrorMsg(res?.message || "Dry-run preview failed");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Dry-run preview failed");
    } finally {
      setDryRunning(false);
    }
  };

  const executeSync = async () => {
    const target = selectedTarget();
    if (!target) {
      setErrorMsg("Select a destination cloud account first.");
      return;
    }
    setStarting(true);
    setErrorMsg(null);
    try {
      const res = await ws.request("host/copyfolder", buildPayload(false));
      if (res?.status === "ok") {
        props.onStarted(
          res.task_id || "",
          `${mode().toUpperCase()} "${resolveItemName(props.srcFolder)}" (${props.srcHostname} → ${target.serviceName || target.hostname})`
        );
        props.onClose();
      } else {
        setErrorMsg(res?.message || "Failed to start folder sync");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to start folder sync");
    } finally {
      setStarting(false);
    }
  };

  const saveToTaskRunner = async () => {
    const target = selectedTarget();
    if (!target) {
      setErrorMsg("Select a destination cloud account first.");
      return;
    }
    setSavingTask(true);
    setErrorMsg(null);
    try {
      const folderLabel = resolveItemName(props.srcFolder);
      const res = await ws.request("tasks/create", {
        ...buildPayload(false),
        name: `Watch ${folderLabel} (${props.srcHostname} → ${target.hostname})`,
        enabled: true,
        run_mode: "watch",
        interval_minutes: 15,
        run_immediately: false,
      });
      if (res?.status === "ok") {
        const msg = `Saved "${folderLabel}" to Task Runner (/tasks)`;
        if (props.onSaved) {
          props.onSaved(msg);
        }
        props.onClose();
      } else {
        setErrorMsg(res?.message || "Failed to save to Task Runner");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to save to Task Runner");
    } finally {
      setSavingTask(false);
    }
  };

  return (
    <div
      class="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div
        class="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-5 text-xs animate-scaleUp"
      >
        {/* Header */}
        <div class="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
              {Icons.refresh("w-5 h-5")}
            </div>
            <div>
              <h2 class="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <span>One-Time Cloud Folder Sync</span>
                <span class="px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-[10px] font-mono text-indigo-300">
                  1-Time · Smart Sync
                </span>
              </h2>
              <p class="text-[11px] text-slate-400 mt-0.5">
                Source:{" "}
                <strong class="text-slate-200">
                  {props.srcHostname} ({props.srcAccountTitle || "default"})
                </strong>{" "}
                / <span class="font-mono text-indigo-300">{resolveItemName(props.srcFolder)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => props.onClose()}
            class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        <Show when={errorMsg()}>
          <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-2">
            {Icons.alertTriangle("w-4 h-4 shrink-0")}
            <span>{errorMsg()}</span>
          </div>
        </Show>

        {/* Destination & Mode */}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Destination Account
            </label>
            <select
              value={selectedAccountKey()}
              onChange={(e) => {
                setSelectedAccountKey(e.currentTarget.value);
                setDryRunResult(null);
              }}
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"
            >
              <For each={props.accounts}>
                {(acc) => (
                  <option value={acc.key} selected={acc.key === selectedAccountKey()}>
                    {acc.title || acc.label} ({acc.serviceName})
                  </option>
                )}
              </For>
            </select>
          </div>

          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Destination Parent Folder ID (Optional)
            </label>
            <input
              type="text"
              value={dstFolderId()}
              onInput={(e) => {
                setDstFolderId(e.currentTarget.value);
                setDryRunResult(null);
              }}
              placeholder="Root folder (creates subfolder automatically)"
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono text-xs outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Mode Selector (copy / sync / move) */}
        <div class="grid grid-cols-3 gap-2">
          {[
            { id: "copy", label: "Copy", desc: "Copy new/changed only (no delete)" },
            { id: "sync", label: "Sync (Mirror)", desc: "Mirror exact tree (safe delete-after)" },
            { id: "move", label: "Move", desc: "Copy then delete verified source" },
          ].map((opt) => (
            <button
              type="button"
              onClick={() => {
                setMode(opt.id as "copy" | "sync" | "move");
                setDryRunResult(null);
              }}
              class={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                mode() === opt.id
                  ? "bg-indigo-600/20 border-indigo-500 text-white shadow-sm"
                  : "bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-700"
              }`}
            >
              <div class="font-bold text-xs">{opt.label}</div>
              <div class="text-[10px] text-slate-400 mt-0.5 leading-snug">{opt.desc}</div>
            </button>
          ))}
        </div>

        {/* Comparison & Delete Strategy */}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
              Compare Policy
            </label>
            <select
              value={compareMode()}
              onChange={(e) => {
                setCompareMode(e.currentTarget.value as any);
                setDryRunResult(null);
              }}
              class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"
            >
              <option value="size_mtime">Size &amp; ModTime (Default)</option>
              <option value="size_only">Size Only (--size-only)</option>
              <option value="ignore_existing">Skip Existing (--ignore-existing)</option>
              <option value="update_newer">Skip Newer on Dest (--update)</option>
            </select>
          </div>

          <Show when={mode() === "sync"}>
            <div>
              <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Delete Extra Destination Files
              </label>
              <select
                value={deleteMode()}
                onChange={(e) => {
                  setDeleteMode(e.currentTarget.value as any);
                  setDryRunResult(null);
                }}
                class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"
              >
                <option value="after">Delete After (Safest — aborted on IO error)</option>
                <option value="during">Delete During</option>
                <option value="before">Delete Before (Free quota first)</option>
                <option value="never">Never Delete</option>
              </select>
            </div>
          </Show>
        </div>

        {/* Concurrency, Retries & Safety Guard */}
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              Transfers (1–16)
            </label>
            <input
              type="number"
              min={1}
              max={16}
              value={transfers()}
              onInput={(e) => setTransfers(Number(e.currentTarget.value) || 4)}
              class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
            />
          </div>
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              Checkers (1–16)
            </label>
            <input
              type="number"
              min={1}
              max={16}
              value={checkers()}
              onInput={(e) => setCheckers(Number(e.currentTarget.value) || 4)}
              class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
            />
          </div>
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              Max Retries
            </label>
            <input
              type="number"
              min={0}
              max={8}
              value={maxRetries()}
              onInput={(e) => {
                const n = parseInt(e.currentTarget.value, 10);
                setMaxRetries(Number.isNaN(n) ? 3 : Math.max(0, Math.min(8, n)));
              }}
              class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
            />
          </div>
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              Max Delete (0=∞)
            </label>
            <input
              type="number"
              min={0}
              value={maxDelete()}
              onInput={(e) => setMaxDelete(Math.max(0, Number(e.currentTarget.value) || 0))}
              class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
            />
          </div>
        </div>

        {/* Filters */}
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              Include Globs (comma separated)
            </label>
            <input
              type="text"
              value={includeGlobs()}
              onInput={(e) => setIncludeGlobs(e.currentTarget.value)}
              placeholder="e.g. *.mp4, *.mkv (empty = all)"
              class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
            />
          </div>
          <div>
            <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
              Exclude Globs (comma separated)
            </label>
            <input
              type="text"
              value={excludeGlobs()}
              onInput={(e) => setExcludeGlobs(e.currentTarget.value)}
              placeholder="*.tmp, *.part, .DS_Store"
              class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
            />
          </div>
        </div>

        <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={createEmpty()}
            onChange={(e) => setCreateEmpty(e.currentTarget.checked)}
            class="accent-indigo-500"
          />
          <span>Mirror empty subdirectories (--create-empty-src-dirs)</span>
        </label>

        {/* Dry-Run Preview Results */}
        <Show when={dryRunResult()}>
          {(plan) => (
            <div class="rounded-xl bg-slate-950/80 border border-indigo-500/30 p-3.5 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-bold text-indigo-300">Dry-Run Sync Plan Preview</span>
                <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span class="text-emerald-400">Copy: {plan().to_copy_count}</span>
                  <span class="text-sky-400">Update: {plan().to_update_count}</span>
                  <span class="text-slate-400">Skip: {plan().skipped_files}</span>
                  <span class="text-rose-400">Delete: {plan().to_delete_count}</span>
                  <span class="text-indigo-300">Transfer: {formatBytes(plan().total_bytes)}</span>
                </div>
              </div>

              <Show when={(plan().errors || []).length > 0}>
                <div class="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 space-y-1">
                  <div class="font-bold text-[11px] flex items-center gap-1.5">
                    {Icons.alertTriangle("w-3.5 h-3.5 shrink-0 text-rose-400")}
                    <span>
                      {(plan().errors || []).length} error(s) occurred while scanning folders:
                    </span>
                  </div>
                  <ul class="list-disc pl-4 space-y-0.5 text-[10px] font-mono text-rose-200/90 max-h-24 overflow-y-auto">
                    <For each={plan().errors || []}>{(errLine) => <li>{errLine}</li>}</For>
                  </ul>
                </div>
              </Show>

              <Show
                when={(plan().planned_actions || []).length > 0}
                fallback={
                  <Show
                    when={(plan().errors || []).length === 0}
                    fallback={
                      <div class="text-[11px] text-rose-300 font-semibold">
                        Dry-run could not complete cleanly due to errors above.
                      </div>
                    }
                  >
                    <div class="text-[11px] text-emerald-400">
                      Destination is already in sync with source — 0 changes needed!
                    </div>
                  </Show>
                }
              >
                <div class="max-h-44 overflow-y-auto divide-y divide-slate-800/60 border border-slate-800 rounded-lg">
                  <For each={plan().planned_actions || []}>
                    {(act) => (
                      <div class="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <div class="flex items-center gap-2 min-w-0">
                          <span
                            class={`px-1.5 py-0.5 rounded border text-[9px] font-bold uppercase shrink-0 ${
                              ACTION_BADGE[act.action] || "bg-slate-800 text-slate-300 border-slate-700"
                            }`}
                          >
                            {act.action}
                          </span>
                          <span class="font-mono text-slate-200 truncate" title={act.rel_path}>
                            {act.rel_path}
                          </span>
                        </div>
                        <span class="text-[10px] text-slate-500 shrink-0">
                          {act.size ? formatBytes(act.size) : act.reason || ""}
                        </span>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          )}
        </Show>

        {/* Actions Footer */}
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={dryRunning() || starting() || savingTask()}
              onClick={() => void runDryRun()}
              class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-indigo-500/30 font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              {dryRunning() ? "Scanning Trees..." : "Dry-Run Preview"}
            </button>
            <button
              type="button"
              disabled={dryRunning() || starting() || savingTask()}
              onClick={() => void saveToTaskRunner()}
              class="px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold transition-colors cursor-pointer disabled:opacity-50"
              title="Save as a recurring folder watcher in /tasks to auto-sync newly added files"
            >
              {savingTask() ? "Saving..." : "+ Save to Task Runner"}
            </button>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => props.onClose()}
              class="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={starting() || dryRunning() || savingTask()}
              onClick={() => void executeSync()}
              class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              {starting() ? "Starting..." : `Run 1-Time ${mode().toUpperCase()} (${transfers()}x)`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
