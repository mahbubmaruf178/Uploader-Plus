import type { JSX } from "solid-js";
import { Icons } from "@/components/Icons";

export interface PasswordInputProps {
  value: string;
  visible: boolean;
  onInput: (val: string) => void;
  onToggleVisible: () => void;
  autocomplete: string;
  placeholder: string;
  disabled?: boolean;
  maxLength?: number;
  borderClass?: string;
}

export function PasswordInput(props: PasswordInputProps): JSX.Element {
  return (
    <div class="relative flex items-center">
      <input
        type={props.visible ? "text" : "password"}
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        autocomplete={props.autocomplete}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        disabled={props.disabled}
        class={`w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border text-white font-mono text-xs outline-none transition-colors disabled:opacity-40 ${
          props.borderClass || "border-slate-800 focus:border-indigo-500"
        }`}
      />
      <button
        type="button"
        onClick={() => props.onToggleVisible()}
        disabled={props.disabled}
        class="absolute right-2.5 p-1 rounded-lg text-slate-500 hover:text-slate-300 transition-colors cursor-pointer disabled:opacity-30"
        tabindex={-1}
        title={props.visible ? "Hide password" : "Show password"}
      >
        {props.visible ? Icons.eyeOff("w-4 h-4") : Icons.eye("w-4 h-4")}
      </button>
    </div>
  );
}
