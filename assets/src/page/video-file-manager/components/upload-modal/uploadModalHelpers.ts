import { showAlert } from "@/lib/dialog";

export function resolveVideoUrl(res: Record<string, any> | null, hostname: string): string {
  if (!res) return "";
  const direct =
    res.url || res.watch_url || res.link || res.result?.url || res.result?.watch_url || res.result?.link;
  if (typeof direct === "string" && /^https?:\/\//i.test(direct.trim())) {
    return direct.trim();
  }
  const code = res.filecode || res.file_code || res.result?.filecode || res.result?.file_id;
  const host = (hostname || "").toLowerCase();
  if (!code) return "";
  if (host === "streamtape") return `https://streamtape.com/v/${code}`;
  if (host === "doodstream" || host === "dood") return `https://doodstream.com/d/${code}`;
  return "";
}

export function copyVideoUrl(url: string): void {
  void navigator.clipboard.writeText(url);
  void showAlert({
    title: "Link Copied",
    message: "Video link copied to clipboard!",
    variant: "success",
  });
}
