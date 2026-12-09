/**
 * State signals and operations for the Remote Cloud Files browser.
 *
 * Responsibilities:
 * - Browsing remote folders across 20+ supported cloud hosts (Streamtape, Doodstream, Google Drive, R2, etc.).
 * - Managing remote accounts directory and active folder navigation stacks.
 * - Cross-host file copying using streaming copy without disk storage.
 * - Remote file operations (rename, delete, folder creation, URL video preview).
 * - Cross-session clipboard state synchronized with localStorage.
 */

import type { JSX } from "solid-js";
import { signal, computed } from "@/lib/signal";
import { providersSignal } from "@/lib/providers";
import { getHostIcon } from "@/components/Icons";
import ws from "@/lib/ws";
import type { HostServiceConfig } from "@/types/app";

export interface CloudAccountEntry {
  key: string;
  hostname: string;
  title: string;
  label: string;
  serviceName: string;
  emoji: (cls?: string) => JSX.Element;
}

export interface ClipboardItem {
  mode: "copy" | "cut" | string;
  srcHostname: string;
  srcAccountTitle?: string;
  isFolder?: boolean;
  fileId?: string;
  fileName?: string;
  fileSize?: number;
  downloadUrl?: string;
  item?: any;
  [key: string]: any;
}

export const hostsSignal = signal<Record<string, HostServiceConfig> | null>(null);
export const loadingHostsSignal = signal<boolean>(true);
export const selectedAccountSignal = signal<CloudAccountEntry | null>(null);
export const searchQuerySignal = signal<string>("");

// Initialize clipboard from localStorage or window global
const initialClipboard: ClipboardItem | null = (() => {
  try {
    if (typeof window !== "undefined" && window.__UPLOADER_CLIPBOARD__) {
      return window.__UPLOADER_CLIPBOARD__ as ClipboardItem;
    }
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem("uploader_clipboard") : null;
    return raw ? (JSON.parse(raw) as ClipboardItem) : null;
  } catch (_e) {
    return null;
  }
})();

export const clipboardItemSignal = signal<ClipboardItem | null>(initialClipboard);

export const setSharedClipboard = (item: ClipboardItem | null): void => {
  clipboardItemSignal.value = item;
  try {
    if (typeof window !== "undefined") {
      window.__UPLOADER_CLIPBOARD__ = item;
    }
    if (typeof localStorage !== "undefined") {
      if (item) {
        localStorage.setItem("uploader_clipboard", JSON.stringify(item));
      } else {
        localStorage.removeItem("uploader_clipboard");
      }
    }
  } catch (_e) {}
};

export const fetchHostConfigs = (): void => {
  loadingHostsSignal.value = true;
  const hostGroup = ws.group("host");
  hostGroup
    .get("read", {})
    .then((res) => {
      loadingHostsSignal.value = false;
      if (res && res.status === "ok" && res.host) {
        hostsSignal.value = res.host;
      }
    })
    .catch((err) => {
      console.error("Failed to load host config:", err);
      loadingHostsSignal.value = false;
    });
};

export const accountsComputed = computed<CloudAccountEntry[]>(() => {
  const hosts = hostsSignal.value;
  const accounts: CloudAccountEntry[] = [];
  if (!hosts) return accounts;

  providersSignal.value.forEach((prov) => {
    const id = prov.id;
    const serviceName = prov.display_name;
    const emoji = (cls = "w-4 h-4") => getHostIcon(id, cls);
    const list = hosts[id]?.upload;
    if (Array.isArray(list)) {
      list.forEach((u, idx) => {
        accounts.push({
          key: `${id}:${u.title || idx}`,
          hostname: id,
          title: u.title || "",
          label: u.title || `${serviceName} Account ${idx + 1}`,
          serviceName,
          emoji,
        });
      });
    }
  });

  return accounts;
});

export const filteredAccountsComputed = computed<CloudAccountEntry[]>(() => {
  const accounts = accountsComputed.value;
  const q = searchQuerySignal.value.toLowerCase().trim();
  if (!q) return accounts;
  return accounts.filter((acc) => {
    return (
      (acc.title && acc.title.toLowerCase().includes(q)) ||
      (acc.label && acc.label.toLowerCase().includes(q)) ||
      (acc.serviceName && acc.serviceName.toLowerCase().includes(q))
    );
  });
});
