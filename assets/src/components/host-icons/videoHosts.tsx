import { makeBrandSvg, type HostIconFn } from "./factory";

export const doodstream: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="6" fill="#7C3AED" />
    <circle cx="12" cy="12" r="7" fill="#4C1D95" />
    <polygon points="10 8.5 16.2 12 10 15.5" fill="#FDE047" />
  </>
));

export const streamtape: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="4.5" width="20" height="15" rx="3.5" fill="#0891B2" />
    <circle cx="8" cy="12" r="2.7" fill="#ECFEFF" />
    <circle cx="16" cy="12" r="2.7" fill="#ECFEFF" />
    <circle cx="8" cy="12" r="1.1" fill="#0E7490" />
    <circle cx="16" cy="12" r="1.1" fill="#0E7490" />
    <path d="M8 14.7h8" stroke="#67E8F9" stroke-width="1.6" stroke-linecap="round" />
  </>
));

export const mixdrop: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M12 2.4 17.8 8.3a8.2 8.2 0 1 1-11.6 0L12 2.4Z" fill="#2563EB" />
    <path d="M10 11.4 15.2 14.4 10 17.4v-6Z" fill="#FFFFFF" />
  </>
));

export const lulustream: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="6" fill="#DB2777" />
    <path d="M6.4 16.8a6.8 6.8 0 0 1 0-9.6M17.6 7.2a6.8 6.8 0 0 1 0 9.6" stroke="#FBCFE8" stroke-width="1.8" stroke-linecap="round" />
    <circle cx="12" cy="12" r="3" fill="#FFFFFF" />
  </>
));

export const voe: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="6" fill="#D97706" />
    <polygon points="6.8 7.2 15.2 12 6.8 16.8" fill="#FFFFFF" />
    <rect x="16.4" y="7.2" width="2.2" height="9.6" rx="1" fill="#FEF3C7" />
  </>
));
