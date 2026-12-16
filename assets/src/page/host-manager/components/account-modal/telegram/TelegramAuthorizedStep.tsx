import { For, Show, type JSX } from "solid-js";
import { Icons } from "@/components/Icons";
import {
  formDataSignal,
  handleTelegramLoadChats,
  handleTelegramLogout,
  telegramAuthSignal,
  updateFormData,
} from "../../../signals";
import { formatFileLimitLabel, formatTelegramUser } from "./helpers";

function TelegramChatSelect(): JSX.Element {
  return (
    <Show when={telegramAuthSignal.value.chats.length > 0}>
      <select
        value={formDataSignal.value.root_folder_id || "me"}
        onChange={(e) => updateFormData({ root_folder_id: e.currentTarget.value })}
        class="w-full py-1.5 px-2.5 rounded-lg bg-slate-950 border border-slate-700 text-slate-200 text-xs focus:border-sky-500 outline-none"
      >
        <For each={telegramAuthSignal.value.chats}>
          {(chat) => <option value={chat.id}>{chat.title} ({chat.type === "saved" ? "me" : chat.id})</option>}
        </For>
      </select>
    </Show>
  );
}

function TelegramChatPicker(): JSX.Element {
  const loading = () => telegramAuthSignal.value.loadingChats;
  return (
    <div class="space-y-1.5">
      <div class="flex items-center justify-between">
        <label class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          Pick Storage Chat / Private Channel
        </label>
        <button
          type="button"
          disabled={loading()}
          onClick={() => void handleTelegramLoadChats()}
          class="text-[11px] text-sky-400 hover:text-sky-300 font-semibold disabled:opacity-60"
        >
          {loading() ? "Loading chats..." : "Load My Chats"}
        </button>
      </div>
      <TelegramChatSelect />
    </div>
  );
}

export function TelegramAuthorizedStep(): JSX.Element {
  const tg = () => telegramAuthSignal.value;
  return (
    <Show when={tg().stage === "authorized"}>
      <div class="space-y-2.5 pt-1 border-t border-slate-800/80">
        <div class="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-emerald-400 shrink-0">{Icons.check("w-3.5 h-3.5")}</span>
            <div class="min-w-0">
              <div class="text-xs font-semibold text-emerald-300 truncate">{formatTelegramUser(tg().user)}</div>
              <div class="text-[10px] text-emerald-400/80">{formatFileLimitLabel(tg().user)}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleTelegramLogout()}
            class="px-2.5 py-1 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] font-semibold shrink-0"
          >
            Sign Out
          </button>
        </div>
        <TelegramChatPicker />
      </div>
    </Show>
  );
}
