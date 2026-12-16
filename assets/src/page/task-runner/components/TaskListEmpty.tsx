import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

interface TaskListEmptyProps {
  onCreateFirst: () => void;
}

export function TaskListEmpty(props: TaskListEmptyProps): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-dashed border-slate-800 rounded-2xl p-12 text-center space-y-3">
      <div class="text-indigo-400 flex justify-center">{Icons.refresh("w-9 h-9")}</div>
      <h3 class="text-sm font-bold text-white">No Folder Sync Tasks Yet</h3>
      <p class="text-xs text-slate-400 max-w-md mx-auto">
        Add a task to watch a cloud folder and automatically copy newly added files to another
        cloud, or save reusable 1-time folder sync jobs.
      </p>
      <button
        type="button"
        onClick={() => props.onCreateFirst()}
        class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
      >
        + Create First Sync Task
      </button>
    </div>
  );
}
