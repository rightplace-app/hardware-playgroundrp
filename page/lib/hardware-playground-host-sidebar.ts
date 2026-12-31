// The menu of Hardware Playground in RightPlace's own left sidebar: the Overview, then the kinds of
// hardware. A kind with a device open says "Open". A pure builder: the page sends its result with
// useSidebarHost and gets the clicks back.

import type { SidebarModel } from "@rightplace/applet-sdk/v2";

export interface PlaygroundKind {
  id: string;
  label: string;
  /** A lucide icon name. */
  icon: string;
}

export function buildHardwarePlaygroundSidebarModel(input: { title: string; kinds: readonly PlaygroundKind[]; openId: string; openKinds: readonly string[] }): SidebarModel {
  return {
    title: input.title,
    body: [
      {
        type: "list",
        id: "overview",
        multiSelect: false,
        selected: input.openId === "overview" ? ["overview"] : [],
        items: [{ id: "overview", label: "Overview", icon: "LayoutGrid" }],
      },
      {
        type: "list",
        id: "kinds",
        multiSelect: false,
        selected: input.openId === "overview" ? [] : [input.openId],
        items: input.kinds.map((kind) => ({ id: kind.id, label: kind.label, icon: kind.icon, ...(input.openKinds.includes(kind.id) ? { trailing: "Open" } : {}) })),
      },
    ],
  };
}
