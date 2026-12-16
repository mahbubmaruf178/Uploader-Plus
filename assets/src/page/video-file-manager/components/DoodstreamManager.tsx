import { Show, type JSX } from "solid-js";
import ExplorerBanners from "./explorer/ExplorerBanners";
import ExplorerModals from "./explorer/ExplorerModals";
import ExplorerNavBar from "./explorer/ExplorerNavBar";
import ExplorerPagination from "./explorer/ExplorerPagination";
import ExplorerTable from "./explorer/ExplorerTable";
import ExplorerToolbar from "./explorer/ExplorerToolbar";
import type { DoodstreamManagerProps } from "./explorer/types";
import { useExplorerState } from "./explorer/useExplorerState";

export type { DoodstreamManagerProps };

export default function DoodstreamManager(props: DoodstreamManagerProps): JSX.Element {
  const ctrl = useExplorerState(props);
  return (
    <div class="fm-root">
      <ExplorerToolbar ctrl={ctrl} />
      <ExplorerBanners ctrl={ctrl} />
      <ExplorerNavBar ctrl={ctrl} />
      <div class="fm-table-wrap">
        <ExplorerTable ctrl={ctrl} />
        <ExplorerPagination ctrl={ctrl} />
      </div>
      <Show when={ctrl.toastMsg()}>
        <div class="pr-cm-toast">{ctrl.toastMsg()}</div>
      </Show>
      <ExplorerModals ctrl={ctrl} />
    </div>
  );
}
