import type { AutoMotionTarget } from "@/types/app";
import { normalizeExts } from "../../helpers";
import {
  accountsSignal,
  configuredHostsComputed,
  newTargetDraftSignal,
  newTargetNewExtSignal,
  showToast,
} from "../../signals";

export function updateNewTargetDraft(patch: Partial<AutoMotionTarget>): void {
  newTargetDraftSignal.value = { ...newTargetDraftSignal.value, ...patch };
}

export function addNewTargetExt(): void {
  const raw = newTargetNewExtSignal.value || "";
  const clean = String(raw).trim().toLowerCase().replace(/^\./, "");
  if (!clean) return;
  const curr = normalizeExts(newTargetDraftSignal.value.extensions);
  if (!curr.includes(clean)) {
    updateNewTargetDraft({ extensions: [...curr, clean] });
  }
  newTargetNewExtSignal.value = "";
}

export function removeNewTargetExt(ext: string): void {
  const curr = normalizeExts(newTargetDraftSignal.value.extensions);
  if (curr.length <= 1) {
    showToast("At least one extension is required per target", "error");
    return;
  }
  updateNewTargetDraft({ extensions: curr.filter((x) => x !== ext) });
}

export function getAccountsForHost(host: string) {
  const lower = host.toLowerCase();
  return accountsSignal.value.filter((a) => a.host?.toLowerCase() === lower);
}

export function useAddTarget() {
  const draft = () => newTargetDraftSignal.value;
  const configuredHosts = () => configuredHostsComputed.value;
  const hostAccounts = () => getAccountsForHost(draft().host);
  const fallbackHostAccounts = () => getAccountsForHost(draft().fallback_host || "");

  return {
    draft,
    accounts: () => accountsSignal.value,
    configuredHosts,
    hostAccounts,
    fallbackHostAccounts,
  };
}
