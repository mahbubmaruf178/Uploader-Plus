import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

interface ModalHeaderProps {
  direction: "ltr" | "rtl";
  onClose: () => void;
}

export function ModalHeader(props: ModalHeaderProps): JSX.Element {
  return (
    <div class="flex items-center justify-between pb-3 border-b border-slate-800">
      <div>
        <h3 class="text-sm sm:text-base font-bold text-white">
          Recursive Folder Sync ({props.direction === "ltr" ? "Left → Right" : "Right → Left"})
        </h3>
        <p class="text-[11px] text-slate-400 mt-0.5">
          Configure filters, sync policy, and concurrency, or run Dry-Run Preview before transferring files.
        </p>
      </div>
      <button
        type="button"
        onClick={() => props.onClose()}
        class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
      >
        {Icons.close("w-4 h-4")}
      </button>
    </div>
  );
}
