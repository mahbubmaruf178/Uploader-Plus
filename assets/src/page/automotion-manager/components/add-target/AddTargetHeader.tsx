import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { newTargetDraftSignal, showAddTargetFormSignal } from "../../signals";
import { updateNewTargetDraft } from "./useAddTarget";

export function AddTargetHeader(): JSX.Element {
  return (
    <div class="flex items-center justify-between">
      <span class="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
        {Icons.plus("w-3.5 h-3.5")} <span>Add New Target Rule</span>
      </span>
      <div class="flex items-center gap-3">
        <label class="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
          <input
            type="checkbox"
            checked={newTargetDraftSignal.value.enabled !== false}
            onChange={(e) => updateNewTargetDraft({ enabled: e.currentTarget.checked })}
          />
          <span>Enabled</span>
        </label>
        <button
          type="button"
          onClick={() => {
            showAddTargetFormSignal.value = false;
          }}
          class="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
        >
          {Icons.close("w-3.5 h-3.5")} <span>Cancel</span>
        </button>
      </div>
    </div>
  );
}
