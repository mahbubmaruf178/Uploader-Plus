import { actions, fileStore } from "../../signals";

async function readUploadError(resp: Response): Promise<string> {
  let serverMsg = resp.statusText || `HTTP ${resp.status}`;
  try {
    const errJson = await resp.json();
    if (errJson?.message) serverMsg = String(errJson.message);
  } catch {
    // non-JSON response body
  }
  return serverMsg;
}

export async function uploadFileToCurrentPath(file: File): Promise<void> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("path", fileStore.currentPath.value || ".");
  fileStore.isLoading.value = true;
  try {
    const headers: Record<string, string> = window.__UP_SESSION_TOKEN__
      ? { "X-Auth-Token": window.__UP_SESSION_TOKEN__ }
      : {};
    const resp = await fetch("/api/upload", { method: "POST", headers, body: formData });
    if (!resp.ok) throw new Error(await readUploadError(resp));
    const result = await resp.json();
    if (result.status === "ok") {
      void actions.fetchList(fileStore.currentPath.value);
      actions.showToast(`Uploaded "${file.name}"`, "success");
    } else {
      actions.showToast("Upload error: " + (result.message || "Unknown error"), "error");
    }
  } catch (err: any) {
    console.error("Upload error:", err);
    actions.showToast("Upload failed: " + (err?.message || err), "error");
  } finally {
    fileStore.isLoading.value = false;
  }
}
