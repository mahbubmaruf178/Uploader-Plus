import { For, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { normalizeExts } from "../../helpers";
import { newTargetDraftSignal, newTargetNewExtSignal } from "../../signals";
import { addNewTargetExt, removeNewTargetExt } from "./useAddTarget";

function ExtTagPill(props: { ext: string }): JSX.Element {
  return (
    <span class="am-tag">
      <span class="am-tag-dot" />
      <span class="font-mono uppercase font-bold text-xs">.{props.ext}</span>
      <button
        type="button"
        onClick={() => removeNewTargetExt(props.ext)}
        class="am-tag-close flex items-center justify-center"
      >
        {Icons.close("w-2.5 h-2.5")}
      </button>
    </span>
  );
}

function ExtInputRow(): JSX.Element {
  return (
    <div class="flex items-center gap-1.5">
      <input
        type="text"
        placeholder="Add ext..."
        value={newTargetNewExtSignal.value}
        onInput={(e) => {
          newTargetNewExtSignal.value = e.currentTarget.value;
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            addNewTargetExt();
          }
        }}
        class="am-tag-input"
      />
      <button
        type="button"
        onClick={addNewTargetExt}
        class="px-2 py-0.5 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded cursor-pointer flex items-center"
      >
        {Icons.plus("w-3 h-3")}
      </button>
    </div>
  );
}

export function AddTargetExtensions(): JSX.Element {
  return (
    <div>
      <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
        Extensions for this Target
      </label>
      <div class="am-tag-container">
        <For each={normalizeExts(newTargetDraftSignal.value.extensions)}>
          {(ext) => <ExtTagPill ext={ext} />}
        </For>
        <ExtInputRow />
      </div>
    </div>
  );
}
