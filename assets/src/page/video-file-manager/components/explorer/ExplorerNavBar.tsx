import { For, Show, type JSX } from "solid-js";
import { IconChevron, IconHome, IconSearch } from "../../icons";
import type { BreadcrumbEntry } from "./types";
import type { ExplorerController } from "./useExplorerState";

function BreadcrumbList(props: { items: BreadcrumbEntry[]; onNavigate: (idx: number) => void }): JSX.Element {
  return (
    <div class="fm-breadcrumbs">
      <For each={props.items}>
        {(crumb, i) => (
          <span class="fm-crumb-wrap">
            <Show when={i() > 0}><span class="fm-crumb-sep"><IconChevron /></span></Show>
            <button
              class={`fm-crumb ${i() === props.items.length - 1 ? "fm-crumb-active" : ""}`}
              onClick={() => props.onNavigate(i())}
            >
              <Show when={i() === 0}><IconHome /></Show>
              {crumb.name}
            </button>
          </span>
        )}
      </For>
    </div>
  );
}

function SearchBox(props: { value: string; onInput: (val: string) => void }): JSX.Element {
  return (
    <div class="fm-search-wrap">
      <IconSearch />
      <input
        class="fm-search"
        type="text"
        placeholder="Input search text"
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
      />
    </div>
  );
}

export default function ExplorerNavBar(props: { ctrl: ExplorerController }): JSX.Element {
  const { sig, nav } = props.ctrl;
  return (
    <div class="fm-nav-bar">
      <BreadcrumbList items={sig.breadcrumbs[0]()} onNavigate={nav.navigateTo} />
      <SearchBox
        value={sig.search[0]()}
        onInput={(v) => { sig.search[1](v); sig.page[1](1); }}
      />
    </div>
  );
}
