import { Show, type JSX } from "solid-js";
import type { ActiveTransferBanner } from "../types";
import {
  RecursiveSyncModal,
  type RecursiveSyncAccountOption,
  type RecursiveSyncModalConfig,
} from "./RecursiveSyncModal";

interface CompareModalsProps {
  syncModalConfig: RecursiveSyncModalConfig | null;
  cloudAccounts: RecursiveSyncAccountOption[];
  onClose: () => void;
  onSyncStarted: (banner: ActiveTransferBanner) => void;
  onToast: (text: string, kind?: "ok" | "error" | "info") => void;
}

export function CompareModals(props: CompareModalsProps): JSX.Element {
  return (
    <Show when={props.syncModalConfig} keyed>
      {(cfg) => (
        <RecursiveSyncModal
          config={cfg}
          cloudAccounts={props.cloudAccounts}
          onClose={props.onClose}
          onSyncStarted={(syncBanner) => props.onSyncStarted(syncBanner)}
          onToast={props.onToast}
        />
      )}
    </Show>
  );
}
