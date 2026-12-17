import { makeBrandSvg, type HostIconFn } from "./factory";

export const google_drive: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M8.7 3.2h6.6l6.2 10.7H15L8.7 3.2Z" fill="#FFC107" />
    <path d="M2.5 13.9 8.7 3.2 12 8.9 5.8 19.6 2.5 13.9Z" fill="#0F9D58" />
    <path d="M5.8 19.6h12.4l3.3-5.7H9.1l-3.3 5.7Z" fill="#4285F4" />
    <path d="M8.7 3.2 12 8.9 15.3 3.2H8.7Z" fill="#1967D2" opacity="0.25" />
  </>
));

export const onedrive: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M14.8 9.2a4.8 4.8 0 0 0-8.9-1.1A4 4 0 0 0 6 16h9.2l2.4-2.1-2.8-4.7Z" fill="#0364B8" />
    <path d="M15.4 9.5a3.9 3.9 0 0 1 6.1 3.2c0 2.1-1.7 3.8-3.8 3.8H11l4.4-7Z" fill="#0078D4" />
    <path d="M6.2 11.4a3.6 3.6 0 0 0-.2 7.1h11.7a3.5 3.5 0 0 0 1-.2L11 11.2a4.4 4.4 0 0 0-4.8.2Z" fill="#28A8EA" />
  </>
));

export const dropbox: HostIconFn = makeBrandSvg(() => (
  <>
    <polygon points="7 4 2 7.2 7 10.4 12 7.2" fill="#0061FF" />
    <polygon points="17 4 12 7.2 17 10.4 22 7.2" fill="#0061FF" />
    <polygon points="2 13.6 7 16.8 12 13.6 7 10.4" fill="#3B82F6" />
    <polygon points="17 10.4 12 13.6 17 16.8 22 13.6" fill="#3B82F6" />
    <polygon points="12 15.1 7 18.3 12 21.4 17 18.3" fill="#0061FF" />
  </>
));

export const mega: HostIconFn = makeBrandSvg(() => (
  <>
    <circle cx="12" cy="12" r="10" fill="#D9272E" />
    <path d="M6.8 16V8.2l2.1-.1 3.1 4.1 3.1-4.1 2.1.1V16h-2.1v-4.6L12 15.1l-3.1-3.7V16H6.8Z" fill="#FFFFFF" />
  </>
));

export const protondrive: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2H18.5A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11Z" fill="#6D4AFF" />
    <path d="M3 9h18v8.5A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5V9Z" fill="#8B6EFF" />
    <path d="M12 10.5 16.5 13v2.4c0 1.9-1.9 3.3-4.5 3.9-2.6-.6-4.5-2-4.5-3.9V13l4.5-2.5Z" fill="#EDE9FE" />
  </>
));

export const pcloud: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M17.5 18.5H7.2a4.4 4.4 0 0 1-.4-8.8A5.5 5.5 0 0 1 17.4 8a4.2 4.2 0 0 1 .1 10.5Z" fill="#19B5CE" />
    <circle cx="11.8" cy="12.5" r="2.6" stroke="#FFFFFF" stroke-width="1.8" />
    <path d="M9.2 12.5v4.3" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round" />
  </>
));

export const pikpak: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#4F46E5" />
    <polygon points="13.4 4.5 6.8 13.3 11.4 13.3 10.2 19.5 17.2 10.7 12.4 10.7" fill="#38BDF8" />
  </>
));

export const pikpak_share: HostIconFn = makeBrandSvg(() => (
  <>
    <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#2563EB" />
    <circle cx="16.2" cy="7.5" r="2" fill="#FFFFFF" />
    <circle cx="7.8" cy="12" r="2" fill="#FFFFFF" />
    <circle cx="16.2" cy="16.5" r="2" fill="#FFFFFF" />
    <path d="M9.5 11.1 14.5 8.4M9.5 12.9l5 2.7" stroke="#93C5FD" stroke-width="1.7" stroke-linecap="round" />
  </>
));

export const terabox: HostIconFn = makeBrandSvg(() => (
  <>
    <path d="M17.2 18H7.2a4.3 4.3 0 0 1-.5-8.6A5.4 5.4 0 0 1 17 7.8a4.2 4.2 0 0 1 .2 10.2Z" fill="#0EA5E9" />
    <path d="m12 9.4 3.8 2v4L12 17.4l-3.8-2v-4l3.8-2Z" fill="#FDE047" />
    <path d="m12 13.4 3.8-2v4L12 17.4v-4Z" fill="#F59E0B" />
  </>
));

export const telegram: HostIconFn = makeBrandSvg(() => (
  <>
    <circle cx="12" cy="12" r="10" fill="#26A5E4" />
    <path d="m17.5 7.4-2.1 9.8c-.2.7-.6.9-1.2.6l-3.3-2.4-1.6 1.5c-.2.2-.3.3-.7.3l.2-3.4 6.2-5.6c.3-.2-.1-.4-.4-.2l-7.7 4.8-3.3-1c-.7-.2-.7-.7.2-1.1l12.8-4.9c.6-.2 1.1.2.9 1Z" fill="#FFFFFF" />
  </>
));
