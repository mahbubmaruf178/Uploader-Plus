import { Show, type JSX } from "solid-js";
import type { DialogItem } from "@/types/app";
import { Icons, type IconFn } from "../Icons";
import type { DialogUiState, ParsedDialogMessage } from "./dialogHelpers";

function DialogCloseButton(props: { onCancel: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => props.onCancel()}
      class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
      aria-label="Close modal"
    >
      {Icons.close("w-4 h-4")}
    </button>
  );
}

export function DialogHeader(props: {
  dialog: DialogItem;
  style: { iconBox: string; icon: IconFn };
  code: string;
  onCancel: () => void;
}): JSX.Element {
  return (
    <div class="p-5 pb-4 flex items-start gap-3.5 border-b border-slate-800/80">
      <div class={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${props.style.iconBox}`}>
        {props.style.icon("w-5 h-5")}
      </div>
      <div class="min-w-0 flex-1">
        <h3 id="up-dialog-title" class="text-sm sm:text-base font-bold text-white leading-snug">{props.dialog.title}</h3>
        <Show when={props.code}>
          <span class="inline-block mt-1 px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] font-mono font-bold text-rose-300">
            {props.code}
          </span>
        </Show>
      </div>
      <DialogCloseButton onCancel={props.onCancel} />
    </div>
  );
}

function DialogTechDetails(props: { prettyJson: string; state: DialogUiState; onCopy: () => void }): JSX.Element {
  return (
    <div class="space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <button type="button" onClick={() => props.state.toggleRaw()} class="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer">
          {props.state.showRaw() ? "Hide technical details" : "Show technical details"}
        </button>
        <button type="button" onClick={() => props.onCopy()} class="text-[11px] font-semibold text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer">
          {props.state.copied() ? Icons.check("w-3 h-3 text-emerald-400") : Icons.copy("w-3 h-3")}
          <span>{props.state.copied() ? "Copied" : "Copy Error"}</span>
        </button>
      </div>
      <Show when={props.state.showRaw()}>
        <pre class="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[10.5px] font-mono text-slate-300 overflow-x-auto max-h-48 whitespace-pre-wrap break-all select-text">
          {props.prettyJson}
        </pre>
      </Show>
    </div>
  );
}

export function DialogBody(props: {
  dialog: DialogItem;
  parsed: ParsedDialogMessage;
  state: DialogUiState;
  onCopy: () => void;
}): JSX.Element {
  return (
    <div class="p-5 space-y-3 text-xs">
      <Show when={props.parsed.headline}>
        <p class="text-slate-200 leading-relaxed break-words font-medium">{props.parsed.headline}</p>
      </Show>
      <Show when={props.parsed.summary}>
        <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 font-semibold leading-relaxed break-words">{props.parsed.summary}</div>
      </Show>
      <Show when={props.parsed.prettyJson}>
        <DialogTechDetails prettyJson={props.parsed.prettyJson} state={props.state} onCopy={props.onCopy} />
      </Show>
      <Show when={props.dialog.type === "prompt"}>
        <input
          ref={props.state.setInputRef}
          type="text"
          value={props.state.inputVal()}
          onInput={(e) => props.state.setInputVal(e.currentTarget.value)}
          placeholder={props.dialog.placeholder || "Enter value..."}
          class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs font-medium outline-none focus:border-indigo-500"
        />
      </Show>
    </div>
  );
}

export function DialogBackdrop(props: { onCancel: () => void; children: JSX.Element }): JSX.Element {
  return (
    <div
      class="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-labelledby="up-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onCancel();
      }}
    >
      {props.children}
    </div>
  );
}

export function DialogFooter(props: {
  dialog: DialogItem;
  confirmBtnClass: string;
  confirmBtnRef: (el: HTMLButtonElement) => void;
  onCancel: () => void;
}): JSX.Element {
  return (
    <div class="px-5 py-3.5 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-end gap-2">
      <Show when={props.dialog.type !== "alert"}>
        <button
          type="button"
          onClick={() => props.onCancel()}
          class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
        >
          {props.dialog.cancelText}
        </button>
      </Show>
      <button
        ref={props.confirmBtnRef}
        type="submit"
        class={`px-4 py-2 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer ${props.confirmBtnClass}`}
      >
        {props.dialog.confirmText || "OK"}
      </button>
    </div>
  );
}
