import type { JSX } from "solid-js";

export function LimitsModalFooter(props: { loading: boolean; onSave: () => void; onClose: () => void }): JSX.Element {
  return (
    <div class="flex gap-3 pt-2">
      <button
        disabled={props.loading}
        onClick={() => props.onSave()}
        class="flex-1 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 cursor-pointer"
      >
        {props.loading ? "Loading Current Limits..." : "Apply Limits & Queue"}
      </button>
      <button onClick={() => props.onClose()} class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors">
        Cancel
      </button>
    </div>
  );
}
