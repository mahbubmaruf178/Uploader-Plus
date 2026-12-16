import { Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import type { SystemStartupController } from "./useSystemStartup";
import {
  SoftwareUpdateHeader,
  UpdateAvailableCard,
  UpdateIdleBanner,
  UpdateUpToDateBanner,
} from "./software-update/SoftwareUpdateSections";

export function SoftwareUpdateCard(props: { ctrl: SystemStartupController }): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4.5 sm:p-6 shadow-xl space-y-5">
      <SoftwareUpdateHeader ctrl={props.ctrl} />
      <Show when={props.ctrl.updateError()}>
        {(err) => (
          <div class="rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border bg-rose-500/10 border-rose-500/30 text-rose-300">
            {Icons.alert("w-4 h-4 shrink-0")}
            <span>{err()}</span>
          </div>
        )}
      </Show>
      <Show when={!props.ctrl.updateResult() && !props.ctrl.updateError()}>
        <UpdateIdleBanner />
      </Show>
      <Show when={props.ctrl.updateResult() && !props.ctrl.updateResult()?.update_available}>
        <UpdateUpToDateBanner ctrl={props.ctrl} />
      </Show>
      <Show when={props.ctrl.updateResult() && props.ctrl.updateResult()?.update_available}>
        <UpdateAvailableCard ctrl={props.ctrl} />
      </Show>
    </div>
  );
}
