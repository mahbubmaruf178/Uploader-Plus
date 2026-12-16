import { Show, createMemo, type JSX } from "solid-js";
import type { NotificationItem } from "@/types/app";
import { parseFriendlyNotification } from "../helpers";
import { selectedLogSignal, viewTabSignal } from "../signals";
import { FriendlyDetailView } from "./detail-modal/FriendlyDetailView";
import { RawLogDetailView } from "./detail-modal/RawLogDetailView";

function NotificationDetailModalContent(props: { log: NotificationItem }): JSX.Element {
  const isRaw = () => viewTabSignal.value === "RAW_LOGS";
  const friendly = createMemo(() => parseFriendlyNotification(props.log));
  return (
    <Show when={!isRaw() && friendly()} fallback={<RawLogDetailView log={props.log} />}>
      {(f) => <FriendlyDetailView log={props.log} friendly={f()} />}
    </Show>
  );
}

export function NotificationDetailModal(): JSX.Element {
  return (
    <Show when={selectedLogSignal.value} keyed>
      {(log) => <NotificationDetailModalContent log={log} />}
    </Show>
  );
}

export default NotificationDetailModal;
