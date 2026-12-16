import { Show, type JSX } from "solid-js";
import type { FolderSyncController } from "./useFolderSync";

function CompareModeField(props: { ctrl: FolderSyncController }): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Compare Policy
      </label>
      <select
        value={props.ctrl.compareMode()}
        onChange={(e) => {
          props.ctrl.setCompareMode(e.currentTarget.value as any);
          props.ctrl.setDryRunResult(null);
        }}
        class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"
      >
        <option value="size_mtime">Size &amp; ModTime (Default)</option>
        <option value="size_only">Size Only (--size-only)</option>
        <option value="ignore_existing">Skip Existing (--ignore-existing)</option>
        <option value="update_newer">Skip Newer on Dest (--update)</option>
      </select>
    </div>
  );
}

function DeleteModeField(props: { ctrl: FolderSyncController }): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Delete Extra Destination Files
      </label>
      <select
        value={props.ctrl.deleteMode()}
        onChange={(e) => {
          props.ctrl.setDeleteMode(e.currentTarget.value as any);
          props.ctrl.setDryRunResult(null);
        }}
        class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-indigo-500"
      >
        <option value="after">Delete After (Safest — aborted on IO error)</option>
        <option value="during">Delete During</option>
        <option value="before">Delete Before (Free quota first)</option>
        <option value="never">Never Delete</option>
      </select>
    </div>
  );
}

export function PolicyModeRow(props: { ctrl: FolderSyncController }): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      <CompareModeField ctrl={props.ctrl} />
      <Show when={props.ctrl.mode() === "sync"}>
        <DeleteModeField ctrl={props.ctrl} />
      </Show>
    </div>
  );
}

function PolicyNumberField(props: {
  label: string;
  min: number;
  max?: number;
  value: number;
  onInput: (raw: string) => void;
}): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">{props.label}</label>
      <input
        type="number"
        min={props.min}
        max={props.max}
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        class="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
      />
    </div>
  );
}

function clampRetries(raw: string): number {
  const n = parseInt(raw, 10);
  return Number.isNaN(n) ? 3 : Math.max(0, Math.min(8, n));
}

export function PolicyNumericRow(props: { ctrl: FolderSyncController }): JSX.Element {
  return (
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <PolicyNumberField label="Transfers (1–16)" min={1} max={16} value={props.ctrl.transfers()} onInput={(v) => props.ctrl.setTransfers(Number(v) || 4)} />
      <PolicyNumberField label="Checkers (1–16)" min={1} max={16} value={props.ctrl.checkers()} onInput={(v) => props.ctrl.setCheckers(Number(v) || 4)} />
      <PolicyNumberField label="Max Retries" min={0} max={8} value={props.ctrl.maxRetries()} onInput={(v) => props.ctrl.setMaxRetries(clampRetries(v))} />
      <PolicyNumberField label="Max Delete (0=∞)" min={0} value={props.ctrl.maxDelete()} onInput={(v) => props.ctrl.setMaxDelete(Math.max(0, Number(v) || 0))} />
    </div>
  );
}

function PolicyGlobField(props: {
  label: string;
  value: string;
  placeholder: string;
  onInput: (val: string) => void;
}): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">{props.label}</label>
      <input
        type="text"
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        placeholder={props.placeholder}
        class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
      />
    </div>
  );
}

export function PolicyGlobsRow(props: { ctrl: FolderSyncController }): JSX.Element {
  return (
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <PolicyGlobField
        label="Include Globs (comma separated)"
        value={props.ctrl.includeGlobs()}
        placeholder="e.g. *.mp4, *.mkv (empty = all)"
        onInput={props.ctrl.setIncludeGlobs}
      />
      <PolicyGlobField
        label="Exclude Globs (comma separated)"
        value={props.ctrl.excludeGlobs()}
        placeholder="*.tmp, *.part, .DS_Store"
        onInput={props.ctrl.setExcludeGlobs}
      />
    </div>
  );
}

export function CreateEmptyToggle(props: { ctrl: FolderSyncController }): JSX.Element {
  return (
    <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer select-none">
      <input
        type="checkbox"
        checked={props.ctrl.createEmpty()}
        onChange={(e) => props.ctrl.setCreateEmpty(e.currentTarget.checked)}
        class="accent-indigo-500"
      />
      <span>Mirror empty subdirectories (--create-empty-src-dirs)</span>
    </label>
  );
}
