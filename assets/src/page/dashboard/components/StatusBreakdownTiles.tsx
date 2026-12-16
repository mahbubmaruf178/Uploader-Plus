import { For, type JSX } from "solid-js";
import type { StatusTile } from "../types";

interface StatusBreakdownTilesProps {
  tiles: StatusTile[];
}

export function StatusBreakdownTiles(props: StatusBreakdownTilesProps): JSX.Element {
  return (
    <div class="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
      <For each={props.tiles}>
        {(tile) => (
          <div class={`${tile.boxClass} rounded-xl p-3 text-center`}>
            <div class={`text-[10px] font-bold uppercase ${tile.labelClass}`}>{tile.label}</div>
            <div class={`text-xl font-extrabold font-mono mt-1 ${tile.valueClass}`}>
              {tile.value}
            </div>
          </div>
        )}
      </For>
    </div>
  );
}
