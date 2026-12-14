import { For, createMemo, type JSX } from "solid-js";
import { actions, fileStore } from "../signals";

export default function Breadcrumbs(): JSX.Element {
  const parts = createMemo(() => {
    const norm = (fileStore.currentPath.value || "")
      .replace(/\\/g, "/")
      .replace(/^\/+|\/+$/g, "");
    return !norm || norm === "." ? [] : norm.split("/").filter(Boolean);
  });

  return (
    <div class="flex items-center overflow-hidden whitespace-nowrap text-sm font-medium">
      <button
        class="text-indigo-300 hover:text-indigo-100 transition-colors flex items-center shrink-0 cursor-pointer"
        onClick={() => {
          actions.goHome();
        }}
      >
        <svg class="w-4 h-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
          <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
        </svg>
        Home
      </button>

      <For each={parts()}>
        {(p, idx) => {
          const acc = () => parts().slice(0, idx() + 1).join("/");
          return (
            <>
              <span class="mx-1 text-slate-600">/</span>
              <button
                class="text-indigo-300 hover:text-indigo-100 transition-colors truncate max-w-[140px] cursor-pointer"
                title={p}
                onClick={() => {
                  actions.navigateToPath(acc());
                }}
              >
                {p}
              </button>
            </>
          );
        }}
      </For>
    </div>
  );
}
