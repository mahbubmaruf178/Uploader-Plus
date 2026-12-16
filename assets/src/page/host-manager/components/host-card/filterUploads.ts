import { getS3ProviderSpec } from "@/lib/providers";
import type { HostAccount } from "@/types/app";
import type { HostServiceItem } from "../../signals";

function matchesUploadQuery(u: HostAccount, query: string, serviceKey: string): boolean {
  if ((u.title || "").toLowerCase().includes(query)) return true;
  if (serviceKey !== "s3") return false;
  const sp = getS3ProviderSpec(u.device_id);
  return (
    sp.name.toLowerCase().includes(query) ||
    sp.id.toLowerCase().includes(query) ||
    (u.host || "").toLowerCase().includes(query)
  );
}

export function filterServiceUploads(service: HostServiceItem, rawQuery: string): HostAccount[] {
  const query = rawQuery.trim().toLowerCase();
  const list = service.upload || [];
  if (!query) return list;
  const providerMatched =
    service.name.toLowerCase().includes(query) ||
    service.key.toLowerCase().includes(query) ||
    (service.s3ProviderId || "").toLowerCase().includes(query) ||
    (service.upload_url || "").toLowerCase().includes(query);
  return providerMatched ? list : list.filter((u) => matchesUploadQuery(u, query, service.key));
}
