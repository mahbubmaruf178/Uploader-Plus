import type { DiffRow } from "./diff";
import { executeBatchCopy } from "./transfer-actions/batchCopy";
import { executeBatchDelete } from "./transfer-actions/batchDelete";
import { executeRowTransfer } from "./transfer-actions/rowTransfer";
import { cancelActiveBannerAction, openSyncModalAction } from "./transfer-actions/syncModalAction";
import type { BatchCancelRef, TransferDirection, TransferStateAccess } from "./transfer-actions/types";

export function createTransferActions(s: TransferStateAccess) {
  const cancelRef: BatchCancelRef = { canceled: false };
  const handleBatchCopy = (dir: TransferDirection, skipIfExists: boolean) =>
    executeBatchCopy(s, dir, skipIfExists, cancelRef);

  return {
    handleRowTransfer: (row: DiffRow, dir: TransferDirection) => executeRowTransfer(s, row, dir),
    handleBatchCopy,
    handleBatchDeleteSelected: () => executeBatchDelete(s),
    openSyncModal: (dir: TransferDirection) => openSyncModalAction(s, dir, handleBatchCopy),
    handleCancelActiveBanner: () => cancelActiveBannerAction(s, cancelRef),
  };
}
