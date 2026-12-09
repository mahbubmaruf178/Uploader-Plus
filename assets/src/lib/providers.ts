/**
 * Centralized frontend host provider registry.
 *
 * Syncs live from the Go backend (`host/providers` WS RPC) so adding or removing
 * a host driver in Go automatically propagates metadata, badges, icons, and account
 * form fields across every SolidJS page.
 */

import type { JSX } from "solid-js";
import { signal } from "@/lib/signal";
import ws from "@/lib/ws";
import { getHostIcon } from "@/components/Icons";

export interface ProviderFieldSpec {
  key: string;
  label: string;
  placeholder?: string;
  type?: string;
  required?: boolean;
  mono?: boolean;
  col?: "host" | "port" | string;
}

export interface ProviderInfo {
  id: string;
  display_name: string;
  option_label?: string;
  short_label: string;
  category: string;
  accent_color: string;
  upload_url?: string;
  has_oauth?: boolean;
  oauth_title?: string;
  aliases?: string[];
  description?: string;
  fields?: ProviderFieldSpec[];
}

export interface ProviderColorStyle {
  badge: string;
  badgeBordered: string;
  colorClass: string;
  btnClass: string;
}

export interface ProviderBadgeMeta {
  id: string;
  label: string;
  upperLabel: string;
  short: string;
  cls: string;
  badge: string;
  colorClass: string;
  btnClass: string;
  icon: (cls?: string) => JSX.Element;
}

// Explicit static Tailwind class map so Tailwind CSS v4 includes every palette token in the bundle.
const ACCENT_PALETTE: Record<string, ProviderColorStyle> = {
  purple: {
    badge: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    badgeBordered: "bg-purple-500/10 text-purple-400 border border-purple-500/25",
    colorClass: "text-purple-300 hover:bg-purple-900/30 hover:text-purple-200",
    btnClass: "bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border-purple-500/20",
  },
  cyan: {
    badge: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    badgeBordered: "bg-cyan-500/10 text-cyan-400 border border-cyan-500/25",
    colorClass: "text-cyan-300 hover:bg-cyan-900/30 hover:text-cyan-200",
    btnClass: "bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border-cyan-500/20",
  },
  emerald: {
    badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    badgeBordered: "bg-emerald-500/10 text-emerald-400 border border-emerald-500/25",
    colorClass: "text-emerald-300 hover:bg-emerald-900/30 hover:text-emerald-200",
    btnClass: "bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/20",
  },
  sky: {
    badge: "bg-sky-500/10 text-sky-400 border-sky-500/20",
    badgeBordered: "bg-sky-500/10 text-sky-400 border border-sky-500/25",
    colorClass: "text-sky-300 hover:bg-sky-900/30 hover:text-sky-200",
    btnClass: "bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border-sky-500/20",
  },
  blue: {
    badge: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    badgeBordered: "bg-blue-500/10 text-blue-400 border border-blue-500/25",
    colorClass: "text-blue-300 hover:bg-blue-900/30 hover:text-blue-200",
    btnClass: "bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border-blue-500/20",
  },
  orange: {
    badge: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    badgeBordered: "bg-orange-500/10 text-orange-400 border border-orange-500/25",
    colorClass: "text-orange-300 hover:bg-orange-900/30 hover:text-orange-200",
    btnClass: "bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 border-orange-500/20",
  },
  teal: {
    badge: "bg-teal-500/10 text-teal-400 border-teal-500/20",
    badgeBordered: "bg-teal-500/10 text-teal-400 border border-teal-500/25",
    colorClass: "text-teal-300 hover:bg-teal-900/30 hover:text-teal-200",
    btnClass: "bg-teal-500/10 hover:bg-teal-500/20 text-teal-300 border-teal-500/20",
  },
  amber: {
    badge: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    badgeBordered: "bg-amber-500/10 text-amber-400 border border-amber-500/25",
    colorClass: "text-amber-300 hover:bg-amber-900/30 hover:text-amber-200",
    btnClass: "bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/20",
  },
  yellow: {
    badge: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    badgeBordered: "bg-yellow-500/10 text-yellow-400 border border-yellow-500/25",
    colorClass: "text-yellow-300 hover:bg-yellow-900/30 hover:text-yellow-200",
    btnClass: "bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-300 border-yellow-500/20",
  },
  violet: {
    badge: "bg-violet-500/10 text-violet-400 border-violet-500/20",
    badgeBordered: "bg-violet-500/10 text-violet-400 border border-violet-500/25",
    colorClass: "text-violet-300 hover:bg-violet-900/30 hover:text-violet-200",
    btnClass: "bg-violet-500/10 hover:bg-violet-500/20 text-violet-300 border-violet-500/20",
  },
  fuchsia: {
    badge: "bg-fuchsia-500/10 text-fuchsia-400 border-fuchsia-500/20",
    badgeBordered: "bg-fuchsia-500/10 text-fuchsia-400 border border-fuchsia-500/25",
    colorClass: "text-fuchsia-300 hover:bg-fuchsia-900/30 hover:text-fuchsia-200",
    btnClass: "bg-fuchsia-500/10 hover:bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/20",
  },
  indigo: {
    badge: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
    badgeBordered: "bg-indigo-500/10 text-indigo-400 border border-indigo-500/25",
    colorClass: "text-indigo-300 hover:bg-indigo-900/30 hover:text-indigo-200",
    btnClass: "bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 border-indigo-500/20",
  },
  rose: {
    badge: "bg-rose-500/10 text-rose-400 border-rose-500/20",
    badgeBordered: "bg-rose-500/10 text-rose-400 border border-rose-500/25",
    colorClass: "text-rose-300 hover:bg-rose-900/30 hover:text-rose-200",
    btnClass: "bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/20",
  },
  pink: {
    badge: "bg-pink-500/10 text-pink-400 border-pink-500/20",
    badgeBordered: "bg-pink-500/10 text-pink-400 border border-pink-500/25",
    colorClass: "text-pink-300 hover:bg-pink-900/30 hover:text-pink-200",
    btnClass: "bg-pink-500/10 hover:bg-pink-500/20 text-pink-300 border-pink-500/20",
  },
  slate: {
    badge: "bg-slate-500/10 text-slate-300 border-slate-500/20",
    badgeBordered: "bg-slate-500/10 text-slate-300 border border-slate-500/25",
    colorClass: "text-slate-300 hover:bg-slate-900/30 hover:text-slate-200",
    btnClass: "bg-slate-500/10 hover:bg-slate-500/20 text-slate-300 border-slate-500/20",
  },
};

// Initial fallback before the first `host/providers` RPC response completes.
// Once connected, `providersSignal` is replaced by the authoritative Go registry.
const FALLBACK_PROVIDERS: ProviderInfo[] = [
  { id: "doodstream", display_name: "Doodstream", short_label: "DOOD", category: "video", accent_color: "purple", aliases: ["dood"] },
  { id: "streamtape", display_name: "Streamtape", short_label: "ST", category: "video", accent_color: "cyan" },
  { id: "google_drive", display_name: "Google Drive", short_label: "GD", category: "cloud", accent_color: "emerald", has_oauth: true, oauth_title: "Google Cloud Console", aliases: ["googledrive"] },
  { id: "onedrive", display_name: "Microsoft OneDrive", short_label: "OD", category: "cloud", accent_color: "sky", has_oauth: true, oauth_title: "Azure Portal", aliases: ["one_drive"] },
  { id: "dropbox", display_name: "Dropbox", short_label: "DBX", category: "cloud", accent_color: "blue", has_oauth: true, oauth_title: "Dropbox App Console" },
  { id: "cloudflare_r2", display_name: "Cloudflare R2", short_label: "R2", category: "object", accent_color: "orange", aliases: ["r2", "s3_r2"] },
  { id: "netstorage", display_name: "Akamai NetStorage", short_label: "NS", category: "object", accent_color: "teal", aliases: ["akamai", "akamai_netstorage"] },
  { id: "s3", display_name: "Amazon S3 / Compatible", short_label: "S3", category: "object", accent_color: "amber", aliases: ["aws_s3"] },
  { id: "cloudinary", display_name: "Cloudinary", short_label: "CLD", category: "object", accent_color: "violet" },
  { id: "pcloud", display_name: "pCloud", short_label: "PC", category: "cloud", accent_color: "cyan", has_oauth: true, oauth_title: "pCloud App Console" },
  { id: "protondrive", display_name: "Proton Drive", short_label: "PD", category: "cloud", accent_color: "fuchsia", aliases: ["proton_drive", "proton"] },
  { id: "storj", display_name: "Storj DCS", short_label: "STJ", category: "object", accent_color: "blue", aliases: ["storj_dcs"] },
  { id: "pikpak", display_name: "PikPak", short_label: "PP", category: "cloud", accent_color: "indigo" },
  { id: "pikpak_share", display_name: "PikPak Share", short_label: "PK", category: "cloud", accent_color: "blue" },
  { id: "mega", display_name: "MEGA", short_label: "MEGA", category: "cloud", accent_color: "rose", aliases: ["mega_nz"] },
  { id: "terabox", display_name: "TeraBox", short_label: "TB", category: "cloud", accent_color: "amber" },
  { id: "mixdrop", display_name: "MixDrop", short_label: "MD", category: "video", accent_color: "blue", aliases: ["mixdrop_ag", "mixdrop_co"] },
  { id: "lulustream", display_name: "LuluStream", short_label: "LULU", category: "video", accent_color: "pink", aliases: ["lulu_stream", "lulu"] },
  { id: "voe", display_name: "VOE", short_label: "VOE", category: "video", accent_color: "amber", aliases: ["voe_sx", "voesx"] },
  { id: "ftp", display_name: "FTP / FTPS", short_label: "FTP", category: "protocol", accent_color: "indigo", aliases: ["ftps"] },
];

export const providersSignal = signal<ProviderInfo[]>(FALLBACK_PROVIDERS);
export const providersLoadedSignal = signal<boolean>(false);

export const fetchProviders = async (): Promise<ProviderInfo[]> => {
  try {
    const res = await ws.request("host/providers", {});
    if (res && res.status === "ok" && Array.isArray(res.providers) && res.providers.length > 0) {
      providersSignal.value = res.providers as ProviderInfo[];
      providersLoadedSignal.value = true;
      return providersSignal.value;
    }
  } catch (err) {
    console.warn("[Providers] Failed to fetch host/providers catalog:", err);
  }
  return providersSignal.value;
};

export const initProviders = (): (() => void) => {
  void fetchProviders();
  const onOpen = () => {
    void fetchProviders();
  };
  ws.on("ws/open", onOpen);
  return () => {
    ws.off("ws/open", onOpen);
  };
};

export const getProviderStyle = (accentColor?: string): ProviderColorStyle => {
  const key = (accentColor || "indigo").toLowerCase();
  return ACCENT_PALETTE[key] || ACCENT_PALETTE.indigo;
};

export const getProvider = (idOrAlias?: string | null): ProviderInfo | undefined => {
  const norm = String(idOrAlias || "").trim().toLowerCase();
  if (!norm) return undefined;
  const list = providersSignal.value;
  return list.find(
    (p) => p.id === norm || (Array.isArray(p.aliases) && p.aliases.includes(norm))
  );
};

export const getProviderName = (idOrAlias?: string | null): string => {
  const found = getProvider(idOrAlias);
  if (found) return found.display_name;
  const raw = String(idOrAlias || "").trim();
  if (!raw) return "Unknown";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};

export const getProviderOptionLabel = (idOrAlias?: string | null): string => {
  const found = getProvider(idOrAlias);
  if (found) return found.option_label || found.display_name;
  return getProviderName(idOrAlias);
};

export const getProviderFields = (idOrAlias?: string | null): ProviderFieldSpec[] => {
  const found = getProvider(idOrAlias);
  return found?.fields || [];
};

export const getProviderBadge = (idOrAlias?: string | null): ProviderBadgeMeta => {
  const found = getProvider(idOrAlias);
  const id = found?.id || String(idOrAlias || "").trim().toLowerCase() || "host";
  const label = found?.display_name || String(idOrAlias || "HOST");
  const clean = id.replace(/[^a-zA-Z0-9]/g, "");
  const short = found?.short_label || (clean.slice(0, 4) || "HOST").toUpperCase();
  const style = getProviderStyle(found?.accent_color || (found ? "indigo" : "slate"));
  return {
    id,
    label,
    upperLabel: label.toUpperCase(),
    short,
    cls: style.badgeBordered,
    badge: style.badge,
    colorClass: style.colorClass,
    btnClass: style.btnClass,
    icon: (cls = "w-3.5 h-3.5") => getHostIcon(id, cls),
  };
};
