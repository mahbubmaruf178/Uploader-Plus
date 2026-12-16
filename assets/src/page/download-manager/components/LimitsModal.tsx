import type { JSX } from "solid-js";
import { LimitsFields } from "./limits-modal/LimitsFields";
import { LimitsModalFooter } from "./limits-modal/LimitsModalFooter";
import { LimitsModalHeader } from "./limits-modal/LimitsModalHeader";
import { SpeedPresetsBar } from "./limits-modal/SpeedPresetsBar";
import { useLimitsModal } from "./limits-modal/useLimitsModal";

export function LimitsModal(): JSX.Element {
  const s = useLimitsModal();

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
      onClick={(e) => { if (e.target === e.currentTarget) s.closeModal(); }}
    >
      <div onClick={(e) => e.stopPropagation()} class="bg-[#0D1424] border border-slate-800 rounded-2xl p-6 shadow-2xl w-full max-w-md space-y-4 relative">
        <LimitsModalHeader onClose={s.closeModal} />
        <SpeedPresetsBar onApply={(dl, ul) => { s.setDlLimitKB(dl); s.setUlLimitKB(ul); }} />
        <LimitsFields
          dlLimitKB={s.dlLimitKB()}
          ulLimitKB={s.ulLimitKB()}
          maxActiveDL={s.maxActiveDL()}
          loading={s.loadingLimits()}
          onDlChange={s.setDlLimitKB}
          onUlChange={s.setUlLimitKB}
          onMaxActiveChange={s.setMaxActiveDL}
        />
        <LimitsModalFooter loading={s.loadingLimits()} onSave={s.handleSaveLimits} onClose={s.closeModal} />
      </div>
    </div>
  );
}
