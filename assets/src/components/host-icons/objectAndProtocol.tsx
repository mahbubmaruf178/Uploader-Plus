import { makeBrandSvg, type HostIconFn } from "./factory";

export const cloudflare_r2: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M17.5 18.2H7a4.3 4.3 0 0 1-.5-8.6A5.4 5.4 0 0 1 17 8a4.1 4.1 0 0 1 .5 10.2Z" fill="#F38020" />
    <polygon points="12.8 8.8 8.7 13.8 12 13.8 11 18.2 15.6 12.6 12.4 12.6" fill="#FFFFFF" />
  </>
));

export const s3: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M4.5 6.5 12 3l7.5 3.5-2.1 12.2L12 21l-5.4-2.3L4.5 6.5Z" fill="#E25444" />
    <ellipse cx="12" cy="6.5" rx="7.5" ry="2.4" fill="#F59E0B" />
    <path d="M7.5 12.2c2.5 1.1 6.5 1.1 9 0" stroke="#FEF3C7" stroke-width="1.6" stroke-linecap="round" />
  </>
));

export const storj: HostIconFn = makeBrandSvg(() => (
  <>
    <polygon points="12 2.3 20.5 7.2 20.5 16.8 12 21.7 3.5 16.8 3.5 7.2" fill="#2683FF" />
    <path d="M15.6 15.3H8.8a2.7 2.7 0 0 1-.3-5.3 3.4 3.4 0 0 1 6.6-1 2.6 2.6 0 0 1 .5 6.3Z" fill="#FFFFFF" />
  </>
));

export const cloudinary: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M17.4 18.2H7.2a4.4 4.4 0 0 1-.4-8.8A5.5 5.5 0 0 1 17.3 7.8a4.2 4.2 0 0 1 .1 10.4Z" fill="#3448C5" />
    <path d="M12 10.5v5.5M9.8 12.7 12 10.5l2.2 2.2" stroke="#FACC15" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
  </>
));

export const netstorage: HostIconFn = makeBrandSvg(() => (
  <>
    <circle cx="12" cy="12" r="10" fill="#0D9488" />
    <path d="M5.5 11.2c3.5-3.2 9.5-3.2 13 0M6.8 15c3-2.2 7.4-2.2 10.4 0" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round" />
    <circle cx="12" cy="8.2" r="1.4" fill="#99F6E4" />
  </>
));

export const ftp: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2.5" y="3.5" width="19" height="7.5" rx="2.2" fill="#4F46E5" />
    <rect x="2.5" y="13" width="19" height="7.5" rx="2.2" fill="#3B82F6" />
    <circle cx="6.2" cy="7.2" r="1.2" fill="#A5F3FC" />
    <circle cx="6.2" cy="16.8" r="1.2" fill="#A5F3FC" />
    <path d="M13.5 7.2h4.2M13.5 16.8h4.2" stroke="#E0E7FF" stroke-width="1.7" stroke-linecap="round" />
  </>
));
