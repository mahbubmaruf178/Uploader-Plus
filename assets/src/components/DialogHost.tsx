import { Show, createEffect, createSignal, onCleanup, type JSX } from "solid-js";
import { Icons, type IconFn } from "./Icons";
import { activeDialogSignal, closeActiveDialog } from "@/lib/dialog";

function parseFormattedMessage(raw: any) {
  const text = String(raw ?? "").trim();
  const braceIdx = text.indexOf("{");
  if (braceIdx >= 0) {
    const prefix = text.slice(0, braceIdx).replace(/:\s*$/, "").trim();
    const jsonPart = text.slice(braceIdx).trim();
    try {
      const parsed = JSON.parse(jsonPart);
      const summary =
        parsed?.error?.message ||
        parsed?.message ||
        parsed?.error_description ||
        (typeof parsed?.error === "string" ? parsed.error : "") ||
        "";
      const code = parsed?.error?.code || parsed?.code || "";
      return {
        headline: prefix || summary || text,
        summary: summary && summary !== prefix ? summary : "",
        code: code ? String(code) : "",
        prettyJson: JSON.stringify(parsed, null, 2),
        raw: text,
      };
    } catch (_) {}
  }
  return {
    headline: text,
    summary: "",
    code: "",
    prettyJson: "",
    raw: text,
  };
}

const VARIANT_STYLES: Record<string, { iconBox: string; confirmBtn: string; icon: IconFn }> = {
  error: {
    iconBox: "bg-rose-500/15 border-rose-500/30 text-rose-400",
    confirmBtn: "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20",
    icon: Icons.alertTriangle,
  },
  danger: {
    iconBox: "bg-rose-500/15 border-rose-500/30 text-rose-400",
    confirmBtn: "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20",
    icon: Icons.trash,
  },
  warning: {
    iconBox: "bg-amber-500/15 border-amber-500/30 text-amber-400",
    confirmBtn: "bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/20",
    icon: Icons.alert,
  },
  success: {
    iconBox: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
    confirmBtn: "bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20",
    icon: Icons.checkCircle,
  },
  info: {
    iconBox: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400",
    confirmBtn: "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/20",
    icon: Icons.info,
  },
};

export function DialogHost(): JSX.Element {
  const [inputVal, setInputVal] = createSignal("");
  const [copied, setCopied] = createSignal(false);
  const [showRaw, setShowRaw] = createSignal(false);
  let inputRef: HTMLInputElement | undefined;
  let confirmBtnRef: HTMLButtonElement | undefined;

  createEffect(() => {
    const dialog = activeDialogSignal.value;
    if (!dialog) return;
    setInputVal(dialog.defaultValue ?? "");
    setCopied(false);
    setShowRaw(false);

    const timer = setTimeout(() => {
      if (dialog.type === "prompt" && inputRef) {
        inputRef.focus();
        inputRef.select();
      } else if (confirmBtnRef) {
        confirmBtnRef.focus();
      }
    }, 30);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (dialog.type === "alert") closeActiveDialog(undefined);
        else if (dialog.type === "confirm") closeActiveDialog(false);
        else closeActiveDialog(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    });
  });

  return (
    <Show when={activeDialogSignal.value}>
      {(dialog) => {
        const style = () => VARIANT_STYLES[dialog().variant] || VARIANT_STYLES.info;
        const parsed = () => parseFormattedMessage(dialog().message);

        const handleCancel = () => {
          const d = dialog();
          if (d.type === "alert") closeActiveDialog(undefined);
          else if (d.type === "confirm") closeActiveDialog(false);
          else closeActiveDialog(null);
        };

        const handleConfirm = (e: SubmitEvent) => {
          e.preventDefault();
          const d = dialog();
          if (d.type === "alert") closeActiveDialog(undefined);
          else if (d.type === "confirm") closeActiveDialog(true);
          else closeActiveDialog(inputVal().trim() ? inputVal().trim() : null);
        };

        const handleCopy = () => {
          try {
            void navigator.clipboard.writeText(parsed().raw);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          } catch (_) {}
        };

        return (
          <div
            class="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
            role="dialog"
            aria-modal="true"
            aria-labelledby="up-dialog-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCancel();
            }}
          >
            <form
              onSubmit={handleConfirm}
              class="w-full max-w-md bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-scaleUp"
            >
              <div class="p-5 pb-4 flex items-start gap-3.5 border-b border-slate-800/80">
                <div class={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${style().iconBox}`}>
                  {style().icon("w-5 h-5")}
                </div>
                <div class="min-w-0 flex-1">
                  <h3 id="up-dialog-title" class="text-sm sm:text-base font-bold text-white leading-snug">
                    {dialog().title}
                  </h3>
                  <Show when={parsed().code}>
                    <span class="inline-block mt-1 px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] font-mono font-bold text-rose-300">
                      {parsed().code}
                    </span>
                  </Show>
                </div>
                <button
                  type="button"
                  onClick={handleCancel}
                  class="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  {Icons.close("w-4 h-4")}
                </button>
              </div>

              <div class="p-5 space-y-3 text-xs">
                <Show when={parsed().headline}>
                  <p class="text-slate-200 leading-relaxed break-words font-medium">{parsed().headline}</p>
                </Show>

                <Show when={parsed().summary}>
                  <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 font-semibold leading-relaxed break-words">
                    {parsed().summary}
                  </div>
                </Show>

                <Show when={parsed().prettyJson}>
                  <div class="space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRaw((v) => !v)}
                        class="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
                      >
                        {showRaw() ? "Hide technical details" : "Show technical details"}
                      </button>
                      <button
                        type="button"
                        onClick={handleCopy}
                        class="text-[11px] font-semibold text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copied() ? Icons.check("w-3 h-3 text-emerald-400") : Icons.copy("w-3 h-3")}
                        <span>{copied() ? "Copied" : "Copy Error"}</span>
                      </button>
                    </div>
                    <Show when={showRaw()}>
                      <pre class="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[10.5px] font-mono text-slate-300 overflow-x-auto max-h-48 whitespace-pre-wrap break-all select-text">
                        {parsed().prettyJson}
                      </pre>
                    </Show>
                  </div>
                </Show>

                <Show when={dialog().type === "prompt"}>
                  <input
                    ref={inputRef}
                    type="text"
                    value={inputVal()}
                    onInput={(e) => setInputVal(e.currentTarget.value)}
                    placeholder={dialog().placeholder || "Enter value..."}
                    class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 text-xs font-medium outline-none focus:border-indigo-500"
                  />
                </Show>
              </div>

              <div class="px-5 py-3.5 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-end gap-2">
                <Show when={dialog().type !== "alert"}>
                  <button
                    type="button"
                    onClick={handleCancel}
                    class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {dialog().cancelText}
                  </button>
                </Show>
                <button
                  ref={confirmBtnRef}
                  type="submit"
                  class={`px-4 py-2 rounded-xl text-xs font-bold shadow-md transition-all cursor-pointer ${style().confirmBtn}`}
                >
                  {dialog().confirmText || "OK"}
                </button>
              </div>
            </form>
          </div>
        );
      }}
    </Show>
  );
}

export default DialogHost;
