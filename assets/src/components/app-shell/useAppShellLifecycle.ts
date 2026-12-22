import { createEffect, onCleanup } from "solid-js";
import { useLocation } from "@solidjs/router";
import { NavIcons, NAV_GROUPS } from "@/components/NavIcons";
import { authRequiredSignal, isAuthenticatedSignal } from "@/lib/auth";
import { initTelemetry } from "@/lib/telemetry";
import { initProviders } from "@/lib/providers";
import { initDuplicateUploadPrompts } from "@/lib/duplicateUploadPrompt";
import { initLogWebSocket } from "@/page/notifications/signals";

export const ALL_NAV_LINKS = NAV_GROUPS.flatMap((g) => g.links);

export function getActiveNav(currentUrl: string) {
  if (currentUrl === "/notifications") {
    return {
      href: "/notifications",
      label: "Notifications",
      shortLabel: "Alerts",
      icon: NavIcons.bell,
    };
  }
  return ALL_NAV_LINKS.find((l) => l.href === currentUrl) || ALL_NAV_LINKS[0];
}

export function useAppShellServices(): void {
  createEffect(() => {
    if (authRequiredSignal.value && !isAuthenticatedSignal.value) return;
    const unsubTelemetry = initTelemetry();
    const unsubProviders = initProviders();
    const unsubDupPrompts = initDuplicateUploadPrompts();
    // Defer notification/log history hydration slightly so primary page data paints first
    let unsubLogs: (() => void) | undefined;
    const logTimer = setTimeout(() => {
      unsubLogs = initLogWebSocket();
    }, 350);
    onCleanup(() => {
      clearTimeout(logTimer);
      unsubLogs?.();
      unsubDupPrompts?.();
      unsubTelemetry?.();
      unsubProviders?.();
    });
  });
}

export function useRouteScrollReset(
  getScrollEl: () => HTMLDivElement | undefined,
  setMobileMenuOpen: (open: boolean) => void
) {
  const location = useLocation();
  let prevPath = "";

  createEffect(() => {
    const path = location.pathname;
    if (prevPath && path !== prevPath) {
      setMobileMenuOpen(false);
      getScrollEl()?.scrollTo({ top: 0, behavior: "instant" });
    }
    prevPath = path;
  });

  return () => location.pathname || "/";
}
