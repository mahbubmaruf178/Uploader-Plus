/**
 * Barrel re-export for Local File Explorer state signals and actions.
 */

import {
  apiAction,
  batchDelete,
  clearSelection,
  closeModal,
  downloadItem,
  fetchList,
  mkdir,
  openModal,
  removeItem,
  rename,
  selectAll,
  toggleSelect,
  toggleSelectAll,
} from "./fileActions";
import {
  closeMenu,
  goBack,
  goHome,
  goUp,
  navigateToPath,
  openFolder,
  openMenu,
  toggleSort,
} from "./navigation";
import { appendUploadLogs, showToast } from "./state";
import {
  batchUploadToHost,
  closeHostUpload,
  fetchHostConfigs,
  initWebSocketListeners,
  openHostUpload,
  startHostUpload,
} from "./uploadActions";

export {
  type LocalFileEntry,
  type FileMenuState,
  type FileModalState,
  type ToastState,
  type HostUploadModalState,
  type ActiveUploadProgress,
  fileStore,
} from "./state";

export const actions = {
  fetchList,
  apiAction,
  rename,
  delete: removeItem,
  mkdir,
  toggleSelect,
  selectAll,
  clearSelection,
  toggleSelectAll,
  openModal,
  closeModal,
  toggleSort,
  downloadItem,
  batchDelete,
  batchUploadToHost,
  showToast,
  navigateToPath,
  openFolder,
  goUp,
  goBack,
  goHome,
  openMenu,
  closeMenu,
  fetchHostConfigs,
  openHostUpload,
  startHostUpload,
  appendUploadLogs,
  closeHostUpload,
};

export { initWebSocketListeners };
