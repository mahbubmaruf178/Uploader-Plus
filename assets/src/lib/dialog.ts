import { signal } from "./signal";
import type { DialogItem } from "@/types/app";

export const activeDialogSignal = signal<DialogItem | null>(null);

const dialogQueue: DialogItem[] = [];
let dialogSeq = 0;

function enqueueDialog<T = any>(spec: Partial<DialogItem>): Promise<T> {
  return new Promise((resolve) => {
    const item: DialogItem = {
      id: ++dialogSeq,
      type: spec.type || "alert",
      variant: spec.variant || "info",
      title: spec.title || "",
      message: String(spec.message ?? ""),
      placeholder: spec.placeholder || "",
      defaultValue: spec.defaultValue ?? "",
      confirmText: spec.confirmText || "",
      cancelText: spec.cancelText || "Cancel",
      resolve,
    };

    if (!activeDialogSignal.value) {
      activeDialogSignal.value = item;
    } else {
      dialogQueue.push(item);
    }
  });
}

export function closeActiveDialog(result: any): void {
  const current = activeDialogSignal.value;
  if (!current) return;

  activeDialogSignal.value = dialogQueue.length > 0 ? dialogQueue.shift() || null : null;
  try {
    current.resolve(result);
  } catch (_) {}
}

export function showAlert(
  opts:
    | string
    | {
        title?: string;
        message: string;
        variant?: "info" | "success" | "warning" | "error";
        confirmText?: string;
      }
): Promise<void> {
  const normalized = typeof opts === "string" ? { message: opts } : opts || { message: "" };
  const msg = String(normalized.message ?? "");
  const inferredVariant =
    normalized.variant ||
    (/\b(error|failed|denied|invalid|unauthorized|quota)\b/i.test(msg) ? "error" : "info");
  return enqueueDialog<void>({
    type: "alert",
    variant: inferredVariant,
    title:
      normalized.title ||
      (inferredVariant === "error" ? "Error" : inferredVariant === "success" ? "Success" : "Notice"),
    message: msg,
    confirmText: normalized.confirmText || "OK",
  });
}

export function showConfirm(
  opts:
    | string
    | {
        title?: string;
        message: string;
        variant?: "info" | "warning" | "danger";
        confirmText?: string;
        cancelText?: string;
      }
): Promise<boolean> {
  const normalized = typeof opts === "string" ? { message: opts } : opts || { message: "" };
  return enqueueDialog<boolean>({
    type: "confirm",
    variant: normalized.variant || "warning",
    title: normalized.title || "Confirm Action",
    message: String(normalized.message ?? ""),
    confirmText: normalized.confirmText || "Confirm",
    cancelText: normalized.cancelText || "Cancel",
  });
}

export function showPrompt(
  opts:
    | string
    | {
        title?: string;
        message?: string;
        variant?: "info" | "success" | "warning" | "error" | "danger";
        placeholder?: string;
        defaultValue?: string;
        confirmText?: string;
        cancelText?: string;
      }
): Promise<string | null> {
  const normalized = typeof opts === "string" ? { title: opts, message: "" } : opts || {};
  return enqueueDialog<string | null>({
    type: "prompt",
    variant: normalized.variant || "info",
    title: normalized.title || "Enter Value",
    message: String(normalized.message ?? ""),
    placeholder: normalized.placeholder || "",
    defaultValue: normalized.defaultValue ?? "",
    confirmText: normalized.confirmText || "Submit",
    cancelText: normalized.cancelText || "Cancel",
  });
}

export function installCustomAlertOverride(): void {
  if (typeof window === "undefined") return;
  window.alert = (msg?: any) => {
    void showAlert({ message: String(msg ?? "") });
  };
}
