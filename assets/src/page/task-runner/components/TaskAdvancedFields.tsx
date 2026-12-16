import type { JSX } from "solid-js";
import { clampInt } from "../helpers";
import type { TaskRunnerController } from "../useTaskRunner";

interface TaskAdvancedFieldsProps {
  runner: TaskRunnerController;
}

export function TaskAdvancedFields(props: TaskAdvancedFieldsProps): JSX.Element {
  return (
    <>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Include Globs
          </label>
          <input
            type="text"
            value={props.runner.includeGlobs()}
            onInput={(e) => props.runner.setIncludeGlobs(e.currentTarget.value)}
            placeholder="*.mp4, *.mkv (empty = all)"
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Exclude Globs
          </label>
          <input
            type="text"
            value={props.runner.excludeGlobs()}
            onInput={(e) => props.runner.setExcludeGlobs(e.currentTarget.value)}
            placeholder="*.tmp, *.part"
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Concurrent Transfers (1–16)
          </label>
          <input
            type="number"
            min={1}
            max={16}
            value={props.runner.transfers()}
            onInput={(e) => props.runner.setTransfers(Number(e.currentTarget.value) || 4)}
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Checkers (1–16)
          </label>
          <input
            type="number"
            min={1}
            max={16}
            value={props.runner.checkers()}
            onInput={(e) => props.runner.setCheckers(Number(e.currentTarget.value) || 4)}
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Max Retries (0–8)
          </label>
          <input
            type="number"
            min={0}
            max={8}
            value={props.runner.maxRetries()}
            onInput={(e) => props.runner.setMaxRetries(clampInt(e.currentTarget.value, 0, 8, 3))}
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Max Delete (0=∞)
          </label>
          <input
            type="number"
            min={0}
            value={props.runner.maxDelete()}
            onInput={(e) => props.runner.setMaxDelete(Math.max(0, Number(e.currentTarget.value) || 0))}
            class="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-white"
          />
        </div>
        <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer pb-1.5 select-none">
          <input
            type="checkbox"
            checked={props.runner.createEmptyDirs()}
            onChange={(e) => props.runner.setCreateEmptyDirs(e.currentTarget.checked)}
            class="accent-indigo-500"
          />
          <span>Mirror empty dirs</span>
        </label>
      </div>
    </>
  );
}
