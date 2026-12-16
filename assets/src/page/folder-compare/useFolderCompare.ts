import { createCompareState } from "./compareState";
import { createAccountsLoader, createPaneLoaders } from "./compareLoaders";
import { useCompareWsSync } from "./compareSyncWs";
import { composePaneActions, createDiffAndSelection } from "./compareSelection";

export function useFolderCompare() {
  const s = createCompareState();
  const { loadPane, refreshBoth } = createPaneLoaders(s);
  const loadAccounts = createAccountsLoader(s);
  useCompareWsSync(s, loadAccounts, loadPane, refreshBoth);
  const sel = createDiffAndSelection(s);
  const actions = composePaneActions(s, loadPane, refreshBoth, sel);

  return {
    ...s,
    ...sel,
    loadPane,
    refreshBoth,
    ...actions,
  };
}
