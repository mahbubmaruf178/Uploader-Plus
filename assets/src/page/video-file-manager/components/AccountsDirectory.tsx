import { For, Show, type JSX } from "solid-js";
import {
  filteredAccountsComputed,
  loadingHostsSignal,
  selectedAccountSignal,
  type CloudAccountEntry,
} from "../signals";
import { AccountCard } from "./accounts-directory/AccountCard";
import { CategoryFilterPills } from "./accounts-directory/CategoryFilterPills";
import { DirectoryHeader } from "./accounts-directory/DirectoryHeader";
import { EmptyAccountsBox, LoadingDrivesBox } from "./accounts-directory/DirectoryStates";

export default function AccountsDirectory(): JSX.Element {
  const onSelectAccount = (acc: CloudAccountEntry) => {
    selectedAccountSignal.value = acc;
  };
  return (
    <div class="fm-accounts-view max-w-[1600px] mx-auto">
      <DirectoryHeader />
      <CategoryFilterPills />
      <Show when={!loadingHostsSignal.value} fallback={<LoadingDrivesBox />}>
        <Show when={filteredAccountsComputed.value.length > 0} fallback={<EmptyAccountsBox />}>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            <For each={filteredAccountsComputed.value}>
              {(acc) => <AccountCard acc={acc} onSelect={onSelectAccount} />}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
