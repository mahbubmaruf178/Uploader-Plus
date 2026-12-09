/**
 * Helper functions and host configuration presets for AutoMotion:
 * - Default video & audio file extension definitions.
 * - Supported hosting provider catalogue and metadata.
 * - Extension sanitization and default account resolution.
 */

import type { JSX } from "solid-js";
import { providersSignal } from "@/lib/providers";
import { getHostIcon } from "@/components/Icons";

export interface AvailableHost {
  id: string;
  name: string;
  icon: (cls?: string) => JSX.Element;
}

/** Default matched video/audio extensions for automated ingestion. */
export const DEFAULT_EXTS: string[] = ["mp4", "mp5", "mkv", "mp3"];

/** Supported cloud and video host provider registry driven by the central providers catalog. */
export const getAvailableHosts = (): AvailableHost[] =>
  providersSignal.value.map((p) => ({
    id: p.id,
    name: p.display_name,
    icon: (cls?: string) => getHostIcon(p.id, cls),
  }));

export function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export function formatSpeed(bytesPerSecond: number): string {
  if (!bytesPerSecond || bytesPerSecond <= 0) return "0 B/s";
  const units = ["B/s", "KB/s", "MB/s", "GB/s", "TB/s"];
  let i = 0;
  let s = Number(bytesPerSecond);
  while (s >= 1024 && i < units.length - 1) {
    s /= 1024;
    i++;
  }
  return `${s.toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
}

export const normalizeExts = (exts: string[] | null | undefined): string[] => {
  if (!Array.isArray(exts) || exts.length === 0) return [...DEFAULT_EXTS];
  const clean = exts
    .map((e) => String(e || "").trim().toLowerCase().replace(/^\./, ""))
    .filter(Boolean);
  return clean.length > 0 ? Array.from(new Set(clean)) : [...DEFAULT_EXTS];
};

export const getDefaultAccountForHost = (
  hostName: string,
  accList: Array<Record<string, any>> = []
): string => {
  const h = (hostName || "doodstream").toLowerCase();
  const match = (accList || []).find(
    (a) => a.host?.toLowerCase() === h && a.title
  );
  return match ? match.title : `${h} upload`;
};

export const AM_STYLES = `
  /* Status pill */
  .am-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 700;
    padding: 4px 10px;
    border-radius: 999px;
  }
  .am-status-active {
    background: rgba(16, 185, 129, 0.1);
    color: #10b981;
    border: 1px solid rgba(16, 185, 129, 0.25);
  }
  .am-status-paused {
    background: rgba(245, 158, 11, 0.1);
    color: #f59e0b;
    border: 1px solid rgba(245, 158, 11, 0.25);
  }
  .am-pulse-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.2);
  }

  /* Host selector buttons */
  .am-host-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 14px;
    border-radius: 12px;
    background: #090e17;
    border: 1px solid #1e293b;
    color: #94a3b8;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .am-host-btn:hover {
    border-color: #334155;
    color: #f1f5f9;
  }
  .am-host-btn-active {
    background: rgba(99, 102, 241, 0.15);
    border-color: #6366f1;
    color: #fff;
    box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2);
  }

  /* Inputs */
  .am-input {
    width: 100%;
    background: #090e17;
    border: 1px solid #1e293b;
    border-radius: 10px;
    padding: 8px 12px;
    color: #e2e8f0;
    font-size: 13px;
    outline: none;
    transition: all 0.15s;
  }
  .am-input:focus {
    border-color: #6366f1;
    box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.15);
  }

  /* Toggle Switch */
  .am-toggle-track {
    width: 44px;
    height: 24px;
    border-radius: 999px;
    background: #1e293b;
    position: relative;
    transition: background 0.2s ease;
  }
  .am-toggle-on {
    background: #4f46e5;
  }
  .am-toggle-thumb {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #fff;
    position: absolute;
    top: 3px;
    left: 3px;
    transition: transform 0.2s ease;
  }
  .am-toggle-on .am-toggle-thumb {
    transform: translateX(20px);
  }

  /* Tag container */
  .am-tag-container {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    background: #090e17;
    border: 1px solid #1e293b;
    border-radius: 12px;
    padding: 8px 12px;
    min-height: 48px;
  }
  .am-tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #1e293b;
    border: 1px solid #334155;
    color: #f1f5f9;
    padding: 4px 10px;
    border-radius: 8px;
    font-size: 12px;
  }
  .am-tag-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #6366f1;
  }
  .am-tag-close {
    background: none;
    border: none;
    color: #94a3b8;
    cursor: pointer;
    font-size: 10px;
    padding: 0 2px;
    transition: color 0.1s;
  }
  .am-tag-close:hover {
    color: #f43f5e;
  }
  .am-tag-input {
    background: transparent;
    border: none;
    outline: none;
    font-size: 12px;
    color: #fff;
    width: 80px;
  }

  /* Badges */
  .am-host-badge {
    display: inline-block;
    padding: 3px 8px;
    border-radius: 6px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.3px;
  }
  .am-badge-doodstream { background: rgba(168, 85, 247, 0.12); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.28); }
  .am-badge-streamtape { background: rgba(14, 165, 233, 0.12); color: #38bdf8; border: 1px solid rgba(14, 165, 233, 0.28); }
  .am-badge-google_drive { background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.28); }
  .am-badge-onedrive { background: rgba(56, 189, 248, 0.12); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.28); }
  .am-badge-dropbox { background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.28); }
  .am-badge-cloudflare_r2 { background: rgba(249, 115, 22, 0.12); color: #fb923c; border: 1px solid rgba(249, 115, 22, 0.28); }
  .am-badge-pikpak { background: rgba(99, 102, 241, 0.12); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.28); }
  .am-badge-pikpak_share { background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.28); }
  .am-badge-mega { background: rgba(244, 63, 94, 0.12); color: #fb7185; border: 1px solid rgba(244, 63, 94, 0.28); }
  .am-badge-terabox { background: rgba(6, 182, 212, 0.12); color: #22d3ee; border: 1px solid rgba(6, 182, 212, 0.28); }
  .am-badge-mixdrop { background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.28); }
  .am-badge-lulustream { background: rgba(236, 72, 153, 0.12); color: #f472b6; border: 1px solid rgba(236, 72, 153, 0.28); }
  .am-badge-voe { background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.28); }
  .am-badge-ftp { background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.28); }
  .am-badge-netstorage { background: rgba(20, 184, 166, 0.12); color: #2dd4bf; border: 1px solid rgba(20, 184, 166, 0.28); }
  .am-badge-s3 { background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.28); }
  .am-badge-cloudinary { background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.28); }
  .am-badge-pcloud { background: rgba(6, 182, 212, 0.12); color: #22d3ee; border: 1px solid rgba(6, 182, 212, 0.28); }
  .am-badge-protondrive { background: rgba(139, 92, 246, 0.12); color: #a78bfa; border: 1px solid rgba(139, 92, 246, 0.28); }
  .am-badge-storj { background: rgba(14, 165, 233, 0.12); color: #38bdf8; border: 1px solid rgba(14, 165, 233, 0.28); }

  /* Toast */
  .am-toast {
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 18px;
    border-radius: 12px;
    font-size: 13px;
    font-weight: 600;
    z-index: 9999;
    display: flex;
    align-items: center;
    gap: 8px;
    box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5);
    animation: amSlideIn 0.2s ease-out;
  }
  .am-toast-success { background: #064e3b; border: 1px solid #059669; color: #ecfdf5; }
  .am-toast-error { background: #7f1d1d; border: 1px solid #dc2626; color: #fef2f2; }
  @keyframes amSlideIn {
    from { opacity: 0; transform: translateY(-10px); }
    to { opacity: 1; transform: translateY(0); }
  }
`;
