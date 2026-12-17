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

export interface S3ProviderSpec {
  id: string;
  name: string;
  endpoint_required: boolean;
  location_constraint_required: boolean;
  default_endpoint?: string;
  endpoint_placeholder: string;
  default_region?: string;
  location_placeholder?: string;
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
  { id: "s3", display_name: "Amazon S3 & Compatible", option_label: "Amazon S3 & S3-Compatible (33 Providers)", short_label: "S3", category: "object", accent_color: "amber", aliases: ["aws_s3", "s3_compatible"] },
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
  { id: "telegram", display_name: "Telegram", short_label: "TG", category: "cloud", accent_color: "sky", aliases: ["tg", "telegram_mtproto"] },
];

// Complete fallback catalog of all 33 supported S3-compatible providers.
// Synced live with `res.s3_providers` from the Go backend (`host/providers`).
const FALLBACK_S3_PROVIDERS: S3ProviderSpec[] = [
  { id: "aws", name: "Amazon S3", endpoint_required: false, location_constraint_required: false, default_endpoint: "https://s3.amazonaws.com", endpoint_placeholder: "https://s3.amazonaws.com (optional — auto-derived from region)", default_region: "us-east-1", location_placeholder: "us-east-1 (optional)" },
  { id: "idrive", name: "IDrive e2", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://xxxx.la.idrivee2-2.com", default_region: "us-east-1", location_placeholder: "Region (optional)" },
  { id: "cloudflare", name: "Cloudflare R2", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "https://<account_id>.r2.cloudflarestorage.com", default_region: "auto", location_placeholder: "auto (optional)" },
  { id: "minio", name: "MinIO", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://play.min.io or http://127.0.0.1:9000", default_region: "us-east-1", location_placeholder: "us-east-1 (optional)" },
  { id: "stackpath", name: "StackPath", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.us-east-2.stackpathstorage.com", default_region: "us-east-1", location_placeholder: "us-east-2 (optional)" },
  { id: "ceph", name: "Ceph", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.your-ceph-rgw.example.com", default_region: "us-east-1", location_placeholder: "Region (optional)" },
  { id: "other", name: "Other S3 Compatible", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "https://s3.example.com", default_region: "us-east-1", location_placeholder: "us-east-1 (optional)" },
  { id: "ionos", name: "IONOS", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3-eu-central-1.ionoscloud.com", default_region: "eu-central-1", location_placeholder: "eu-central-1 (optional)" },
  { id: "huaweiobs", name: "Huawei OBS", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://obs.ap-southeast-1.myhuaweicloud.com", default_region: "ap-southeast-1", location_placeholder: "ap-southeast-1 (optional)" },
  { id: "alibaba", name: "Alibaba Cloud OSS", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://oss-cn-hangzhou.aliyuncs.com", default_region: "cn-hangzhou", location_placeholder: "oss-cn-hangzhou (optional)" },
  { id: "tencentcos", name: "Tencent Cloud COS", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://cos.ap-guangzhou.myqcloud.com", default_region: "ap-guangzhou", location_placeholder: "ap-guangzhou (optional)" },
  { id: "linode", name: "Linode", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://us-east-1.linodeobjects.com", default_region: "us-east-1", location_placeholder: "us-east-1 (optional)" },
  { id: "gcs", name: "Google Cloud Storage S3", endpoint_required: true, location_constraint_required: false, default_endpoint: "https://storage.googleapis.com", endpoint_placeholder: "https://storage.googleapis.com", default_region: "auto", location_placeholder: "US / EU / ASIA (optional)" },
  { id: "digitalocean", name: "DigitalOcean", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://nyc3.digitaloceanspaces.com", default_region: "nyc3", location_placeholder: "nyc3 / sgp1 / fra1 (optional)" },
  { id: "ibmcos", name: "IBM COS", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.us-south.cloud-object-storage.appdomain.cloud", default_region: "us-south", location_placeholder: "us-south-standard (optional)" },
  { id: "synologyc2", name: "Synology C2", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://us-001.s3.synologyc2.net", default_region: "us-001", location_placeholder: "us-001 / eu-001 (optional)" },
  { id: "lyvecloud", name: "Seagate Lyve", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.us-east-1.lyvecloud.seagate.com", default_region: "us-east-1", location_placeholder: "us-east-1 (optional)" },
  { id: "arvan", name: "Arvan", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.ir-thr-at1.arvanstorage.ir", default_region: "ir-thr-at1", location_placeholder: "ir-thr-at1 (optional)" },
  { id: "wasabi", name: "Wasabi", endpoint_required: true, location_constraint_required: false, default_endpoint: "https://s3.wasabisys.com", endpoint_placeholder: "e.g. https://s3.wasabisys.com or https://s3.eu-central-1.wasabisys.com", default_region: "us-east-1", location_placeholder: "us-east-1 / eu-central-1 (optional)" },
  { id: "scaleway", name: "Scaleway", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.fr-par.scw.cloud", default_region: "fr-par", location_placeholder: "fr-par / nl-ams / pl-waw (optional)" },
  { id: "selectel", name: "Selectel", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.storage.selcloud.ru", default_region: "ru-1", location_placeholder: "ru-1 (optional)" },
  { id: "storj", name: "Storj", endpoint_required: true, location_constraint_required: false, default_endpoint: "https://gateway.storjshare.io", endpoint_placeholder: "https://gateway.storjshare.io", default_region: "global", location_placeholder: "global (optional)" },
  { id: "outscale", name: "Outscale", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://oos.eu-west-2.outscale.com", default_region: "eu-west-2", location_placeholder: "eu-west-2 (optional)" },
  { id: "magalu", name: "Magalu", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://br-se1.magaluobjects.com", default_region: "br-se1", location_placeholder: "br-se1 (optional)" },
  { id: "leviia", name: "Leviia", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.leviia.com", default_region: "fr-par", location_placeholder: "fr-par (optional)" },
  { id: "liara", name: "Liara", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://storage.iran.liara.space", default_region: "us-east-1", location_placeholder: "Region (optional)" },
  { id: "rackcorp", name: "RackCorp", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.rackcorp.com", default_region: "us-east-1", location_placeholder: "Region (optional)" },
  { id: "seaweedfs", name: "SeaweedFS", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. http://127.0.0.1:8333", default_region: "us-east-1", location_placeholder: "Region (optional)" },
  { id: "dreamhost", name: "DreamHost", endpoint_required: true, location_constraint_required: false, default_endpoint: "https://objects-us-east-1.dream.io", endpoint_placeholder: "https://objects-us-east-1.dream.io", default_region: "us-east-1", location_placeholder: "us-east-1 (optional)" },
  { id: "petabox", name: "Petabox", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. https://s3.petabox.io", default_region: "us-east-1", location_placeholder: "Region (optional)" },
  { id: "s3_server", name: "Custom S3 Server", endpoint_required: true, location_constraint_required: false, endpoint_placeholder: "e.g. http://127.0.0.1:9000 or https://s3.mydomain.com", default_region: "us-east-1", location_placeholder: "us-east-1 (optional)" },
  { id: "chinamobile", name: "China Mobile", endpoint_required: true, location_constraint_required: true, endpoint_placeholder: "e.g. https://eos-beijing-1.cmecloud.cn", default_region: "beijing-1", location_placeholder: "Required — e.g. beijing-1 / guangzhou-3" },
  { id: "qiniu", name: "Qiniu", endpoint_required: true, location_constraint_required: true, endpoint_placeholder: "e.g. https://s3.cn-east-1.qiniucs.com", default_region: "cn-east-1", location_placeholder: "Required — e.g. cn-east-1 / cn-north-1 / cn-south-1" },
];

export const providersSignal = signal<ProviderInfo[]>(FALLBACK_PROVIDERS);
export const s3ProvidersSignal = signal<S3ProviderSpec[]>(FALLBACK_S3_PROVIDERS);
export const providersLoadedSignal = signal<boolean>(false);

export const getS3ProviderSpec = (idOrName?: string | null): S3ProviderSpec => {
  const list = s3ProvidersSignal.value;
  const norm = String(idOrName || "").trim().toLowerCase();
  if (!norm) return list[0] || FALLBACK_S3_PROVIDERS[0];
  return (
    list.find((p) => p.id === norm || p.name.toLowerCase() === norm) ||
    list[0] ||
    FALLBACK_S3_PROVIDERS[0]
  );
};

export const fetchProviders = async (): Promise<ProviderInfo[]> => {
  try {
    const res = await ws.request("host/providers", {});
    if (res && res.status === "ok" && Array.isArray(res.providers) && res.providers.length > 0) {
      providersSignal.value = res.providers as ProviderInfo[];
      if (Array.isArray(res.s3_providers) && res.s3_providers.length > 0) {
        s3ProvidersSignal.value = res.s3_providers as S3ProviderSpec[];
      }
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

export const getProviderBadge = (idOrAlias?: string | null, s3ProviderId?: string): ProviderBadgeMeta => {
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
    icon: (cls = "w-3.5 h-3.5") => getHostIcon(id, cls, s3ProviderId),
  };
};
