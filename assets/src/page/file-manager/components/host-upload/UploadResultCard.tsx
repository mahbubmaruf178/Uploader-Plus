import { Show, createSignal, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";

function CopyLinkButton(props: { text: string }): JSX.Element {
  const [copied, setCopied] = createSignal(false);
  const copy = () => {
    if (!props.text) return;
    void navigator.clipboard.writeText(props.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={copy}
      class="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors shrink-0 cursor-pointer inline-flex items-center gap-1"
    >
      <Show when={copied()} fallback="Copy Link">
        <span class="inline-flex items-center gap-1">{Icons.check("w-3.5 h-3.5")} Copied!</span>
      </Show>
    </button>
  );
}

export function UploadResultCard(props: { linkText: string }): JSX.Element {
  return (
    <div class="bg-emerald-500/10 border border-emerald-500/30 p-4 rounded-xl space-y-3">
      <div class="flex items-center gap-2 text-emerald-400 text-xs font-bold">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
        </svg>
        <span>Upload Complete! Video Watch Link:</span>
      </div>
      <div class="flex items-center gap-2">
        <input
          type="text"
          readonly
          value={props.linkText}
          class="flex-1 bg-slate-950 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-emerald-300 font-mono focus:outline-none"
        />
        <CopyLinkButton text={props.linkText} />
      </div>
    </div>
  );
}
