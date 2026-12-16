import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  configuredHostsComputed,
  showAddTargetFormSignal,
  submitAddTargetForm,
} from "../signals";
import { AddTargetHeader } from "./add-target/AddTargetHeader";
import { AddTargetPrimaryFields } from "./add-target/AddTargetPrimaryFields";
import { AddTargetExtensions } from "./add-target/AddTargetExtensions";
import { AddTargetFailover } from "./add-target/AddTargetFailover";

function AddTargetSubmitRow(): JSX.Element {
  return (
    <div class="flex justify-end">
      <button
        type="button"
        disabled={configuredHostsComputed.value.length === 0}
        onClick={submitAddTargetForm}
        class="py-2 px-4 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-colors cursor-pointer flex items-center gap-1.5"
      >
        {Icons.check("w-3.5 h-3.5")} <span>Add Target to List</span>
      </button>
    </div>
  );
}

export default function AddTargetPanel(): JSX.Element {
  return (
    <Show when={showAddTargetFormSignal.value}>
      <div class="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/40 space-y-3 animate-fadeIn">
        <AddTargetHeader />
        <AddTargetPrimaryFields />
        <AddTargetExtensions />
        <AddTargetFailover />
        <AddTargetSubmitRow />
      </div>
    </Show>
  );
}
