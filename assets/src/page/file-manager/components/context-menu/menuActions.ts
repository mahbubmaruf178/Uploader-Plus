import { setSharedClipboard } from "@/page/video-file-manager/signals";
import { joinPath } from "../../helpers";
import { actions, fileStore, type LocalFileEntry } from "../../signals";

export const renameMenuItem = (item: LocalFileEntry): void => {
  actions.closeMenu();
  actions.openModal("rename", item);
};

export const deleteMenuItem = (item: LocalFileEntry): void => {
  actions.closeMenu();
  actions.openModal("delete", item);
};

export const downloadMenuItem = (item: LocalFileEntry): void => {
  actions.closeMenu();
  actions.downloadItem(item);
};

export const toggleFileDetails = (item: LocalFileEntry): void => {
  const isAlreadyOpen = fileStore.selectedFile.value?.name === item.name;
  fileStore.selectedFile.value = isAlreadyOpen ? null : item;
  actions.closeMenu();
};

export const transferToCloudClipboard = (
  item: LocalFileEntry,
  mode: "copy" | "cut"
): void => {
  actions.closeMenu();
  const fullPath = item.path || joinPath(fileStore.currentPath.value, item.name);
  setSharedClipboard({
    mode,
    srcHostname: "local",
    srcAccountTitle: "Local Disk",
    fileId: fullPath,
    fileName: item.name,
    fileSize: item.size,
    item,
  });
  const verb = mode === "copy" ? "Copied" : "Cut";
  actions.showToast(
    `${verb} "${item.name}" — Open Cloud Files and click Paste into any folder!`,
    "success"
  );
};

export const openNewFolderModal = (): void => {
  actions.closeMenu();
  actions.openModal("newFolder");
};

export const refreshExplorer = (): void => {
  void actions.fetchList();
  void actions.fetchHostConfigs();
  actions.closeMenu();
};

export const uploadItemToHost = (
  item: LocalFileEntry,
  providerId: string,
  accountTitle = ""
): void => {
  actions.closeMenu();
  actions.openHostUpload(item, providerId, accountTitle);
};
