import { For, Match, Show, Switch, type JSX } from "solid-js";
import { A } from "@solidjs/router";
import { Icons } from "@/components/Icons";
import {
  logsSignal,
  loadingSignal,
  selectedLogSignal,
  viewTabSignal,
} from "../signals";
import {
  parseFriendlyNotification,
  getLevelMeta,
  formatLogTime,
  formatLogDate,
  cleanCaller,
} from "../helpers";

export function NotificationList(): JSX.Element {
  const logs = () => logsSignal.value;
  const loading = () => loadingSignal.value;
  const isRaw = () => viewTabSignal.value === "RAW_LOGS";

  return (
    <Switch
      fallback={
        <div class="space-y-2.5">
          <For each={logs()}>
            {(log) => (
              <Show
                when={!isRaw()}
                fallback={(() => {
                  // Developer Raw View (shows caller file, line numbers, and raw strings)
                  const levelMeta = getLevelMeta(log.level);
                  const timeStr = formatLogTime(log.timestamp);
                  const dateStr = formatLogDate(log.timestamp);
                  const callerStr = cleanCaller(log.caller);

                  return (
                    <div
                      onClick={() => {
                        selectedLogSignal.value = log;
                      }}
                      class="group bg-[#0D1424] hover:bg-[#11192e] border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-3.5 sm:p-4 transition-all shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                    >
                      <div class="flex items-start gap-3 min-w-0 flex-1">
                        <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-base bg-slate-900 border border-slate-800 shadow-sm mt-0.5 text-slate-300">
                          {levelMeta.icon("w-4 h-4")}
                        </div>

                        <div class="min-w-0 flex-1">
                          <div class="flex flex-wrap items-center gap-2 mb-1.5">
                            <span
                              class={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${levelMeta.badge}`}
                            >
                              {levelMeta.label}
                            </span>
                            <Show when={callerStr}>
                              <span
                                class="text-[11px] font-mono text-indigo-400 truncate max-w-xs"
                                title={log.caller}
                              >
                                {callerStr}
                              </span>
                            </Show>
                            <span class="text-[10px] font-mono text-slate-500 ml-auto sm:ml-0">
                              {timeStr} {dateStr ? `· ${dateStr}` : ""}
                            </span>
                          </div>

                          <p class="text-xs font-mono text-slate-300 font-medium leading-relaxed break-words line-clamp-2">
                            {log.message}
                          </p>
                        </div>
                      </div>

                      <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectedLogSignal.value = log;
                          }}
                          class="px-2.5 py-1.5 rounded-xl bg-slate-900 group-hover:bg-indigo-600/20 border border-slate-800 group-hover:border-indigo-500/30 text-slate-400 group-hover:text-indigo-300 text-xs font-semibold transition-all inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>Details</span>
                          {Icons.chevronRight("w-3 h-3")}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              >
                <Show when={parseFriendlyNotification(log)}>
                  {(friendly) => (
                    <div
                      onClick={() => {
                        selectedLogSignal.value = log;
                      }}
                      class="group bg-[#0D1424] hover:bg-[#11192e] border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-3.5 sm:p-4.5 transition-all shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 cursor-pointer"
                    >
                      {/* Left: Avatar, Clean Title, Human Description, Tags */}
                      <div class="flex items-start gap-3.5 min-w-0 flex-1">
                        {/* Visual Icon Avatar */}
                        <div
                          class={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm border transition-transform group-hover:scale-105 ${friendly().iconBg}`}
                        >
                          {friendly().icon("w-5 h-5")}
                        </div>

                        {/* Main Content */}
                        <div class="min-w-0 flex-1 space-y-1">
                          {/* Top Row: Badge, Tags, Relative Time */}
                          <div class="flex flex-wrap items-center gap-2">
                            <span
                              class={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${friendly().badgeClass}`}
                            >
                              {friendly().badgeLabel}
                            </span>

                            <For each={friendly().tags || []}>
                              {(tag) => (
                                <span class={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${tag.class}`}>
                                  {tag.label}
                                </span>
                              )}
                            </For>

                            <span
                              class="text-[11px] text-slate-500 font-medium ml-auto"
                              title={String(log.timestamp ?? "")}
                            >
                              {friendly().relativeTime}
                            </span>
                          </div>

                          {/* Clean Bold Title */}
                          <h4
                            class="text-xs sm:text-sm font-bold text-white tracking-tight truncate"
                            title={friendly().title}
                          >
                            {friendly().title}
                          </h4>

                          {/* Friendly Description */}
                          <p class="text-xs text-slate-300 font-normal leading-relaxed break-words line-clamp-2">
                            {friendly().description}
                          </p>
                        </div>
                      </div>

                      {/* Right: Action Shortcuts & Details Button */}
                      <div class="flex items-center gap-2 shrink-0 self-end md:self-center pt-1 md:pt-0">
                        <Show when={friendly().action}>
                          {(action) => (
                            <Show
                              when={action().url}
                              fallback={
                                <A
                                  href={action().href || "/"}
                                  onClick={(e) => e.stopPropagation()}
                                  class="px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white text-xs font-bold transition-all inline-flex items-center gap-1 shadow-xs cursor-pointer"
                                >
                                  <span>{action().label}</span>
                                  <span class="text-slate-400">{Icons.chevronRight("w-3 h-3")}</span>
                                </A>
                              }
                            >
                              <a
                                href={action().url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                class="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                              >
                                <span>{action().label}</span>
                                {Icons.externalLink("w-3.5 h-3.5")}
                              </a>
                            </Show>
                          )}
                        </Show>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectedLogSignal.value = log;
                          }}
                          class="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white text-xs font-semibold transition-all cursor-pointer"
                          title="View full event details"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  )}
                </Show>
              </Show>
            )}
          </For>
        </div>
      }
    >
      <Match when={loading() && logs().length === 0}>
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-12 text-center space-y-3">
          <svg class="animate-spin h-8 w-8 text-indigo-500 mx-auto" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
            <path
              class="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
          <span class="text-xs font-semibold text-slate-400">Loading notifications...</span>
        </div>
      </Match>
      <Match when={logs().length === 0}>
        <div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-12 text-center space-y-3">
          <div class="text-slate-600 flex items-center justify-center">{Icons.inbox("w-12 h-12")}</div>
          <h3 class="text-sm font-bold text-white">No Notifications Found</h3>
          <p class="text-xs text-slate-400 max-w-sm mx-auto">
            No notifications match your current filter. Real-time updates for uploads, downloads, and system events will
            appear here.
          </p>
        </div>
      </Match>
    </Switch>
  );
}

export default NotificationList;
