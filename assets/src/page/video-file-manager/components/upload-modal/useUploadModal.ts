import { createEffect, createMemo, createSignal, onCleanup } from "solid-js";
import ws from "@/lib/ws";
import type { LocalFileEntry, UploadModalProps, UploadProgressState } from "./types";
import { resolveVideoUrl } from "./uploadModalHelpers";

interface ListenerDeps {
  activeId: () => string | null;
  selectedPath: () => string;
  setFiles: (files: LocalFileEntry[]) => void;
  setSelectedPath: (path: string) => void;
  setProgress: (prog: UploadProgressState) => void;
  setUploading: (v: boolean) => void;
  setActiveId: (v: string | null) => void;
  setResult: (v: Record<string, any>) => void;
  setError: (v: string) => void;
  onComplete?: () => void;
}

function createUploadHandlers(deps: ListenerDeps) {
  const isActive = (d: any) => Boolean(deps.activeId() && d?.upload_id && String(d.upload_id) === deps.activeId());
  const onFiles = (d: any) => {
    if (d.status !== "ok" || !d.files) return;
    deps.setFiles(d.files);
    if (d.files.length > 0 && !deps.selectedPath()) deps.setSelectedPath(d.files[0].path);
  };
  const onProg = (d: any) => {
    if (isActive(d)) deps.setProgress({ percent: +d.percent || 0, uploaded: +d.uploaded || 0, total: +d.total || 0, speed: +d.speed || 0 });
  };
  const onDone = (d: any) => {
    if (!isActive(d)) return;
    deps.setUploading(false);
    deps.setActiveId(null);
    const res = d.result;
    deps.setResult(typeof res === "object" && res !== null ? res : { url: typeof res === "string" ? res : "" });
    deps.onComplete?.();
  };
  const onErr = (d: any) => {
    if (!isActive(d)) return;
    deps.setUploading(false);
    deps.setActiveId(null);
    deps.setError(d.message || "Upload failed");
  };
  return { onFiles, onProg, onDone, onErr };
}

function attachUploadWsListeners(deps: ListenerDeps): () => void {
  const h = createUploadHandlers(deps);
  ws.on("host/local-files", h.onFiles);
  ws.on("host/upload-progress", h.onProg);
  ws.on("host/upload-complete", h.onDone);
  ws.on("host/upload-error", h.onErr);
  ws.send("host/local-files", {});
  return () => {
    ws.off("host/local-files", h.onFiles);
    ws.off("host/upload-progress", h.onProg);
    ws.off("host/upload-complete", h.onDone);
    ws.off("host/upload-error", h.onErr);
  };
}

function createUploadStates(initialFolderId: string) {
  const [localFiles, setLocalFiles] = createSignal<LocalFileEntry[]>([]);
  const [selectedFilePath, setSelectedFilePath] = createSignal("");
  const [targetFolderID, setTargetFolderID] = createSignal(initialFolderId);
  const [uploading, setUploading] = createSignal(false);
  const [progress, setProgress] = createSignal<UploadProgressState | null>(null);
  const [uploadResult, setUploadResult] = createSignal<Record<string, any> | null>(null);
  const [uploadError, setUploadError] = createSignal<string | null>(null);
  const [activeUploadId, setActiveUploadId] = createSignal<string | null>(null);
  return {
    localFiles, setLocalFiles, selectedFilePath, setSelectedFilePath, targetFolderID,
    setTargetFolderID, uploading, setUploading, progress, setProgress, uploadResult,
    setUploadResult, uploadError, setUploadError, activeUploadId, setActiveUploadId,
  };
}

export function useUploadModal(props: UploadModalProps) {
  const s = createUploadStates(props.currentFolderID || "");

  createEffect(() => {
    void props.hostname;
    const detach = attachUploadWsListeners({
      activeId: s.activeUploadId, selectedPath: s.selectedFilePath, setFiles: s.setLocalFiles,
      setSelectedPath: s.setSelectedFilePath, setProgress: s.setProgress, setUploading: s.setUploading,
      setActiveId: s.setActiveUploadId, setResult: s.setUploadResult, setError: s.setUploadError,
      onComplete: props.onComplete,
    });
    onCleanup(detach);
  });

  const handleStartUpload = () => {
    const filePath = s.selectedFilePath().trim();
    if (!filePath) { s.setUploadError("Please select or enter a valid local file path"); return; }
    const uid = `vfm_up_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    s.setActiveUploadId(uid);
    s.setUploading(true);
    s.setUploadError(null);
    s.setUploadResult(null);
    s.setProgress({ percent: 0, uploaded: 0, total: 0, speed: 0 });
    ws.send("host/upload", { upload_id: uid, hostname: props.hostname, title: props.accountTitle || "", file_path: filePath, folder_id: s.targetFolderID().trim() });
  };

  const videoURL = createMemo(() => resolveVideoUrl(s.uploadResult(), props.hostname));
  return { ...s, handleStartUpload, videoURL };
}
