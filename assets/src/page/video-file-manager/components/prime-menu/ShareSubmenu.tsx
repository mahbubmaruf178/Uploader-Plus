import { Show, type JSX } from "solid-js";
import { resolveItemShareURL, type RemoteItem } from "../../helpers";
import { IconCode, IconExternal, IconHash, IconShare } from "../../icons";
import type { MenuLayout } from "./usePrimeMenuKeys";

function ShareMenuItem(props: { icon: JSX.Element; label: string; onClick: () => void }): JSX.Element {
  return (
    <div role="menuitem" class="pr-cm-item" onClick={props.onClick}>
      <span class="pr-cm-item-icon">{props.icon}</span>
      <span class="pr-cm-item-label">{props.label}</span>
    </div>
  );
}

export function ShareSubmenu(props: {
  hostname: string;
  item: RemoteItem;
  layout: MenuLayout;
  onShareAction: (mode: "link" | "embed" | "id" | "open", item: RemoteItem) => void;
  onClose: () => void;
}): JSX.Element {
  const shareUrl = () => resolveItemShareURL(props.hostname, props.item);
  const hasValidUrl = () => props.item._type !== "folder" && /^https?:\/\//i.test(shareUrl());
  const posCls = () =>
    `${props.layout.flipSubmenuLeft ? "pr-cm-submenu-left" : ""} ${props.layout.flipSubmenuUp ? "pr-cm-submenu-up" : ""}`;
  const trigger = (mode: "link" | "embed" | "id" | "open") => () => {
    props.onShareAction(mode, props.item);
    props.onClose();
  };

  return (
    <div role="menu" aria-label="Share submenu" class={`pr-cm-submenu ${posCls()}`} onClick={(e) => e.stopPropagation()}>
      <Show when={hasValidUrl()}>
        <ShareMenuItem icon={<IconShare />} label="Copy Share Link" onClick={trigger("link")} />
        <ShareMenuItem icon={<IconCode />} label="Copy Embed HTML" onClick={trigger("embed")} />
      </Show>
      <ShareMenuItem icon={<IconHash />} label={`Copy ${props.item._type === "folder" ? "Folder" : "File"} ID`} onClick={trigger("id")} />
      <Show when={hasValidUrl()}>
        <div role="separator" class="pr-cm-separator" />
        <ShareMenuItem icon={<IconExternal />} label="Open in New Tab" onClick={trigger("open")} />
      </Show>
    </div>
  );
}
