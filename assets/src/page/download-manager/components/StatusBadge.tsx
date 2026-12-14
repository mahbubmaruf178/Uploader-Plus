import type { JSX } from "solid-js";

const STATUS_CLASSES: Record<string, string> = {
  DOWNLOADING: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  STARTING: "bg-purple-500/10 text-purple-400 border-purple-500/30",
  RESUMING: "bg-indigo-500/10 text-indigo-400 border-indigo-500/30",
  QUEUED: "bg-slate-500/10 text-slate-400 border-slate-500/30",
  PAUSED: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  CANCELLED: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  COMPLETED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  FAILED: "bg-rose-500/10 text-rose-400 border-rose-500/30",
};

export interface StatusBadgeProps {
  status: string;
}

export function StatusBadge(props: StatusBadgeProps): JSX.Element {
  const cls = () =>
    STATUS_CLASSES[props.status] || "bg-slate-500/10 text-slate-400 border-slate-500/30";
  const label = () => (props.status === "CANCELLED" ? "USER CANCELED" : props.status);
  return (
    <span class={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls()}`}>
      {label()}
    </span>
  );
}
