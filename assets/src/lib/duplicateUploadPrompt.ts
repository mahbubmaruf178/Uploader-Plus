import { showConfirm } from "@/lib/dialog";
import ws from "@/lib/ws";

const inFlightPrompts = new Set<string>();

function buildDuplicateMessage(
  fileName: string,
  host: string,
  accountTitle: string,
  existingStatus: string,
  source: string
): string {
  const dest = `${host.toUpperCase()}${accountTitle ? ` (${accountTitle})` : ""}`;
  const statusText = existingStatus ? ` — existing status: ${existingStatus}` : "";
  const srcText = source ? ` in ${source}` : "";
  return `"${fileName}" already exists${srcText} for ${dest}${statusText}.\n\nDo you want to upload it again or skip?`;
}

async function promptAutoMotionDuplicate(raw: any): Promise<void> {
  const p = raw?.data ?? raw;
  const promptId = String(p?.id || "");
  if (!promptId || inFlightPrompts.has(promptId)) return;
  inFlightPrompts.add(promptId);
  try {
    const ok = await showConfirm({
      title: "Duplicate Upload Detected",
      message: buildDuplicateMessage(
        String(p.file_name || "file"), String(p.host || ""),
        String(p.account_title || ""), String(p.existing_status || ""), String(p.source || "AutoMotion")
      ),
      variant: "warning",
      confirmText: "Upload Anyway",
      cancelText: "Skip",
    });
    ws.send("automotion/duplicate-action", { prompt_id: promptId, action: ok ? "upload" : "skip" });
  } finally {
    inFlightPrompts.delete(promptId);
  }
}

async function promptManualDuplicate(raw: any): Promise<void> {
  const p = raw?.data ?? raw;
  const filePath = String(p?.file_path || "");
  const hostname = String(p?.hostname || "");
  const title = String(p?.title || "");
  const key = `manual:${filePath}:${hostname}:${title}`;
  if (!filePath || !hostname || inFlightPrompts.has(key)) return;
  inFlightPrompts.add(key);
  try {
    const ok = await showConfirm({
      title: "Duplicate Upload Detected",
      message: buildDuplicateMessage(
        String(p.file_name || filePath), hostname, title,
        String(p.existing_status || ""), String(p.source || "Upload Manager")
      ),
      variant: "warning",
      confirmText: "Upload Anyway",
      cancelText: "Skip",
    });
    if (ok) {
      ws.send("host/upload", {
        hostname, title, folder_id: String(p.folder_id || ""),
        folder_name: String(p.folder_name || ""), file_path: filePath, force: true,
      });
    }
  } finally {
    inFlightPrompts.delete(key);
  }
}

function hydratePendingDuplicates(): void {
  void ws.request("automotion/pending-duplicates", {}).then((res: any) => {
    const prompts = Array.isArray(res?.prompts) ? res.prompts : [];
    prompts.forEach((p: any) => void promptAutoMotionDuplicate(p));
  }).catch(() => {});
}

export function initDuplicateUploadPrompts(): () => void {
  const onAutoDup = (d: any) => void promptAutoMotionDuplicate(d);
  const onManualDup = (d: any) => void promptManualDuplicate(d);
  ws.on("automotion/duplicate-upload", onAutoDup);
  ws.on("host/upload-duplicate", onManualDup);
  hydratePendingDuplicates();
  return () => {
    ws.off("automotion/duplicate-upload", onAutoDup);
    ws.off("host/upload-duplicate", onManualDup);
  };
}
