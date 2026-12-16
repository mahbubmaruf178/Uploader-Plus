import { createEffect, createSelector, createSignal, onCleanup } from "solid-js";
import type { DiffFilter, PaneEntry, PaneSource } from "./diff";
import { loadPersistedState, savePersistedState, type BreadcrumbNode } from "./persistence";
import type { AccountOption, ActiveTransferBanner, ToastMessage } from "./types";
import type { RecursiveSyncModalConfig } from "./components/RecursiveSyncModal";

function createPaneSideSignals(initialSource: PaneSource, initialStack: BreadcrumbNode[]) {
  const [source, setSource] = createSignal<PaneSource>(initialSource);
  const [stack, setStack] = createSignal<BreadcrumbNode[]>(initialStack);
  const [absPath, setAbsPath] = createSignal("");
  const [entries, setEntries] = createSignal<PaneEntry[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  return { source, setSource, stack, setStack, absPath, setAbsPath, entries, setEntries, loading, setLoading, error, setError };
}

function createFilterAndSelectionSignals(initialLockstep: boolean) {
  const [lockstep, setLockstep] = createSignal(initialLockstep);
  const [diffFilter, setDiffFilter] = createSignal<DiffFilter>("all");
  const [searchQuery, setSearchQuery] = createSignal("");
  const [selectedKeys, setSelectedKeys] = createSignal<Set<string>>(new Set());
  const [busyRowKey, setBusyRowKey] = createSignal<string | null>(null);
  const isRowSelected = createSelector<Set<string>, string>(selectedKeys, (key, set) =>
    Boolean(set?.has(key))
  );
  const isRowBusy = createSelector(busyRowKey);
  return {
    lockstep, setLockstep, diffFilter, setDiffFilter, searchQuery, setSearchQuery,
    selectedKeys, setSelectedKeys, setBusyRowKey, isRowSelected, isRowBusy,
  };
}

function createTimerController() {
  let disposed = false;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const refreshTimers = new Set<ReturnType<typeof setTimeout>>();
  const [toast, setToast] = createSignal<ToastMessage | null>(null);
  const scheduleDelayedRefresh = (fn: () => void, delayMs = 1200) => {
    const timer = setTimeout(() => {
      refreshTimers.delete(timer);
      if (!disposed) fn();
    }, delayMs);
    refreshTimers.add(timer);
  };
  const showToast = (text: string, kind: "ok" | "error" | "info" = "ok") => {
    setToast({ text, kind });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(null), 4200);
  };
  onCleanup(() => {
    disposed = true;
    if (toastTimer) clearTimeout(toastTimer);
    for (const timer of refreshTimers) clearTimeout(timer);
    refreshTimers.clear();
  });
  return { isDisposed: () => disposed, toast, setToast, showToast, scheduleDelayedRefresh };
}

type SideSignals = ReturnType<typeof createPaneSideSignals>;

function mapPaneSignals(left: SideSignals, right: SideSignals) {
  return {
    leftSource: left.source, setLeftSource: left.setSource, leftStack: left.stack, setLeftStack: left.setStack,
    leftAbsPath: left.absPath, setLeftAbsPath: left.setAbsPath, leftEntries: left.entries, setLeftEntries: left.setEntries,
    leftLoading: left.loading, setLeftLoading: left.setLoading, leftError: left.error, setLeftError: left.setError,
    rightSource: right.source, setRightSource: right.setSource, rightStack: right.stack, setRightStack: right.setStack,
    rightAbsPath: right.absPath, setRightAbsPath: right.setAbsPath, rightEntries: right.entries, setRightEntries: right.setEntries,
    rightLoading: right.loading, setRightLoading: right.setLoading, rightError: right.error, setRightError: right.setError,
  };
}

export function createCompareState() {
  const persisted = loadPersistedState();
  const [accountOptions, setAccountOptions] = createSignal<AccountOption[]>([
    { value: "local", label: "Local Computer (Downloads Root)", source: { kind: "local" } },
  ]);
  const left = createPaneSideSignals(persisted?.leftSource ?? { kind: "local" }, persisted?.leftStack ?? [{ id: "", name: "Root" }]);
  const right = createPaneSideSignals(persisted?.rightSource ?? { kind: "local" }, persisted?.rightStack ?? [{ id: "", name: "Root" }]);
  const ui = createFilterAndSelectionSignals(persisted?.lockstep ?? true);
  const timers = createTimerController();
  const [banner, setBanner] = createSignal<ActiveTransferBanner | null>(null);
  const [syncModalConfig, setSyncModalConfig] = createSignal<RecursiveSyncModalConfig | null>(null);

  createEffect(() => {
    savePersistedState({
      leftSource: left.source(), leftStack: left.stack(),
      rightSource: right.source(), rightStack: right.stack(), lockstep: ui.lockstep(),
    });
  });

  return {
    hadPersistedState: Boolean(persisted), accountOptions, setAccountOptions,
    ...mapPaneSignals(left, right), ...ui, ...timers,
    banner, setBanner, syncModalConfig, setSyncModalConfig,
  };
}

export type CompareState = ReturnType<typeof createCompareState>;
