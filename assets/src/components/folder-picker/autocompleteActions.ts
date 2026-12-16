import ws from "@/lib/ws";
import type { InputSignals, TreeSignals } from "./pickerSignals";
import type { BrowseDirEntry } from "./types";

function appendPathSep(p: string): string {
  if (!p) return "";
  if (p.endsWith("/") || p.endsWith("\\")) return p;
  return p.includes("\\") ? `${p}\\` : `${p}/`;
}

function buildNavKeyHandler(
  input: InputSignals,
  pickCompletion: (entry: BrowseDirEntry, keepCompleting?: boolean) => void,
  openTarget: (path: string) => void
) {
  return (e: KeyboardEvent): void => {
    const items = input.acItems();
    const open = input.acOpen();
    if (e.key === "ArrowDown" && open && items.length > 0) {
      e.preventDefault();
      input.setAcIndex((input.acIndex() + 1) % items.length);
    } else if (e.key === "ArrowUp" && open && items.length > 0) {
      e.preventDefault();
      input.setAcIndex((input.acIndex() - 1 + items.length) % items.length);
    } else if (e.key === "Tab" && open && items.length > 0) {
      e.preventDefault();
      pickCompletion(items[input.acIndex()] || items[0], true);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      input.setAcOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && items[input.acIndex()]) pickCompletion(items[input.acIndex()], false);
      else openTarget(input.pathInput().trim());
    }
  };
}

function createCompletionFetcher(input: InputSignals) {
  let reqSeq = 0;
  return async (raw: string): Promise<void> => {
    const seq = ++reqSeq;
    const res = await ws.request("settings/browse-complete", { path: raw, show_hidden: input.showHidden() });
    if (seq !== reqSeq) return;
    const entries: BrowseDirEntry[] = res && res.status === "ok" && Array.isArray(res.entries) ? res.entries : [];
    input.setAcItems(entries);
    input.setAcIndex(0);
    input.setAcOpen(entries.length > 0);
  };
}

export function createAutocompleteActions(
  tree: TreeSignals,
  input: InputSignals,
  openTarget: (path: string, fallback?: boolean) => Promise<void>
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clearAcTimer = () => {
    if (timer) clearTimeout(timer);
    timer = undefined;
  };
  const fetchCompletions = createCompletionFetcher(input);
  const onPathInput = (val: string): void => {
    input.setPathInput(val);
    clearAcTimer();
    timer = setTimeout(() => void fetchCompletions(val), 110);
  };
  const pickCompletion = (entry: BrowseDirEntry, keepCompleting = false): void => {
    const nextText = keepCompleting ? appendPathSep(entry.path) : entry.path;
    input.setPathInput(nextText);
    if (keepCompleting) void fetchCompletions(nextText);
    else input.setAcOpen(false);
    void openTarget(entry.path, false);
  };
  const onPathChevronClick = (): void => {
    if (input.acOpen()) input.setAcOpen(false);
    else void fetchCompletions(appendPathSep(input.pathInput() || tree.selectedPath()));
  };
  const handlePathKeyDown = buildNavKeyHandler(input, pickCompletion, (p) => void openTarget(p, false));
  return { onPathInput, onPathChevronClick, pickCompletion, handlePathKeyDown, clearAcTimer };
}
