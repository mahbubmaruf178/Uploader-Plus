import { makeBrandSvg, makeS3BadgeIcon, type HostIconFn } from "./factory";
import { cloudflare_r2, s3 as awsS3Icon, storj } from "./objectAndProtocol";

const wasabi: HostIconFn = makeBrandSvg(() => (
  <>
    <circle cx="12" cy="12" r="10" fill="#16A34A" />
    <path d="M6.4 8.5 9.2 16l2.8-5 2.8 5 2.8-7.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
  </>
));

const minio: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#C72C48" />
    <path d="M6.5 16.5V8l5.5 4.2L17.5 8v8.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="12" cy="6.2" r="1.3" fill="#FDA4AF" />
  </>
));

const digitalocean: HostIconFn = makeBrandSvg(() => (
  <>
    <circle cx="12" cy="12" r="9" fill="#0080FF" />
    <circle cx="12" cy="12" r="4.5" fill="#0D1424" />
    <rect x="3" y="12" width="4.5" height="4.5" rx="0.8" fill="#0D1424" />
    <rect x="8.8" y="13.2" width="3" height="3" rx="0.5" fill="#60A5FA" />
  </>
));

const gcs: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M12 3.2a7 7 0 0 1 6.7 5A4.2 4.2 0 0 1 18 16.5H6.8a4.6 4.6 0 0 1-.8-9.1A6.8 6.8 0 0 1 12 3.2Z" fill="#4285F4" />
    <circle cx="12" cy="12" r="2.8" fill="#FBBC05" />
    <path d="M6 16.5h12" stroke="#34A853" stroke-width="2.2" stroke-linecap="round" />
  </>
));

const idrive: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#0284C7" />
    <path d="M7.5 15.5V8.5h2v7h-2Zm4.5 0V8.5h4.2v1.8h-2.2v.9h1.9v1.7h-1.9v.8h2.3v1.8H12Z" fill="#FFFFFF" />
  </>
));

const alibaba: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="5" width="20" height="14" rx="7" fill="#FF6A00" />
    <path d="M7.5 12h9" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" />
    <path d="M6.2 9.2 9 12l-2.8 2.8M17.8 9.2 15 12l2.8 2.8" stroke="#FED7AA" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
  </>
));

const tencentcos: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M17.4 18.2H7.1a4.2 4.2 0 0 1-.4-8.4A5.4 5.4 0 0 1 17 8.2a4 4 0 0 1 .4 10Z" fill="#006EFF" />
    <path d="M8.5 12h7M12 9.2V16" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" />
  </>
));

const linode: HostIconFn = makeBrandSvg(() => (
  <>
    <polygon points="12 2.5 20 7.2 20 16.8 12 21.5 4 16.8 4 7.2" fill="#02B159" />
    <path d="M9.5 7.5v8.8h5.5" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
  </>
));

const scaleway: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#4F0599" />
    <path d="M15.8 8.3H10a2.2 2.2 0 0 0 0 4.4h4a2.2 2.2 0 0 1 0 4.4H8.2" stroke="#F5F3FF" stroke-width="2.1" stroke-linecap="round" />
  </>
));

const dreamhost: HostIconFn = makeBrandSvg(() => (
  <>
    <circle cx="12" cy="12" r="10" fill="#0073EC" />
    <path d="M7.5 12a4.5 4.5 0 1 0 9 0 4.5 4.5 0 0 0-9 0Z" stroke="#FFFFFF" stroke-width="2.2" />
    <circle cx="12" cy="12" r="1.5" fill="#38BDF8" />
  </>
));

const qiniu: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#07BEFF" />
    <circle cx="11.5" cy="11.5" r="4.6" stroke="#FFFFFF" stroke-width="2.1" />
    <path d="m14.8 14.8 3 3" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" />
  </>
));

const seaweedfs: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#059669" />
    <path d="M7.5 18c-.2-4 2.5-6.5 1.8-11M12 18c.4-4-2-7 .5-12M16.5 18c-.3-3.5 1.8-6 .4-10" stroke="#A7F3D0" stroke-width="1.9" stroke-linecap="round" />
  </>
));

export const S3_PROVIDER_ICONS: Record<string, HostIconFn> = {
  aws: awsS3Icon,
  wasabi,
  minio,
  digitalocean,
  gcs,
  idrive,
  alibaba,
  tencentcos,
  linode,
  scaleway,
  dreamhost,
  qiniu,
  seaweedfs,
  cloudflare: cloudflare_r2,
  storj,
  stackpath: makeS3BadgeIcon("#475569", "#94A3B8", "SP"),
  ceph: makeS3BadgeIcon("#DC2626", "#FCA5A5", "CEPH"),
  other: makeS3BadgeIcon("#6366F1", "#A5B4FC", "S3"),
  ionos: makeS3BadgeIcon("#003D8F", "#60A5FA", "IO"),
  huaweiobs: makeS3BadgeIcon("#CF0A2C", "#FDA4AF", "OBS"),
  ibmcos: makeS3BadgeIcon("#1D4ED8", "#93C5FD", "IBM"),
  synologyc2: makeS3BadgeIcon("#0EA5E9", "#BAE6FD", "C2"),
  lyvecloud: makeS3BadgeIcon("#15803D", "#86EFAC", "LYV"),
  arvan: makeS3BadgeIcon("#0F766E", "#5EEAD4", "ARV"),
  selectel: makeS3BadgeIcon("#1E40AF", "#93C5FD", "SEL"),
  outscale: makeS3BadgeIcon("#EA580C", "#FDBA74", "OUT"),
  magalu: makeS3BadgeIcon("#0086FF", "#BAE6FD", "MAG"),
  leviia: makeS3BadgeIcon("#7C3AED", "#DDD6FE", "LEV"),
  liara: makeS3BadgeIcon("#2563EB", "#93C5FD", "LIA"),
  rackcorp: makeS3BadgeIcon("#334155", "#38BDF8", "RC"),
  petabox: makeS3BadgeIcon("#B45309", "#FDE68A", "PBX"),
  s3_server: makeS3BadgeIcon("#4338CA", "#A5B4FC", "SRV"),
  chinamobile: makeS3BadgeIcon("#0369A1", "#7DD3FC", "CM"),
};
