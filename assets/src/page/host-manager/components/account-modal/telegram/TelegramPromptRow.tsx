import type { JSX } from "solid-js";
import { resetTelegramAuthFlow } from "../../../signals";

export interface TelegramPromptRowProps {
  type: "text" | "password";
  placeholder: string;
  value: string;
  inputClass: string;
  verifying: boolean;
  submitLabel: string;
  verifyingLabel: string;
  onInput: (value: string) => void;
  onSubmit: () => void;
}

function handleEnterSubmit(e: KeyboardEvent, verifying: boolean, onSubmit: () => void) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  if (!verifying) onSubmit();
}

export function TelegramPromptRow(props: TelegramPromptRowProps): JSX.Element {
  return (
    <div class="flex gap-2">
      <input
        type={props.type}
        placeholder={props.placeholder}
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        onKeyDown={(e) => handleEnterSubmit(e, props.verifying, props.onSubmit)}
        class={`flex-1 py-1.5 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-100 text-xs focus:border-sky-500 outline-none ${props.inputClass}`}
      />
      <button
        type="button"
        disabled={props.verifying}
        onClick={() => props.onSubmit()}
        class="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-bold transition-colors"
      >
        {props.verifying ? props.verifyingLabel : props.submitLabel}
      </button>
      <button type="button" onClick={() => resetTelegramAuthFlow()} class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold">
        Cancel
      </button>
    </div>
  );
}
