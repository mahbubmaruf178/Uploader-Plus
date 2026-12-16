import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { TaskRunnerController } from "../useTaskRunner";
import { TaskAdvancedFields } from "./TaskAdvancedFields";
import { TaskBasicFields } from "./TaskBasicFields";
import { TaskDestSection } from "./TaskDestSection";
import { TaskSourceSection } from "./TaskSourceSection";

interface TaskFormModalProps {
  runner: TaskRunnerController;
}

export function TaskFormModal(props: TaskFormModalProps): JSX.Element {
  return (
    <Show when={props.runner.showForm()}>
      <form
        ref={(el) => props.runner.setFormRef(el)}
        onSubmit={(e) => void props.runner.handleSaveTask(e)}
        class="bg-[#0D1424] border border-indigo-500/40 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 text-xs"
      >
        <div class="flex items-center justify-between pb-3 border-b border-slate-800">
          <h2 class="text-sm font-bold text-white">
            {props.runner.editingId() ? "Edit Folder Sync Task" : "Create New Folder Sync Task"}
          </h2>
          <button
            type="button"
            onClick={() => props.runner.closeForm()}
            class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            {Icons.close("w-4 h-4")}
          </button>
        </div>

        <TaskBasicFields runner={props.runner} />

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <TaskSourceSection runner={props.runner} />
          <TaskDestSection runner={props.runner} />
        </div>

        <TaskAdvancedFields runner={props.runner} />

        <div class="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
          <Show when={!props.runner.editingId()}>
            <label class="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={props.runner.runImmediately()}
                onChange={(e) => props.runner.setRunImmediately(e.currentTarget.checked)}
                class="accent-indigo-500"
              />
              <span>Run initial sync immediately after saving</span>
            </label>
          </Show>
          <div class="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => props.runner.closeForm()}
              class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={props.runner.saving()}
              class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-md cursor-pointer disabled:opacity-50"
            >
              {props.runner.saving()
                ? "Saving..."
                : props.runner.editingId()
                  ? "Update Task"
                  : "Save Task"}
            </button>
          </div>
        </div>
      </form>
    </Show>
  );
}
