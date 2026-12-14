import { For, Show, type JSX } from "solid-js";
import Breadcrumbs from "./Breadcrumbs";
import { fileStore, actions } from "../signals";
import { CATEGORIES } from "../helpers";

export default function FileHeader(): JSX.Element {
  let fileInputRef: HTMLInputElement | undefined;

  const onUploadClick = () => {
    fileInputRef?.click();
  };

  const handleFileUpload = async (e: Event & { currentTarget: HTMLInputElement }) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("path", fileStore.currentPath.value || ".");

    fileStore.isLoading.value = true;
    try {
      const resp = await fetch("/api/upload", {
        method: "POST",
        headers: window.__UP_SESSION_TOKEN__
          ? { "X-Auth-Token": window.__UP_SESSION_TOKEN__ }
          : {},
        body: formData,
      });

      if (!resp.ok) {
        let serverMsg = resp.statusText || `HTTP ${resp.status}`;
        try {
          const errJson = await resp.json();
          if (errJson?.message) serverMsg = String(errJson.message);
        } catch {
          // non-JSON response body
        }
        throw new Error(serverMsg);
      }

      const result = await resp.json();
      if (result.status === "ok") {
        void actions.fetchList(fileStore.currentPath.value);
        actions.showToast(`Uploaded "${file.name}"`, "success");
      } else {
        actions.showToast("Upload error: " + (result.message || "Unknown error"), "error");
      }
    } catch (err: any) {
      console.error("Upload error:", err);
      actions.showToast("Upload failed: " + (err?.message || err), "error");
    } finally {
      fileStore.isLoading.value = false;
      e.currentTarget.value = "";
    }
  };

  const onNewFolder = () => {
    actions.openModal("newFolder");
  };

  return (
    <div class="flex-none bg-slate-900/80 backdrop-blur-md border-b border-slate-700/50 shadow-sm z-30">
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => void handleFileUpload(e)}
        class="hidden"
      />

      <div class="p-4 space-y-3.5">
        {/* Top Row: Breadcrumbs & Search */}
        <div class="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
          <div class="w-full md:flex-1 overflow-x-auto thin-scroll">
            <Breadcrumbs />
          </div>

          <div class="w-full md:w-64 relative">
            <input
              type="text"
              placeholder="Search in folder..."
              class="w-full py-1.5 pl-9 pr-8 rounded-lg bg-slate-800 border border-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-sm placeholder-slate-500 transition-all text-white"
              value={fileStore.query.value}
              onInput={(e) => {
                fileStore.query.value = e.currentTarget.value;
              }}
            />
            <svg
              class="absolute left-2.5 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <Show when={fileStore.query.value}>
              <button
                type="button"
                title="Clear search"
                onClick={() => {
                  fileStore.query.value = "";
                }}
                class="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-700 cursor-pointer"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </Show>
          </div>
        </div>

        {/* Middle Row: Category Filter Tabs */}
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <For each={CATEGORIES}>
            {(cat) => {
              const isActive = () => fileStore.categoryFilter.value === cat.id;
              const count = () => fileStore.categoryCounts.value[cat.id] || 0;
              return (
                <button
                  onClick={() => {
                    fileStore.categoryFilter.value = cat.id;
                  }}
                  class={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer ${
                    isActive()
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                      : "bg-slate-800/80 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-700/60"
                  }`}
                >
                  <span class="inline-flex">
                    {typeof cat.icon === "function" ? cat.icon("w-3.5 h-3.5") : cat.icon}
                  </span>
                  <span>{cat.label}</span>
                  <span
                    class={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      isActive() ? "bg-white/20 text-white" : "bg-slate-900 text-slate-400"
                    }`}
                  >
                    {count()}
                  </span>
                </button>
              );
            }}
          </For>
        </div>

        {/* Bottom Row: Controls */}
        <div class="flex flex-wrap items-center justify-between gap-3">
          {/* Navigation & Actions */}
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center bg-slate-800 rounded-lg p-1 border border-slate-700">
              <button
                class="p-1.5 rounded-md hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
                title="Back"
                onClick={actions.goBack}
                disabled={fileStore.backStack.value.length === 0}
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
              </button>
              <button
                class="p-1.5 rounded-md hover:bg-slate-700 disabled:opacity-40 transition-colors cursor-pointer"
                title="Up"
                onClick={actions.goUp}
                disabled={
                  !fileStore.currentPath.value ||
                  fileStore.currentPath.value === "." ||
                  fileStore.currentPath.value === "/"
                }
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M5 15l7-7 7 7"
                  />
                </svg>
              </button>
              <button
                class="p-1.5 rounded-md hover:bg-slate-700 transition-colors cursor-pointer"
                title="Refresh"
                onClick={() => void actions.fetchList()}
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
              </button>
            </div>

            <div class="w-px h-6 bg-slate-700 mx-1" />

            <button
              class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              onClick={onUploadClick}
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
              Upload
            </button>
            <button
              class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              onClick={onNewFolder}
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M12 6v6m0 0v6m0-6h6m-6 0H6"
                />
              </svg>
              New Folder
            </button>
          </div>

          {/* View Options */}
          <div class="flex items-center gap-3">
            <div class="flex items-center gap-2">
              <select
                class="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 outline-none cursor-pointer text-white"
                value={fileStore.sortKey.value}
                onChange={(e) => {
                  fileStore.sortKey.value = e.currentTarget.value as "name" | "date" | "size";
                }}
              >
                <option value="name" selected={fileStore.sortKey.value === "name"}>
                  Name
                </option>
                <option value="date" selected={fileStore.sortKey.value === "date"}>
                  Date
                </option>
                <option value="size" selected={fileStore.sortKey.value === "size"}>
                  Size
                </option>
              </select>
              <button
                class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors cursor-pointer text-white"
                onClick={() => {
                  fileStore.sortDir.value = fileStore.sortDir.value === "asc" ? "desc" : "asc";
                }}
              >
                <Show
                  when={fileStore.sortDir.value === "asc"}
                  fallback={
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4"
                      />
                    </svg>
                  }
                >
                  <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12"
                    />
                  </svg>
                </Show>
              </button>
            </div>

            <div class="h-6 w-px bg-slate-700" />

            <div class="flex bg-slate-800 rounded-lg p-0.5 border border-slate-700">
              <button
                class={`p-1.5 rounded-md transition-all cursor-pointer ${
                  fileStore.view.value === "grid"
                    ? "bg-slate-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                onClick={() => {
                  fileStore.view.value = "grid";
                }}
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
                  />
                </svg>
              </button>
              <button
                class={`p-1.5 rounded-md transition-all cursor-pointer ${
                  fileStore.view.value === "list"
                    ? "bg-slate-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200"
                }`}
                onClick={() => {
                  fileStore.view.value = "list";
                }}
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 6h16M4 10h16M4 14h16M4 18h16"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
