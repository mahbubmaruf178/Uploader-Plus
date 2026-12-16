import type { JSX } from "solid-js";
import { DestFolderCard } from "./recursive-sync/DestFolderCard";
import { DryRunPreviewPanel } from "./recursive-sync/DryRunPreviewPanel";
import { ModalFooterActions } from "./recursive-sync/ModalFooterActions";
import { ModalHeader } from "./recursive-sync/ModalHeader";
import { SourceFolderCard } from "./recursive-sync/SourceFolderCard";
import { SyncOptionsGrid } from "./recursive-sync/SyncOptionsGrid";
import type { RecursiveSyncModalProps } from "./recursive-sync/types";
import { useRecursiveSync } from "./recursive-sync/useRecursiveSync";

export type {
  RecursiveSyncAccountOption,
  RecursiveSyncBanner,
  RecursiveSyncModalConfig,
  RecursiveSyncModalProps,
} from "./recursive-sync/types";

export function RecursiveSyncModal(props: RecursiveSyncModalProps): JSX.Element {
  const s = useRecursiveSync(props);

  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm">
      <div class="bg-[#0D1424] border border-indigo-500/40 rounded-2xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl space-y-4 text-xs max-h-[90dvh] overflow-y-auto scrollbar-thin">
        <ModalHeader direction={props.config.direction} onClose={props.onClose} />

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SourceFolderCard
            cloudAccounts={props.cloudAccounts}
            accountVal={s.srcAccountVal()}
            folderId={s.srcFolderId()}
            folderName={s.srcFolderName()}
            showPicker={s.showSrcPicker()}
            browsing={s.browsingSrcFolders()}
            pickerStack={s.srcPickerStack()}
            folders={s.srcFolders()}
            onAccountChange={s.onSrcAccountChange}
            onFolderIdChange={s.onSrcFolderIdChange}
            onFolderNameChange={s.setSrcFolderName}
            onLoadFolders={(id, stack) => void s.loadSourceFolders(id, stack)}
            onSelectFolder={s.onSelectSrcFolder}
            onClosePicker={() => s.setShowSrcPicker(false)}
          />
          <DestFolderCard
            cloudAccounts={props.cloudAccounts}
            accountVal={s.dstAccountVal()}
            folderId={s.dstFolderId()}
            syncMode={s.syncMode()}
            compareMode={s.compareMode()}
            deleteMode={s.deleteMode()}
            onAccountChange={s.onDstAccountChange}
            onFolderIdChange={s.onDstFolderIdChange}
            onSyncModeChange={s.onSyncModeChange}
            onCompareModeChange={s.onCompareModeChange}
            onDeleteModeChange={s.onDeleteModeChange}
          />
        </div>

        <SyncOptionsGrid
          includeGlobs={s.includeGlobs()}
          excludeGlobs={s.excludeGlobs()}
          transfers={s.transfers()}
          checkers={s.checkers()}
          maxRetries={s.maxRetries()}
          maxDelete={s.maxDelete()}
          createEmptyDirs={s.createEmptyDirs()}
          onIncludeChange={s.onIncludeChange}
          onExcludeChange={s.onExcludeChange}
          onTransfersChange={s.setTransfers}
          onCheckersChange={s.setCheckers}
          onMaxRetriesChange={s.setMaxRetries}
          onMaxDeleteChange={s.setMaxDelete}
          onCreateEmptyDirsChange={s.setCreateEmptyDirs}
        />

        <DryRunPreviewPanel error={s.dryRunError()} result={s.dryRunResult()} />

        <ModalFooterActions
          dryRunLoading={s.dryRunLoading()}
          syncMode={s.syncMode()}
          onClose={props.onClose}
          onRunDryRun={() => void s.handleRunDryRun()}
          onStartSync={() => void s.handleStartRecursiveSync()}
        />
      </div>
    </div>
  );
}
