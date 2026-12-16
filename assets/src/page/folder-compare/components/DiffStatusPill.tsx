import type { JSX } from "solid-js";
import type { DiffStatus } from "../diff";

export function rowBgClass(status: DiffStatus): string {
  switch (status) {
    case "left_only":
    case "folder_left":
      return "bg-emerald-500/[0.045] hover:bg-emerald-500/[0.08]";
    case "right_only":
    case "folder_right":
      return "bg-sky-500/[0.045] hover:bg-sky-500/[0.08]";
    case "size_diff":
      return "bg-amber-500/[0.06] hover:bg-amber-500/[0.1]";
    default:
      return "hover:bg-slate-800/40";
  }
}

const STATUS_META: Record<DiffStatus, { label: string; cls: string }> = {
  left_only: {
    label: "Left Only",
    cls: "font-extrabold bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  folder_left: {
    label: "Folder (L)",
    cls: "font-extrabold bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  right_only: {
    label: "Right Only",
    cls: "font-extrabold bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  folder_right: {
    label: "Folder (R)",
    cls: "font-extrabold bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  size_diff: {
    label: "Size Diff",
    cls: "font-extrabold bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  folder_both: {
    label: "Shared Dir",
    cls: "font-bold bg-indigo-500/15 text-indigo-300 border-indigo-500/25",
  },
  matched: {
    label: "✓ Same",
    cls: "font-bold bg-slate-800/80 text-slate-400 border-slate-700/60",
  },
};

export function DiffStatusPill(props: { status: DiffStatus }): JSX.Element {
  const meta = () => STATUS_META[props.status] || STATUS_META.matched;
  return (
    <span class={`px-2 py-0.5 rounded-md text-[10px] border ${meta().cls}`}>
      {meta().label}
    </span>
  );
}
