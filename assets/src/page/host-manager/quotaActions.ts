/**
 * Host service listing, configuration loading, and connection/quota probes.
 */

import { getHostIcon } from "@/components/Icons";
import {
  providersSignal,
  s3ProvidersSignal,
  providersLoadedSignal,
  fetchProviders,
  getS3ProviderSpec,
  type S3ProviderSpec,
} from "@/lib/providers";
import type { HostAccount, HostServiceConfig } from "@/types/app";
import { getHostMeta } from "./helpers";
import {
  hostGroup,
  hostsSignal,
  loadingSignal,
  testingItemsSignal,
  showToast,
  type HostCategoryFilter,
  type HostServiceItem,
} from "./state";

const mapDriverCategory = (
  key: string,
  driverCategory?: string
): Exclude<HostCategoryFilter, "all" | "configured"> => {
  if (key === "s3" || key === "cloudflare_r2" || key === "storj") return "s3";
  if (key === "ftp" || key === "netstorage" || key === "cloudinary") return "network";
  if (driverCategory === "video") return "video";
  if (driverCategory === "protocol") return "network";
  return "cloud";
};

const toS3ServiceItem = (sp: S3ProviderSpec, subAccounts: HostAccount[], badge: string): HostServiceItem => ({
  cardKey: `s3:${sp.id}`,
  key: "s3",
  s3ProviderId: sp.id,
  name: sp.name,
  category: "s3",
  badgeLabel: sp.location_constraint_required ? "S3 · REGION" : "S3",
  icon: (cls = "w-5 h-5") => getHostIcon("s3", cls, sp.id),
  badge,
  upload_url: sp.default_endpoint || sp.endpoint_placeholder,
  upload: subAccounts,
});

const buildS3ServiceItems = (s3Config: HostServiceConfig): HostServiceItem[] => {
  const s3Meta = getHostMeta("s3");
  const accountsBySub = new Map<string, HostAccount[]>();
  for (const acc of s3Config.upload || []) {
    const subId = getS3ProviderSpec(acc.device_id).id;
    const bucket = accountsBySub.get(subId);
    if (bucket) bucket.push(acc);
    else accountsBySub.set(subId, [acc]);
  }
  const items: HostServiceItem[] = [];
  for (const sp of s3ProvidersSignal.value) {
    const subAccounts = accountsBySub.get(sp.id) || [];
    if ((sp.id === "cloudflare" || sp.id === "storj") && subAccounts.length === 0) continue;
    items.push(toS3ServiceItem(sp, subAccounts, s3Meta.badge));
  }
  return items;
};

export const getServicesList = (): HostServiceItem[] => {
  const hosts = hostsSignal.value;
  if (!hosts) return [];

  const registeredProviders = providersSignal.value;
  const registeredMap = new Map(registeredProviders.map((p) => [p.id, p]));
  const keys = Array.from(
    new Set([...registeredProviders.map((p) => p.id), ...Object.keys(hosts)])
  );

  const items: HostServiceItem[] = [];
  for (const key of keys) {
    if (!hosts[key]) continue;
    if (key === "s3") {
      items.push(...buildS3ServiceItems(hosts["s3"]));
      continue;
    }

    const meta = getHostMeta(key);
    const providerInfo = registeredMap.get(key);
    items.push({
      cardKey: key,
      key,
      name: meta.label,
      category: mapDriverCategory(key, providerInfo?.category),
      icon: meta.icon,
      badge: meta.badge,
      upload_url: hosts[key].upload_url,
      upload: hosts[key].upload || [],
    });
  }

  return items;
};

export const fetchHosts = async (): Promise<void> => {
  loadingSignal.value = true;
  try {
    if (!providersLoadedSignal.value) {
      void fetchProviders();
    }
    const res = await hostGroup.get("read", {});
    if (res && res.status === "ok") {
      hostsSignal.value = res.host;
    } else {
      showToast(res?.message || "Failed to load host configuration", "error");
    }
  } catch (err) {
    console.error("Failed to read host config:", err);
    showToast("Error connecting to server", "error");
  } finally {
    loadingSignal.value = false;
  }
};

export const testConnection = async (hostname: string, account: HostAccount): Promise<void> => {
  const key = `${hostname}-${account.title}`;
  if (testingItemsSignal.value[key]) return;

  testingItemsSignal.value = { ...testingItemsSignal.value, [key]: true };
  try {
    const res = await hostGroup.get(`${hostname}-files`, { title: account.title });
    if (res && res.status === "ok") {
      showToast(`Connection to ${account.title} (${hostname}) verified successfully!`, "success");
    } else {
      showToast(
        `Connection failed: ${res?.message || "Invalid credentials"}`,
        "error",
        `Connection Failed — ${account.title} (${hostname})`
      );
    }
  } catch (err: any) {
    showToast(
      `Connection test failed: ${err.message}`,
      "error",
      `Connection Failed — ${account.title} (${hostname})`
    );
  } finally {
    const next = { ...testingItemsSignal.value };
    delete next[key];
    testingItemsSignal.value = next;
  }
};
