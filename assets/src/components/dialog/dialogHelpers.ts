import { createEffect, createSignal, onCleanup } from "solid-js";
import { Icons, type IconFn } from "../Icons";
import { activeDialogSignal, closeActiveDialog } from "@/lib/dialog";
import type { DialogItem } from "@/types/app";

export interface ParsedDialogMessage {
  headline: string;
  summary: string;
  code: string;
  prettyJson: string;
  raw: string;
}

export const VARIANT_STYLES: Record<string, { iconBox: string; confirmBtn: string; icon: IconFn }> = {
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

function parseJsonPayload(text: string, prefix: string, jsonPart: string): ParsedDialogMessage | null {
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
  } catch (_) {
    return null;
  }
}

export function parseFormattedMessage(raw: any): ParsedDialogMessage {
  const text = String(raw ?? "").trim();
  const braceIdx = text.indexOf("{");
  if (braceIdx >= 0) {
    const prefix = text.slice(0, braceIdx).replace(/:\s*$/, "").trim();
    const parsed = parseJsonPayload(text, prefix, text.slice(braceIdx).trim());
    if (parsed) return parsed;
  }
  return { headline: text, summary: "", code: "", prettyJson: "", raw: text };
}

export function dismissDialog(type: DialogItem["type"]): void {
  if (type === "alert") closeActiveDialog(undefined);
  else if (type === "confirm") closeActiveDialog(false);
  else closeActiveDialog(null);
}

export function confirmDialog(type: DialogItem["type"], inputVal: string): void {
  if (type === "alert") closeActiveDialog(undefined);
  else if (type === "confirm") closeActiveDialog(true);
  else closeActiveDialog(inputVal.trim() ? inputVal.trim() : null);
}

function focusDialogTarget(
  type: DialogItem["type"],
  getInput: () => HTMLInputElement | undefined,
  getConfirm: () => HTMLButtonElement | undefined
): void {
  const inputEl = getInput();
  if (type === "prompt" && inputEl) {
    inputEl.focus();
    inputEl.select();
  } else {
    getConfirm()?.focus();
  }
}

export function useDialogState() {
  const [inputVal, setInputVal] = createSignal("");
  const [copied, setCopied] = createSignal(false);
  const [showRaw, setShowRaw] = createSignal(false);
  let inputRef: HTMLInputElement | undefined;
  let confirmBtnRef: HTMLButtonElement | undefined;

  useDialogLifecycle({
    resetUi: (val) => {
      setInputVal(val);
      setCopied(false);
      setShowRaw(false);
    },
    getInput: () => inputRef,
    getConfirm: () => confirmBtnRef,
  });

  return {
    inputVal,
    setInputVal,
    copied,
    setCopied,
    showRaw,
    toggleRaw: () => setShowRaw((v) => !v),
    setInputRef: (el: HTMLInputElement) => { inputRef = el; },
    setConfirmRef: (el: HTMLButtonElement) => { confirmBtnRef = el; },
  };
}

export type DialogUiState = ReturnType<typeof useDialogState>;

export function useDialogLifecycle(opts: {
  resetUi: (defaultValue: string) => void;
  getInput: () => HTMLInputElement | undefined;
  getConfirm: () => HTMLButtonElement | undefined;
}): void {
  createEffect(() => {
    const dialog = activeDialogSignal.value;
    if (!dialog) return;
    opts.resetUi(dialog.defaultValue ?? "");
    const timer = setTimeout(() => focusDialogTarget(dialog.type, opts.getInput, opts.getConfirm), 30);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismissDialog(dialog.type);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    });
  });
}
