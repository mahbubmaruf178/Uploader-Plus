import type { JSX } from "solid-js";

const strokeIcon = (d: string, cls: string): JSX.Element => (
  <svg class={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d={d} />
  </svg>
);

export const MenuIcons = {
  info: (cls = "w-3.5 h-3.5 text-indigo-400") =>
    strokeIcon("M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z", cls),
  download: (cls = "w-3.5 h-3.5 text-indigo-400") =>
    strokeIcon("M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4", cls),
  rename: (cls = "w-3.5 h-3.5 text-indigo-400") =>
    strokeIcon(
      "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z",
      cls
    ),
  trash: (cls = "w-3.5 h-3.5 text-rose-400") =>
    strokeIcon(
      "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
      cls
    ),
  plus: (cls = "w-3.5 h-3.5 text-emerald-400") =>
    strokeIcon("M12 6v6m0 0v6m0-6h6m-6 0H6", cls),
  refresh: (cls = "w-3.5 h-3.5 text-slate-400") =>
    strokeIcon(
      "M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15",
      cls
    ),
  chevronDown: (cls = "w-2.5 h-2.5") => strokeIcon("M19 9l-7 7-7-7", cls),
};
