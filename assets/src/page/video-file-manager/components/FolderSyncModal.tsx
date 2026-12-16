import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { FolderSyncModalProps } from "./folder-sync/types";
import { useFolderSync } from "./folder-sync/useFolderSync";
import { DestinationSection, FolderSyncHeader } from "./folder-sync/DestinationSection";
import { PolicyOptionsSection } from "./folder-sync/PolicyOptionsSection";
import { DryRunPreview } from "./folder-sync/DryRunPreview";
import { FolderSyncFooter } from "./folder-sync/FolderSyncFooter";

export type { FolderSyncModalProps };

export default function FolderSyncModal(props: FolderSyncModalProps): JSX.Element {
  const ctrl = useFolderSync(props);

  return (
    <div
      class="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#0D1424] border border-slate-800 rounded-2xl shadow-2xl p-5 sm:p-6 space-y-5 text-xs animate-scaleUp">
        <FolderSyncHeader modalProps={props} />

        <Show when={ctrl.errorMsg()}>
          <div class="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-2">
            {Icons.alertTriangle("w-4 h-4 shrink-0")}
            <span>{ctrl.errorMsg()}</span>
          </div>
        </Show>

        <DestinationSection accounts={props.accounts} ctrl={ctrl} />
        <PolicyOptionsSection ctrl={ctrl} />

        <Show when={ctrl.dryRunResult()}>
          {(plan) => <DryRunPreview plan={plan()} />}
        </Show>

        <FolderSyncFooter ctrl={ctrl} onClose={props.onClose} />
      </div>
    </div>
  );
}
