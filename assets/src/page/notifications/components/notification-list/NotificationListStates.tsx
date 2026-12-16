import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

export function NotificationsLoadingState(): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-12 text-center space-y-3">
      <svg class="animate-spin h-8 w-8 text-indigo-500 mx-auto" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
      </svg>
      <span class="text-xs font-semibold text-slate-400">Loading notifications...</span>
    </div>
  );
}

export function NotificationsEmptyState(): JSX.Element {
  return (
    <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-12 text-center space-y-3">
      <div class="text-slate-600 flex items-center justify-center">{Icons.inbox("w-12 h-12")}</div>
      <h3 class="text-sm font-bold text-white">No Notifications Found</h3>
      <p class="text-xs text-slate-400 max-w-sm mx-auto">
        No notifications match your current filter. Real-time updates for uploads, downloads, and system events will appear here.
      </p>
    </div>
  );
}
