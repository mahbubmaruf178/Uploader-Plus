import type { JSX } from "solid-js";
import { CompareActionBar } from "./components/CompareActionBar";
import { CompareBanners } from "./components/CompareBanners";
import { CompareHeader } from "./components/CompareHeader";
import { CompareModals } from "./components/CompareModals";
import { DiffTable } from "./components/DiffTable";
import { PaneCard } from "./components/PaneCard";
import { useFolderCompare } from "./useFolderCompare";

export function FolderComparePage(): JSX.Element {
  const fc = useFolderCompare();

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-4">
      <CompareHeader
        lockstep={fc.lockstep()}
        onToggleLockstep={() => fc.setLockstep((v) => !v)}
        onSwapPanes={fc.handleSwapPanes}
        onCompareNow={() => fc.refreshBoth(true)}
      />

      <CompareBanners
        toast={fc.toast()}
        banner={fc.banner()}
        onDismissToast={() => fc.setToast(null)}
        onCancelBanner={() => void fc.handleCancelActiveBanner()}
      />

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <PaneCard
          side="left"
          source={fc.leftSource()}
          stack={fc.leftStack()}
          loading={fc.leftLoading()}
          error={fc.leftError()}
          entriesCount={fc.leftEntries().length}
          bytes={fc.diffResult().stats.leftBytes}
          accountOptions={fc.accountOptions()}
          onSelectSource={(val) => fc.handleSelectSource("left", val)}
          onJumpBreadcrumb={(idx) => fc.jumpBreadcrumb("left", idx)}
          onNavigateUp={() => fc.navigateUp("left")}
          onCreateFolder={() => void fc.handleCreateFolder("left")}
          onReload={() => void fc.loadPane("left", true)}
        />
        <PaneCard
          side="right"
          source={fc.rightSource()}
          stack={fc.rightStack()}
          loading={fc.rightLoading()}
          error={fc.rightError()}
          entriesCount={fc.rightEntries().length}
          bytes={fc.diffResult().stats.rightBytes}
          accountOptions={fc.accountOptions()}
          onSelectSource={(val) => fc.handleSelectSource("right", val)}
          onJumpBreadcrumb={(idx) => fc.jumpBreadcrumb("right", idx)}
          onNavigateUp={() => fc.navigateUp("right")}
          onCreateFolder={() => void fc.handleCreateFolder("right")}
          onReload={() => void fc.loadPane("right", true)}
        />
      </div>

      <CompareActionBar
        stats={fc.diffResult().stats}
        diffFilter={fc.diffFilter()}
        searchQuery={fc.searchQuery()}
        selectedCount={fc.selectedKeys().size}
        onBatchCopy={(dir) => void fc.handleBatchCopy(dir, true)}
        onOpenSyncModal={fc.openSyncModal}
        onBatchDelete={() => void fc.handleBatchDeleteSelected()}
        onSetFilter={fc.setDiffFilter}
        onSelectByPredicate={fc.selectByPredicate}
        onClearSelection={() => fc.setSelectedKeys(new Set<string>())}
        onSearchInput={fc.setSearchQuery}
      />

      <DiffTable
        rows={fc.visibleRows()}
        leftLoading={fc.leftLoading()}
        rightLoading={fc.rightLoading()}
        diffFilter={fc.diffFilter()}
        lockstep={fc.lockstep()}
        isRowSelected={fc.isRowSelected}
        isRowBusy={fc.isRowBusy}
        onToggleSelect={fc.toggleSelectKey}
        onOpenFolder={fc.navigatePaneToFolder}
        onRename={(side, entry) => void fc.handleRenameItem(side, entry)}
        onDelete={(side, entry) => void fc.handleDeleteSingle(side, entry)}
        onTransfer={(row, dir) => void fc.handleRowTransfer(row, dir)}
      />

      <CompareModals
        syncModalConfig={fc.syncModalConfig()}
        cloudAccounts={fc.cloudAccountOptions()}
        onClose={() => fc.setSyncModalConfig(null)}
        onSyncStarted={(b) => fc.setBanner(b)}
        onToast={fc.showToast}
      />
    </div>
  );
}

export default FolderComparePage;
