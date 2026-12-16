import { createSignal } from "solid-js";
import { actions, fileStore } from "../../signals";

async function readUploadError(resp: Response): Promise<string> {
  let errMsg = resp.statusText || `HTTP ${resp.status}`;
  try {
    const errJson = await resp.json();
    if (errJson?.message) errMsg = String(errJson.message);
  } catch {
    // non-JSON response body
  }
  return errMsg;
}

async function uploadSingleDroppedFile(file: File, targetDir: string): Promise<string | null> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("path", targetDir || ".");
  const headers: Record<string, string> = window.__UP_SESSION_TOKEN__
    ? { "X-Auth-Token": window.__UP_SESSION_TOKEN__ }
    : {};
  try {
    const resp = await fetch("/api/upload", { method: "POST", headers, body: formData });
    return resp.ok ? null : `${file.name}: ${await readUploadError(resp)}`;
  } catch (err: any) {
    console.error("Drop upload error:", err);
    return `${file.name}: ${err?.message || "network error"}`;
  }
}

function reportDropUploadResult(uploaded: number, failed: string[], total: number): void {
  if (uploaded > 0 && failed.length === 0) {
    actions.showToast(`Uploaded ${uploaded} dropped item(s) to folder`, "success");
  } else if (uploaded > 0 && failed.length > 0) {
    actions.showToast(
      `Uploaded ${uploaded} item(s), ${failed.length} failed (${failed[0]})`,
      "warning"
    );
  } else {
    const suffix = failed[0] ? `: ${failed[0]}` : "";
    actions.showToast(`Failed to upload ${failed.length || total} dropped file(s)${suffix}`, "error");
  }
}

async function performDropUpload(files: FileList): Promise<void> {
  fileStore.isLoading.value = true;
  let uploadedCount = 0;
  const failedMessages: string[] = [];
  const targetDir = fileStore.currentPath.value || "";

  for (const file of Array.from(files)) {
    const err = await uploadSingleDroppedFile(file, targetDir);
    if (err) failedMessages.push(err);
    else uploadedCount++;
  }

  fileStore.isLoading.value = false;
  await actions.fetchList(targetDir);
  reportDropUploadResult(uploadedCount, failedMessages, files.length);
}

function stopDrag(e: DragEvent): void {
  e.preventDefault();
  e.stopPropagation();
}

export function useDropUpload() {
  const [isDragging, setIsDragging] = createSignal(false);
  let dragCounter = 0;

  const onDragEnter = (e: DragEvent) => {
    stopDrag(e);
    dragCounter++;
    if (e.dataTransfer?.items && e.dataTransfer.items.length > 0) setIsDragging(true);
  };
  const onDragLeave = (e: DragEvent) => {
    stopDrag(e);
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) setIsDragging(false);
  };
  const onDragOver = (e: DragEvent) => stopDrag(e);
  const onDrop = async (e: DragEvent) => {
    stopDrag(e);
    setIsDragging(false);
    dragCounter = 0;
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) await performDropUpload(files);
  };

  return { isDragging, onDragEnter, onDragLeave, onDragOver, onDrop };
}
