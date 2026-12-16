import { For, type JSX } from "solid-js";
import type { CompareMode, SyncMode } from "../types";
import type { TaskRunnerController } from "../useTaskRunner";

interface TaskDestSectionProps {
  runner: TaskRunnerController;
}

export function TaskDestSection(props: TaskDestSectionProps): JSX.Element {
  return (
    <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
      <div class="font-bold text-emerald-300 uppercase text-[10px] tracking-wider">
        Destination Cloud Folder
      </div>
      <select
        value={props.runner.dstAccountKey()}
        onChange={(e) => props.runner.setDstAccountKey(e.currentTarget.value)}
        class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white"
      >
        <For each={props.runner.dstAccountOptions()}>
          {(a) => (
            <option value={a.key} selected={a.key === props.runner.dstAccountKey()}>
              {a.label}
            </option>
          )}
        </For>
      </select>

      <input
        type="text"
        value={props.runner.dstFolderId()}
        onInput={(e) => props.runner.setDstFolderId(e.currentTarget.value)}
        placeholder="Destination Parent Folder ID (empty = root)"
        class="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-white"
      />

      <div class="grid grid-cols-2 gap-2">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Sync Mode
          </label>
          <select
            value={props.runner.syncMode()}
            onChange={(e) => {
              const val = e.currentTarget.value as SyncMode;
              props.runner.setSyncMode(val);
              props.runner.setDeleteMode(val === "sync" ? "after" : "never");
            }}
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
          >
            <option value="copy">Copy New Only (Safe)</option>
            <option value="sync">Sync Mirror (Delete Extra)</option>
            <option value="move">Move (Delete Source)</option>
          </select>
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Compare Policy
          </label>
          <select
            value={props.runner.compareMode()}
            onChange={(e) => props.runner.setCompareMode(e.currentTarget.value as CompareMode)}
            class="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-white"
          >
            <option value="size_mtime">Size &amp; ModTime</option>
            <option value="size_only">Size Only</option>
            <option value="ignore_existing">Skip Existing</option>
            <option value="update_newer">Skip Newer on Dest</option>
          </select>
        </div>
      </div>
    </div>
  );
}
