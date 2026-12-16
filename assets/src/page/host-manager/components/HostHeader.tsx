import { createMemo, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import { getServicesList } from "../signals";
import { buildCategoryTabs } from "./host-header/categoryTabs";
import { HostHeaderActions } from "./host-header/HostHeaderActions";
import { HostMetricsGrid } from "./host-header/HostMetricsGrid";
import { HostSearchAndTabs } from "./host-header/HostSearchAndTabs";
import { HostToastBanner } from "./host-header/HostToastBanner";

export function HostHeader(): JSX.Element {
  const services = createMemo(() => getServicesList());
  const totalAccounts = createMemo(() =>
    services().reduce((acc, s) => acc + (s.upload ? s.upload.length : 0), 0)
  );
  const categoryTabs = createMemo(() => buildCategoryTabs(services()));

  return (
    <div class="space-y-5 sm:space-y-6">
      <div class="flex flex-col md:flex-row md:items-center justify-between pb-4 sm:pb-6 border-b border-slate-800 gap-3 sm:gap-4">
        <div>
          <div class="flex items-center gap-2.5">
            <span class="inline-flex">{Icons.settings("w-6 h-6 text-indigo-400")}</span>
            <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">Host Manager</h1>
          </div>
          <p class="text-xs sm:text-sm text-slate-400 mt-1">
            Configure and manage cloud drives, S3-compatible providers, video hosts &amp; API keys
          </p>
        </div>
        <HostHeaderActions />
      </div>
      <HostToastBanner />
      <HostMetricsGrid serviceCount={services().length} accountCount={totalAccounts()} />
      <HostSearchAndTabs tabs={categoryTabs()} />
    </div>
  );
}
