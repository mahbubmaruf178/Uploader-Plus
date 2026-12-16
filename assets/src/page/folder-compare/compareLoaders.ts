import { batch } from "solid-js";
import { fetchCloudAccountOptions, fetchPaneEntries } from "./compareHelpers";
import { sourceToValue } from "./persistence";
import type { CompareState } from "./compareState";
import type { AccountOption, PaneSide } from "./types";

function getPaneTargets(s: CompareState, side: PaneSide) {
  const isLeft = side === "left";
  return {
    src: isLeft ? s.leftSource() : s.rightSource(),
    stack: isLeft ? s.leftStack() : s.rightStack(),
    setLoading: isLeft ? s.setLeftLoading : s.setRightLoading,
    setErr: isLeft ? s.setLeftError : s.setRightError,
    setEntries: isLeft ? s.setLeftEntries : s.setRightEntries,
    setAbs: isLeft ? s.setLeftAbsPath : s.setRightAbsPath,
  };
}

async function runPaneLoad(
  s: CompareState,
  side: PaneSide,
  noCache: boolean,
  isLatest: () => boolean
): Promise<void> {
  const t = getPaneTargets(s, side);
  const cur = t.stack[t.stack.length - 1] || { id: "", name: "Root" };
  batch(() => {
    t.setLoading(true);
    t.setErr(null);
  });
  try {
    const res = await fetchPaneEntries(t.src, cur.id, noCache);
    if (!isLatest()) return;
    batch(() => {
      t.setAbs(res.absPath);
      t.setEntries(res.entries);
      t.setErr(res.error);
    });
  } catch (err: any) {
    if (!isLatest()) return;
    batch(() => {
      t.setEntries([]);
      t.setErr(err?.message || "Failed to load folder contents");
    });
  } finally {
    if (isLatest()) t.setLoading(false);
  }
}

export function createPaneLoaders(s: CompareState) {
  let leftLoadSeq = 0;
  let rightLoadSeq = 0;

  const loadPane = (side: PaneSide, noCache = false) => {
    const seq = side === "left" ? ++leftLoadSeq : ++rightLoadSeq;
    const isLatest = () => !s.isDisposed() && (side === "left" ? seq === leftLoadSeq : seq === rightLoadSeq);
    return runPaneLoad(s, side, noCache, isLatest);
  };

  const refreshBoth = (noCache = true) => {
    s.setSelectedKeys(new Set<string>());
    void loadPane("left", noCache);
    void loadPane("right", noCache);
  };

  return { loadPane, refreshBoth };
}

function reconcilePaneSources(s: CompareState, opts: AccountOption[]): void {
  const optionValues = new Set(opts.map((o) => o.value));
  if (!optionValues.has(sourceToValue(s.leftSource()))) {
    s.setLeftSource({ kind: "local" });
    s.setLeftStack([{ id: "", name: "Root" }]);
  }
  if (!optionValues.has(sourceToValue(s.rightSource()))) {
    s.setRightSource(opts.length > 1 ? opts[1].source : { kind: "local" });
    s.setRightStack([{ id: "", name: "Root" }]);
  } else if (!s.hadPersistedState && opts.length > 1 && s.rightSource().kind === "local") {
    s.setRightSource(opts[1].source);
    s.setRightStack([{ id: "", name: "Root" }]);
  }
}

export function createAccountsLoader(s: CompareState) {
  return async () => {
    try {
      const opts = await fetchCloudAccountOptions();
      if (s.isDisposed()) return;
      batch(() => {
        s.setAccountOptions(opts);
        reconcilePaneSources(s, opts);
      });
    } catch {}
  };
}
