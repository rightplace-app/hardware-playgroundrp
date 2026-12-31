// The menu of Hardware Playground in RightPlace's own left sidebar: the Overview, then the devices
// the person added, and a button that adds one. An open device says "Open". A pure builder: the page
// sends its result with useSidebarHost and gets the clicks back.

import type { SidebarModel } from "@rightplace/applet-sdk/v2";

export interface PlaygroundDevice {
  id: string;
  label: string;
  /** A lucide icon name. */
  icon: string;
  open: boolean;
}

export function buildHardwarePlaygroundSidebarModel(input: { title: string; devices: readonly PlaygroundDevice[]; shownId: string }): SidebarModel {
  return {
    title: input.title,
    toolbar: { items: [{ type: "button", id: "add", icon: "Plus", label: "Add a device" }] },
    body: [
      {
        type: "list",
        id: "overview",
        multiSelect: false,
        selected: input.shownId === "overview" ? ["overview"] : [],
        items: [{ id: "overview", label: "Overview", icon: "LayoutGrid" }],
      },
      ...(input.devices.length ? [{
        type: "list" as const,
        id: "devices",
        multiSelect: false,
        selected: input.shownId === "overview" ? [] : [input.shownId],
        items: input.devices.map((device) => ({ id: device.id, label: device.label, icon: device.icon, ...(device.open ? { trailing: "Open" } : {}) })),
      }] : []),
    ],
  };
}
