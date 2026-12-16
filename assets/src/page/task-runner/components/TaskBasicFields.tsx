import { For, Show, type JSX } from "solid-js";
import type { TaskRunnerController } from "../useTaskRunner";

interface TaskBasicFieldsProps {
  runner: TaskRunnerController;
}

export function TaskBasicFields(props: TaskBasicFieldsProps): JSX.Element {
  return (
    <>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Task Name
          </label>
          <input
            type="text"
            value={props.runner.name()}
            onInput={(e) => props.runner.setName(e.currentTarget.value)}
            placeholder="e.g. Watch MEGA Incoming -> Google Drive"
            class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white outline-none focus:border-indigo-500"
          />
        </div>

        <div>
          <label class="block text-[10px] font-bold text-slate-400 uppercase mb-1">
            Execution Schedule
          </label>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => props.runner.setRunMode("watch")}
              class={`px-3 py-2 rounded-xl border font-bold cursor-pointer ${
                props.runner.runMode() === "watch"
                  ? "bg-emerald-500/15 border-emerald-500/50 text-emerald-300"
                  : "bg-slate-900 border-slate-800 text-slate-400"
              }`}
            >
              Watch New Files
            </button>
            <button
              type="button"
              onClick={() => props.runner.setRunMode("once")}
              class={`px-3 py-2 rounded-xl border font-bold cursor-pointer ${
                props.runner.runMode() === "once"
                  ? "bg-indigo-500/20 border-indigo-500/50 text-indigo-300"
                  : "bg-slate-900 border-slate-800 text-slate-400"
              }`}
            >
              1-Time Manual Sync
            </button>
          </div>
        </div>
      </div>

      <Show when={props.runner.runMode() === "watch"}>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
          <div>
            <label class="block text-[10px] font-bold text-emerald-300 uppercase mb-1">
              Check Folder Every (Minutes)
            </label>
            <div class="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={1440}
                value={props.runner.intervalMinutes()}
                onInput={(e) =>
                  props.runner.setIntervalMinutes(Math.max(1, Number(e.currentTarget.value) || 15))
                }
                class="w-24 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-white"
              />
              <For each={[5, 15, 30, 60]}>
                {(m) => (
                  <button
                    type="button"
                    onClick={() => props.runner.setIntervalMinutes(m)}
                    class={`px-2 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                      props.runner.intervalMinutes() === m
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-slate-400 border border-slate-800"
                    }`}
                  >
                    {m}m
                  </button>
                )}
              </For>
            </div>
          </div>
          <div class="flex items-center">
            <label class="inline-flex items-center gap-2 text-slate-200 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={props.runner.enabled()}
                onChange={(e) => props.runner.setEnabled(e.currentTarget.checked)}
                class="accent-emerald-500"
              />
              <span>Watcher Enabled (auto-syncs whenever new files appear)</span>
            </label>
          </div>
        </div>
      </Show>
    </>
  );
}
