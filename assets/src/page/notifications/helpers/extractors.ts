import { KNOWN_HOSTS } from "./constants";

export const extractFilename = (text: string): string => {
  const pathMatch = text.match(/path:\s*([^)]+)/i);
  let candidate = pathMatch ? pathMatch[1].trim() : text;

  const forMatch = text.match(/(?:for|uploading)\s+([^:([\n\r]+)/i);
  if (!pathMatch && forMatch) {
    candidate = forMatch[1].trim();
  }

  candidate = candidate
    .replace(/["']/g, "")
    .replace(/\(size:.*?\)/gi, "")
    .replace(/\[.*?\]/g, "")
    .trim();

  const parts = candidate.split(/[\\/]/);
  let name = parts[parts.length - 1] || candidate;

  name = name.replace(/^https?:\/\/[^/]+\//, "").replace(/\?.*$/, "").trim();
  return name.length > 80 ? name.slice(0, 77) + "..." : name;
};

export const extractSize = (text: string): string => {
  const sizeMatch = text.match(/size:\s*([\d.]+)\s*(mb|gb|kb|bytes|b)?/i);
  if (!sizeMatch) return "";
  const num = parseFloat(sizeMatch[1]);
  const unit = (sizeMatch[2] || "B").toUpperCase();
  if (unit === "MB") return `${num.toFixed(1)} MB`;
  if (unit === "GB") return `${num.toFixed(2)} GB`;
  if (unit === "KB") return `${num.toFixed(0)} KB`;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  if (num < 1024 * 1024 * 1024) return `${(num / 1024 / 1024).toFixed(1)} MB`;
  return `${(num / 1024 / 1024 / 1024).toFixed(2)} GB`;
};

export const extractUrl = (text: string): string => {
  const urlMatch = text.match(/https?:\/\/[^\s"',}\]]+/i);
  return urlMatch ? urlMatch[0] : "";
};

export const detectHostName = (cleanLowerMsg: string, fallback = ""): string => {
  for (const h of KNOWN_HOSTS) {
    if (cleanLowerMsg.includes(h)) {
      return h.charAt(0).toUpperCase() + h.slice(1);
    }
  }
  return fallback;
};

export const cleanErrorMessage = (rawMsg: string): string => {
  let cleanErr = rawMsg
    .replace(/^.*?\[(?:download|upload|automotion|torrent|host)\]\s*/i, "")
    .replace(/^.*?(?:failed|error)\s*(?:for\s+[^:]+)?:\s*/i, "")
    .trim();

  cleanErr = cleanErr.replace(/^for\s+[^:]+:\s*/i, "").trim();

  if (cleanErr.includes("{") && cleanErr.includes("}")) {
    if (cleanErr.includes('"files": []') || cleanErr.includes('"files": [ ]')) {
      return "Host server did not return a file code. Account quota may be full or file already exists.";
    }
    return (
      cleanErr.replace(/\{.*?\}/g, "").trim() ||
      "Remote server rejected request or connection timed out."
    );
  }
  return cleanErr;
};
