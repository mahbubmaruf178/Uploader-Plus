import type { UploadTask } from "@/types/app";

export function isCopyTask(task: UploadTask): boolean {
  return task.source === "COPY" || String(task.id || "").includes("copy");
}

export function getUploadStatusBadgeClass(status: string): string {
  if (status === "UPLOADING") return "bg-blue-500/10 text-blue-400 border border-blue-500/20";
  if (status === "QUEUED") return "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20";
  if (status === "COMPLETED") return "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20";
  if (status === "PAUSED" || status === "CANCELLED") {
    return "bg-amber-500/10 text-amber-400 border border-amber-500/20";
  }
  return "bg-rose-500/10 text-rose-400 border border-rose-500/20";
}
