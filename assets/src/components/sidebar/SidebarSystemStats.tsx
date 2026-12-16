import type { JSX } from "solid-js";
import { SidebarSpeedGrid } from "./SidebarSpeedGrid";
import { SidebarResourceCard } from "./SidebarResourceCard";

export function SidebarSystemStats(): JSX.Element {
  return (
    <>
      <SidebarSpeedGrid />
      <SidebarResourceCard />
    </>
  );
}
