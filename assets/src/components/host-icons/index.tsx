import type { JSX } from "solid-js";
import {
  dropbox,
  google_drive,
  mega,
  onedrive,
  pcloud,
  pikpak,
  pikpak_share,
  protondrive,
  telegram,
  terabox,
} from "./cloudDrives";
import { makeBrandSvg, type HostIconFn } from "./factory";
import { cloudflare_r2, cloudinary, ftp, netstorage, s3, storj } from "./objectAndProtocol";
import { S3_PROVIDER_ICONS } from "./s3Providers";
import { doodstream, lulustream, mixdrop, streamtape, voe } from "./videoHosts";

export { type HostIconArg, type HostIconFn } from "./factory";

const fallbackCloudIcon: HostIconFn = makeBrandSvg(() => (
  <path d="M17.5 19H7a4.5 4.5 0 0 1-.4-9A5.5 5.5 0 0 1 17.3 8.2a4.2 4.2 0 0 1 .2 10.8Z" fill="#64748B" />
));

export const HOST_ICON_MAP: Record<string, HostIconFn> = {
  doodstream,
  dood: doodstream,
  streamtape,
  google_drive,
  googledrive: google_drive,
  onedrive,
  one_drive: onedrive,
  dropbox,
  cloudflare_r2,
  r2: cloudflare_r2,
  pikpak,
  pikpak_share,
  mega,
  mega_nz: mega,
  terabox,
  mixdrop,
  lulustream,
  lulu: lulustream,
  voe,
  ftp,
  ftps: ftp,
  netstorage,
  akamai: netstorage,
  s3,
  aws_s3: s3,
  cloudinary,
  pcloud,
  protondrive,
  proton_drive: protondrive,
  proton: protondrive,
  storj,
  telegram,
  tg: telegram,
};

export function getHostIcon(
  hostId: string,
  cls = "w-4 h-4 shrink-0 inline-block",
  s3ProviderId?: string
): JSX.Element {
  const norm = (hostId || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (norm === "s3" && s3ProviderId) {
    const s3Key = s3ProviderId.toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (S3_PROVIDER_ICONS[s3Key]) return S3_PROVIDER_ICONS[s3Key](cls);
  }
  if (HOST_ICON_MAP[norm]) return HOST_ICON_MAP[norm](cls);
  if (S3_PROVIDER_ICONS[norm]) return S3_PROVIDER_ICONS[norm](cls);
  return fallbackCloudIcon(cls);
}
