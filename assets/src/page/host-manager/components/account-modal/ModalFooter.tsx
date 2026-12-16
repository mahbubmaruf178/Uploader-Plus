import type { JSX } from "solid-js";

export interface ModalFooterProps {
  isSaving: boolean;
  isEditing: boolean;
  onClose: () => void;
}

export function ModalFooter(props: ModalFooterProps): JSX.Element {
  return (
    <div class="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
      <button
        type="button"
        onClick={() => props.onClose()}
        class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
      >
        Cancel
      </button>

      <button
        type="submit"
        disabled={props.isSaving}
        class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-md transition-colors cursor-pointer"
      >
        {props.isSaving
          ? "Saving..."
          : props.isEditing
            ? "Save Changes"
            : "Create Account"}
      </button>
    </div>
  );
}
