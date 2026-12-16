import type { JSX } from "solid-js";
import { useUploadLimits } from "./upload-limits/useUploadLimits";
import {
  MaxActiveField,
  MaxSpeedField,
  SpeedPresetsGrid,
  UploadLimitsFooter,
  UploadLimitsHeader,
} from "./upload-limits/UploadLimitsSections";

export default function UploadLimitsModal(): JSX.Element {
  const ctrl = useUploadLimits();

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => {
        if (e.target === e.currentTarget) ctrl.closeModal();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        class="bg-[#0D1424] border border-slate-800 rounded-2xl p-6 shadow-2xl w-full max-w-md space-y-4 relative"
      >
        <UploadLimitsHeader onClose={ctrl.closeModal} />
        <SpeedPresetsGrid ctrl={ctrl} />
        <div class="space-y-3">
          <MaxSpeedField ctrl={ctrl} />
          <MaxActiveField ctrl={ctrl} />
        </div>
        <UploadLimitsFooter ctrl={ctrl} />
      </div>
    </div>
  );
}
