import type { JSX } from "solid-js";
import { getProviderBadge } from "@/lib/providers";
import type { CloudAccountEntry } from "../../signals";
import { AccountQuotaMeter } from "./AccountQuotaMeter";

function categoryShortLabel(cat: string): string {
  if (cat === "cloud") return "Cloud Drive";
  if (cat === "object") return "Object Storage";
  if (cat === "video") return "Video Host";
  if (cat === "protocol") return "FTP / Network";
  return "Remote Storage";
}

function AccountCardTop(props: { acc: CloudAccountEntry }): JSX.Element {
  const badge = () => getProviderBadge(props.acc.hostname);
  const iconEl = () =>
    typeof props.acc.emoji === "function" ? props.acc.emoji("w-5 h-5") : badge().icon("w-5 h-5");
  return (
    <div class="flex items-start justify-between gap-3">
      <div class={`h-11 w-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 shrink-0 ${badge().cls}`}>
        {iconEl()}
      </div>
      <span class={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shrink-0 ${badge().cls}`}>
        {badge().upperLabel}
      </span>
    </div>
  );
}

function AccountCardFooter(props: { onOpen: () => void }): JSX.Element {
  return (
    <div class="mt-4 pt-3 border-t border-slate-800/75 flex items-center justify-between text-xs">
      <span class="text-slate-500 group-hover:text-slate-400 transition-colors font-medium">Explore Files</span>
      <button
        type="button"
        class="fm-acc-btn group-hover:bg-indigo-500 transition-all"
        onClick={(e) => { e.stopPropagation(); props.onOpen(); }}
      >
        <span>Open</span>
        <span class="group-hover:translate-x-0.5 transition-transform">→</span>
      </button>
    </div>
  );
}

export function AccountCard(props: { acc: CloudAccountEntry; onSelect: (acc: CloudAccountEntry) => void }): JSX.Element {
  const badge = () => getProviderBadge(props.acc.hostname);
  const title = () => props.acc.title || props.acc.label;
  return (
    <div
      onClick={() => props.onSelect(props.acc)}
      class="group relative h-full bg-[#0D1424] hover:bg-[#111A30] border border-slate-800/90 hover:border-indigo-500/50 rounded-2xl p-5 transition-all duration-200 cursor-pointer shadow-lg hover:shadow-indigo-500/10 flex flex-col"
      title={`Open ${title()} (${props.acc.serviceName})`}
    >
      <AccountCardTop acc={props.acc} />
      <div class="mt-3.5 space-y-1 min-w-0">
        <h3 class="text-[15px] font-bold text-slate-100 group-hover:text-indigo-300 transition-colors truncate" title={title()}>
          {title()}
        </h3>
        <p class="text-[11px] text-slate-400 truncate">
          {props.acc.serviceName} · {categoryShortLabel(props.acc.category)}
        </p>
      </div>
      <AccountQuotaMeter hostname={props.acc.hostname} title={props.acc.title} shortLabel={badge().short} />
      <AccountCardFooter onOpen={() => props.onSelect(props.acc)} />
    </div>
  );
}
