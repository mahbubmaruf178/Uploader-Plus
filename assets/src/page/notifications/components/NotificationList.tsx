import { For, Match, Show, Switch, type JSX } from "solid-js";
import { loadingSignal, logsSignal, viewTabSignal } from "../signals";
import { FriendlyLogCard } from "./notification-list/FriendlyLogCard";
import { NotificationsEmptyState, NotificationsLoadingState } from "./notification-list/NotificationListStates";
import { RawLogCard } from "./notification-list/RawLogCard";

export function NotificationList(): JSX.Element {
  const logs = () => logsSignal.value;
  const isRaw = () => viewTabSignal.value === "RAW_LOGS";

  return (
    <Switch
      fallback={
        <div class="space-y-2.5">
          <For each={logs()}>
            {(log) => (
              <Show when={!isRaw()} fallback={<RawLogCard log={log} />}>
                <FriendlyLogCard log={log} />
              </Show>
            )}
          </For>
        </div>
      }
    >
      <Match when={loadingSignal.value && logs().length === 0}><NotificationsLoadingState /></Match>
      <Match when={logs().length === 0}><NotificationsEmptyState /></Match>
    </Switch>
  );
}

export default NotificationList;
