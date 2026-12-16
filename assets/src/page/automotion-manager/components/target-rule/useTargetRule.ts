import { Icons } from "@/components/Icons";
import type { AutoMotionTarget } from "@/types/app";
import { getAvailableHosts, normalizeExts } from "../../helpers";
import {
  accountsSignal,
  configuredHostsComputed,
  editingTargetDraftSignal,
  editingTargetIdxSignal,
  editTargetNewExtSignal,
  showToast,
} from "../../signals";

export function getSelectableHosts(activeHost: string) {
  const configured = configuredHostsComputed.value;
  const currentId = activeHost.toLowerCase();
  if (!currentId || configured.some((h) => h.id === currentId)) return configured;
  const fallbackMeta = getAvailableHosts().find((h) => h.id === currentId);
  return [
    ...configured,
    {
      id: currentId,
      name: `${fallbackMeta ? fallbackMeta.name : currentId} (Not Configured)`,
      icon: fallbackMeta ? fallbackMeta.icon : Icons.cloud,
    },
  ];
}

export function addDraftExtension(): void {
  const draft = editingTargetDraftSignal.value;
  if (!draft) return;
  const clean = String(editTargetNewExtSignal.value || "").trim().toLowerCase().replace(/^\./, "");
  if (!clean) return;
  const curr = normalizeExts(draft.extensions);
  if (!curr.includes(clean)) {
    editingTargetDraftSignal.value = { ...draft, extensions: [...curr, clean] };
  }
  editTargetNewExtSignal.value = "";
}

export function removeDraftExtension(ext: string): void {
  const draft = editingTargetDraftSignal.value;
  if (!draft) return;
  const curr = normalizeExts(draft.extensions);
  if (curr.length <= 1) {
    showToast("At least one extension is required per target", "error");
    return;
  }
  editingTargetDraftSignal.value = { ...draft, extensions: curr.filter((x) => x !== ext) };
}

export function useTargetRule(getIdx: () => number, getTarget: () => AutoMotionTarget) {
  const editingDraft = () => editingTargetDraftSignal.value;
  const isEditing = () => editingTargetIdxSignal.value === getIdx() && !!editingDraft();
  const accounts = () => accountsSignal.value;
  const activeHost = () => {
    const draft = editingDraft();
    return isEditing() && draft ? draft.host : getTarget().host || "doodstream";
  };
  const hostAccounts = () =>
    accounts().filter((a) => a.host?.toLowerCase() === activeHost().toLowerCase());
  const fallbackHostAccounts = () => {
    const fb = editingDraft()?.fallback_host || "";
    return accounts().filter((a) => a.host?.toLowerCase() === fb.toLowerCase());
  };
  const isHostConfigured = () => {
    const h = String(getTarget().host || "").trim().toLowerCase();
    return configuredHostsComputed.value.some((c) => c.id === h);
  };
  return { editingDraft, isEditing, accounts, activeHost, hostAccounts, fallbackHostAccounts, isHostConfigured };
}
