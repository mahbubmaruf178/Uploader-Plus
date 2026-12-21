import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import ws from "@/lib/ws";
import type { LocalFileEntry, UploadModalProps, UploadProgressState } from "./types";
import { resolveVideoUrl } from "./uploadModalHelpers";

function attachLocalFilesListener(
  selectedPath: () => string,
  setFiles: (files: LocalFileEntry[]) => void,
  setSelectedPath: (path: string) => void
): () => void {
  const onFiles = (d: any) => {
    if (d.status !== "ok" || !d.files) return;
    setFiles(d.files);
    if (d.files.length > 0 && !selectedPath()) setSelectedPath(d.files[0].path);
  };
  ws.on("host/local-files", onFiles);
  ws.send("host/local-files", {});
  return () => ws.off("host/local-files", onFiles);
}

function createUploadStates(initialFolderId: string) {
  const [localFiles, setLocalFiles] = createSignal<LocalFileEntry[]>([]);
  const [selectedFilePath, setSelectedFilePath] = createSignal("");
  const [targetFolderID, setTargetFolderID] = createSignal(initialFolderId);
  const [uploading, setUploading] = createSignal(false);
  const [progress, setProgress] = createSignal<UploadProgressState | null>(null);
  const [uploadResult, setUploadResult] = createSignal<Record<string, any> | null>(null);
  const [uploadError, setUploadError] = createSignal<string | null>(null);
  return {
    localFiles, setLocalFiles, selectedFilePath, setSelectedFilePath, targetFolderID,
    setTargetFolderID, uploading, setUploading, progress, setProgress, uploadResult,
    setUploadResult, uploadError, setUploadError,
  };
}

export function useUploadModal(props: UploadModalProps) {
  const s = createUploadStates(props.currentFolderID || "");

  createEffect(() => {
    void props.hostname;
    const detach = attachLocalFilesListener(s.selectedFilePath, s.setLocalFiles, s.setSelectedFilePath);
    onCleanup(detach);
  });

  const handleStartUpload = () => {
    const filePath = s.selectedFilePath().trim();
    if (!filePath) { s.setUploadError("Please select or enter a valid local file path"); return; }
    const uid = `vfm_up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    s.setUploadError(null);
    ws.send("host/upload", { upload_id: uid, hostname: props.hostname, title: props.accountTitle || "", file_path: filePath, folder_id: s.targetFolderID().trim() });
    props.onClose();
  };

  const videoURL = createMemo(() => resolveVideoUrl(s.uploadResult(), props.hostname));
  return { ...s, handleStartUpload, videoURL };
}
