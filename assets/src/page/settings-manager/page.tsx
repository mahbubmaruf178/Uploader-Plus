import { onCleanup, onMount, type JSX } from "solid-js";
import SettingsHeader from "./components/SettingsHeader";
import { SettingsTabBar } from "./components/page/SettingsTabBar";
import { SettingsTabContent } from "./components/page/SettingsTabContent";
import { RestartingOverlay, UnsavedChangesBar } from "./components/page/SettingsOverlays";
import { initWebSocketListeners } from "./signals";

export default function SettingsManagerPage(): JSX.Element {
  let cleanup: (() => void) | undefined;

  onMount(() => {
    cleanup = initWebSocketListeners();
  });

  onCleanup(() => {
    cleanup?.();
  });

  return (
    <div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-6 pb-20">
      <SettingsHeader />
      <SettingsTabBar />
      <SettingsTabContent />
      <UnsavedChangesBar />
      <RestartingOverlay />
    </div>
  );
}

export { SettingsManagerPage as SettingsManager };
