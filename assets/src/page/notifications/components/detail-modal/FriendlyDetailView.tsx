import type { JSX } from "solid-js";
import type { NotificationItem } from "@/types/app";
import { formatLogDate, formatLogTime, type FriendlyNotification } from "../../helpers";
import { selectedLogSignal } from "../../signals";
import { FriendlyDetailGrid } from "./FriendlyDetailGrid";
import {
  DeveloperDiagnostics,
  FriendlyDetailFooter,
  FriendlyDetailHeader,
} from "./FriendlyDetailSections";

export function FriendlyDetailView(props: { log: NotificationItem; friendly: FriendlyNotification }): JSX.Element {
  const closeModal = () => { selectedLogSignal.value = null; };
  const timestampText = () => {
    const t = formatLogTime(props.log.timestamp);
    const d = formatLogDate(props.log.timestamp);
    return d ? `${t} · ${d}` : t;
  };
  return (
    <div class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div class="bg-[#0D1424] border border-slate-800 rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl space-y-5 max-h-[90dvh] flex flex-col">
        <FriendlyDetailHeader friendly={props.friendly} onClose={closeModal} />
        <div class="space-y-4 overflow-y-auto overflow-x-hidden pr-1 flex-1 scrollbar-thin">
          <div class="bg-slate-900/70 border border-slate-800/80 rounded-2xl p-4 overflow-hidden">
            <p class="text-xs sm:text-sm text-slate-200 font-normal leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
              {props.friendly.description}
            </p>
          </div>
          <FriendlyDetailGrid friendly={props.friendly} timestampText={timestampText()} />
          <DeveloperDiagnostics log={props.log} />
        </div>
        <FriendlyDetailFooter action={props.friendly.action} onClose={closeModal} />
      </div>
    </div>
  );
}
