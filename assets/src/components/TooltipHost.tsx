import { Show, onCleanup, onMount, type JSX } from "solid-js";
import { createTooltipController } from "./tooltip/useTooltipController";
import { attachTooltipListeners } from "./tooltip/tooltipListeners";

export function TooltipHost(): JSX.Element {
  const ctrl = createTooltipController();
  onMount(() => {
    onCleanup(attachTooltipListeners(ctrl));
  });

  return (
    <Show when={ctrl.tip()}>
      {(current) => (
        <div
          ref={(el) => ctrl.setTipRef(el)}
          role="tooltip"
          data-placement={current().placement}
          class="up-tooltip"
          style={`left:${current().left}px;top:${current().top}px;`}
        >
          <span class="up-tooltip-text">{current().text}</span>
          <span class="up-tooltip-arrow" style={`left:${current().arrowLeft}px;`} aria-hidden="true" />
        </div>
      )}
    </Show>
  );
}

export default TooltipHost;
