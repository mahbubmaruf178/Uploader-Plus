import { Icons } from "@/components/Icons";
import { detectHostName, extractFilename, extractSize, extractUrl } from "./extractors";
import type { FriendlyNotification, FriendlyTag, RawLogContext } from "./types";

const SIZE_TAG_CLASS = "text-slate-300 bg-slate-800/80 border border-slate-700/60";

export const tryBuildUploadSuccess = (ctx: RawLogContext): FriendlyNotification | null => {
  const { rawMsg, cleanNoUploader, relTime } = ctx;
  const matched =
    (cleanNoUploader.includes("upload") &&
      (cleanNoUploader.includes("complete") ||
        cleanNoUploader.includes("finished") ||
        cleanNoUploader.includes("successfully uploaded"))) ||
    cleanNoUploader.includes("successfully uploaded");
  if (!matched) return null;

  const hostName = detectHostName(cleanNoUploader, "Cloud Host");
  const foundUrl = extractUrl(rawMsg);
  const uploadedMatch = rawMsg.match(/uploaded\s+([^\s]+)\s+to/i);
  let filename = uploadedMatch ? uploadedMatch[1].trim() : extractFilename(rawMsg);
  if (!filename || filename === "OK" || filename.includes("{") || filename.startsWith("http")) {
    filename = `${hostName} Upload Finished`;
  }

  const sizeStr = extractSize(rawMsg);
  const tags: FriendlyTag[] = [
    { label: hostName, class: "text-sky-400 bg-sky-500/10 border border-sky-500/25" },
  ];
  if (sizeStr) tags.push({ label: sizeStr, class: SIZE_TAG_CLASS });

  return {
    category: "UPLOAD",
    badgeLabel: "UPLOAD SUCCESS",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
    icon: Icons.check,
    iconBg: "bg-emerald-500/10 border-emerald-500/25 text-emerald-400",
    title: filename,
    description: foundUrl
      ? `Successfully uploaded to ${hostName}. Video watch link is ready.`
      : `Successfully uploaded to ${hostName}.`,
    filename,
    size: sizeStr,
    host: hostName,
    savedPath: "",
    tags,
    relativeTime: relTime,
    action: foundUrl ? { label: "Watch Link", url: foundUrl } : { label: "Upload Manager", href: "/uploder" },
    url: foundUrl,
  };
};

export const tryBuildUploadPaused = (ctx: RawLogContext): FriendlyNotification | null => {
  const { rawMsg, cleanNoUploader, relTime } = ctx;
  const matched =
    cleanNoUploader.includes("paused upload") ||
    cleanNoUploader.includes("upload paused") ||
    cleanNoUploader.includes("upload cancelled") ||
    (cleanNoUploader.includes("upload") &&
      (cleanNoUploader.includes("paused") || cleanNoUploader.includes("cancelled")));
  if (!matched) return null;

  const hostName = detectHostName(cleanNoUploader, "Host");
  let filename = extractFilename(rawMsg);
  if (!filename || filename.toLowerCase().includes("paused upload")) {
    const match = rawMsg.match(/paused upload for\s+([^([\n\r]+)/i);
    filename = match ? match[1].trim() : `${hostName} Upload`;
  }

  return {
    category: "UPLOAD",
    badgeLabel: "UPLOAD PAUSED",
    badgeClass: "bg-amber-500/15 text-amber-300 border border-amber-500/30",
    icon: Icons.pause,
    iconBg: "bg-amber-500/10 border-amber-500/25 text-amber-400",
    title: filename,
    description: `Upload to ${hostName} was paused. You can resume it in Upload Manager.`,
    filename,
    size: "",
    host: hostName,
    savedPath: "",
    tags: [{ label: "Paused", class: "text-amber-400 bg-amber-500/10 border border-amber-500/25" }],
    relativeTime: relTime,
    action: { label: "Upload Manager", href: "/uploder" },
    url: "",
  };
};

export const tryBuildUploadStarted = (ctx: RawLogContext): FriendlyNotification | null => {
  const { rawMsg, cleanNoUploader, relTime } = ctx;
  const matched =
    cleanNoUploader.includes("starting upload") ||
    cleanNoUploader.includes("upload started") ||
    cleanNoUploader.includes("started upload") ||
    (cleanNoUploader.includes("upload") && cleanNoUploader.includes("started")) ||
    (cleanNoUploader.includes("automotion") && cleanNoUploader.includes("starting upload"));
  if (!matched) return null;

  const hostName = detectHostName(cleanNoUploader, "Host");
  const startMatch = rawMsg.match(/(?:starting|started)\s+upload\s+for\s+([^\s->]+)/i);
  let filename = startMatch ? startMatch[1].trim() : extractFilename(rawMsg);
  if (!startMatch && filename.includes("->")) {
    filename = filename.split("->")[0].trim();
  }
  if (
    !filename ||
    filename.toLowerCase().includes("starting upload") ||
    filename.toLowerCase().includes("started upload")
  ) {
    filename = `Upload to ${hostName}`;
  }

  const sizeStr = extractSize(rawMsg);
  const tags: FriendlyTag[] = [
    { label: hostName, class: "text-indigo-400 bg-indigo-500/10 border border-indigo-500/25" },
  ];
  if (sizeStr) tags.push({ label: sizeStr, class: SIZE_TAG_CLASS });

  return {
    category: "UPLOAD",
    badgeLabel: "UPLOADING",
    badgeClass: "bg-indigo-500/15 text-indigo-300 border border-indigo-500/30",
    icon: Icons.upload,
    iconBg: "bg-indigo-500/10 border-indigo-500/25 text-indigo-400",
    title: filename,
    description: `Dispatched stream upload to ${hostName}${sizeStr ? ` (${sizeStr})` : ""}.`,
    filename,
    size: sizeStr,
    host: hostName,
    savedPath: "",
    tags,
    relativeTime: relTime,
    action: { label: "Upload Manager", href: "/uploder" },
    url: "",
  };
};
