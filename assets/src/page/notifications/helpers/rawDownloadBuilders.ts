import { Icons } from "@/components/Icons";
import { extractFilename, extractSize } from "./extractors";
import type { FriendlyNotification, FriendlyTag, RawLogContext } from "./types";

const SIZE_TAG_CLASS = "text-slate-300 bg-slate-800/80 border border-slate-700/60";

export const tryBuildDownloadCompleted = (ctx: RawLogContext): FriendlyNotification | null => {
  const { rawMsg, cleanNoUploader, relTime } = ctx;
  const matched =
    cleanNoUploader.includes("single file download completed") ||
    cleanNoUploader.includes("torrent download completed") ||
    cleanNoUploader.includes("completed download") ||
    cleanNoUploader.includes("finished download") ||
    (cleanNoUploader.includes("download") && cleanNoUploader.includes("completed"));
  if (!matched) return null;

  const nameMatch =
    rawMsg.match(/completed:\s*([^(]+?)(?:\s*\(|$)/i) ||
    rawMsg.match(/(?:completed|finished)\s+download(?:\s+for)?:\s*([^(]+?)(?:\s*\(|$)/i);
  let filename = "";
  if (nameMatch?.[1]) {
    filename = nameMatch[1].trim();
  } else {
    const targetMatch = rawMsg.match(/target:\s*([^\s]+)/i);
    filename = targetMatch ? targetMatch[1].trim() : extractFilename(rawMsg);
  }

  const sizeStr = extractSize(rawMsg);
  const tags: FriendlyTag[] = [
    { label: "Download", class: "text-indigo-400 bg-indigo-500/10 border border-indigo-500/25" },
  ];
  if (sizeStr) tags.push({ label: sizeStr, class: SIZE_TAG_CLASS });

  const pathMatch = rawMsg.match(/path:\s*([^)]+)/i);
  return {
    category: "DOWNLOAD",
    badgeLabel: "DOWNLOAD COMPLETE",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
    icon: Icons.download,
    iconBg: "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
    title: filename || "Download Completed",
    description: sizeStr
      ? `Finished downloading file (${sizeStr}). Saved in your downloads folder.`
      : "Finished downloading file. Saved in your downloads folder.",
    filename: filename || "Download File",
    size: sizeStr,
    host: "Download Manager",
    savedPath: pathMatch ? pathMatch[1].trim() : "",
    tags,
    relativeTime: relTime,
    action: { label: "View in Files", href: "/files" },
    url: "",
  };
};

export const tryBuildDownloadPaused = (ctx: RawLogContext): FriendlyNotification | null => {
  const { rawMsg, cleanNoUploader, relTime } = ctx;
  const matched =
    cleanNoUploader.includes("paused download") ||
    cleanNoUploader.includes("download paused") ||
    (cleanNoUploader.includes("download") && cleanNoUploader.includes("paused"));
  if (!matched) return null;

  let filename = extractFilename(rawMsg);
  if (!filename || filename.toLowerCase().includes("paused download")) {
    const match = rawMsg.match(/paused download for\s+([^([\n\r]+)/i);
    filename = match ? match[1].trim() : "Download Task";
  }

  return {
    category: "DOWNLOAD",
    badgeLabel: "DOWNLOAD PAUSED",
    badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
    icon: Icons.pause,
    iconBg: "bg-amber-500/10 border-amber-500/25 text-amber-400",
    title: filename,
    description: "Download has been paused. You can resume it anytime in Download Manager.",
    filename,
    size: "",
    host: "Download Engine",
    savedPath: "",
    tags: [{ label: "Paused", class: "text-amber-400 bg-amber-500/10 border border-amber-500/25" }],
    relativeTime: relTime,
    action: { label: "Download Manager", href: "/download" },
    url: "",
  };
};

export const tryBuildDownloadStarted = (ctx: RawLogContext): FriendlyNotification | null => {
  const { rawMsg, cleanNoUploader, relTime } = ctx;
  const matched =
    cleanNoUploader.includes("started download") ||
    cleanNoUploader.includes("download started") ||
    cleanNoUploader.includes("starting download") ||
    cleanNoUploader.includes("resumed download") ||
    cleanNoUploader.includes("download resumed") ||
    (cleanNoUploader.includes("download") &&
      (cleanNoUploader.includes("started") || cleanNoUploader.includes("resumed")));
  if (!matched) return null;

  let filename = extractFilename(rawMsg);
  if (!filename || filename.toLowerCase().includes("started download")) {
    const match = rawMsg.match(/(?:started|resumed) download for\s+([^([\n\r]+)/i);
    filename = match ? match[1].trim() : "Download Task";
  }

  const isResume = cleanNoUploader.includes("resume");
  const sizeStr = extractSize(rawMsg);
  const tags: FriendlyTag[] = [
    { label: isResume ? "Resumed" : "Downloading", class: "text-sky-400 bg-sky-500/10 border border-sky-500/25" },
  ];
  if (sizeStr) tags.push({ label: sizeStr, class: SIZE_TAG_CLASS });

  return {
    category: "DOWNLOAD",
    badgeLabel: isResume ? "DOWNLOAD RESUMED" : "DOWNLOAD STARTED",
    badgeClass: "bg-sky-500/15 text-sky-300 border border-sky-500/30",
    icon: Icons.download,
    iconBg: "bg-sky-500/10 border-sky-500/25 text-sky-400",
    title: filename,
    description: isResume
      ? `Resumed download for ${filename}.`
      : `Started downloading ${filename}.${sizeStr ? ` (${sizeStr})` : ""}`,
    filename,
    size: sizeStr,
    host: "Download Engine",
    savedPath: "",
    tags,
    relativeTime: relTime,
    action: { label: "Download Manager", href: "/download" },
    url: "",
  };
};
