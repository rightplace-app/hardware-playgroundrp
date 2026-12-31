// Hardware Playground: one page to try each kind of hardware RightPlace opens to Applets
// (ctx.sdk.hardware and ctx.sdk.net). The kinds are the Applet's menu in RightPlace's own left
// sidebar; the page shows the panel of the kind that is picked, which talks to a real device.

import { useEffect, useMemo, useState } from "react";
import { defineApplet, defineViews, useSidebarHost, type AppletCtx } from "@rightplace/applet-sdk/v2";
import { buildHardwarePlaygroundSidebarModel } from "./lib/hardware-playground-host-sidebar";
import { CameraPanel } from "./panels/camera";
import { GamepadPanel } from "./panels/gamepad";
import { HidPanel } from "./panels/hid";
import { SerialPanel } from "./panels/serial";
import { UsbPanel } from "./panels/usb";
import { DrivePanel } from "./panels/drive";
import { NetPanel } from "./panels/net";

const APPLET_ID = "@rightplace/hardware-playground";
const TYPE = "rightplace.hardware-playground.playground";

const KINDS = [
  { id: "camera", label: "Camera", icon: "Camera", scope: "hardware:camera", Panel: CameraPanel },
  { id: "gamepad", label: "Game controller", icon: "Gamepad2", scope: "hardware:gamepad", Panel: GamepadPanel },
  { id: "hid", label: "HID device", icon: "Keyboard", scope: "hardware:hid", Panel: HidPanel },
  { id: "serial", label: "Serial port", icon: "Cable", scope: "hardware:serial", Panel: SerialPanel },
  { id: "usb", label: "USB device", icon: "Usb", scope: "hardware:usb", Panel: UsbPanel },
  { id: "drive", label: "Removable drive", icon: "HardDrive", scope: "hardware:drive", Panel: DrivePanel },
  { id: "net", label: "Local network", icon: "Network", scope: "network:tcp, network:udp", Panel: NetPanel },
] as const;

function Page({ ctx }: { ctx: AppletCtx }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("camera");
  const current = KINDS.find((item) => item.id === kind) ?? KINDS[0];
  const Panel = current.Panel;

  // The kinds go into RightPlace's left sidebar. The column below is only the fallback
  // where that is not available (a modal, a web browser, an older RightPlace).
  const model = useMemo(() => buildHardwarePlaygroundSidebarModel({ title: "Hardware Playground", kinds: KINDS, openId: kind }), [kind]);
  const { hostSidebar } = useSidebarHost({
    ctx,
    model,
    onAction: (action) => {
      if (action.type !== "select") return;
      const picked = KINDS.find((item) => item.id === action.id);
      if (picked) setKind(picked.id);
    },
  });
  // RightPlace answers a moment after the first model is sent: wait before showing the
  // fallback, so it does not flash each time the page opens.
  const canHost = typeof ctx.sdk.workspaces?.setSidebar === "function";
  const [waited, setWaited] = useState(!canHost);
  useEffect(() => {
    if (waited) return;
    const timer = setTimeout(() => setWaited(true), 1000);
    return () => clearTimeout(timer);
  }, [waited]);

  return (
    <div className="hardware-playground" style={{ display: "flex", height: "100%", minHeight: 0 }}>
      {!hostSidebar && waited && (
      <nav className="hardware-playground__kinds" aria-label="Kinds of hardware" style={{ width: 180, flexShrink: 0, padding: 8, display: "flex", flexDirection: "column", gap: 2, borderRight: "1px solid rgba(127,127,127,0.25)" }}>
        {KINDS.map((item) => (
          <button
            key={item.id}
            className={`hardware-playground__kind${item.id === kind ? " hardware-playground__kind--active" : ""}`}
            aria-pressed={item.id === kind}
            data-rp-id={item.id}
            data-rp-type="rightplace.hardware-playground.kind"
            data-rp-label={item.label}
            onClick={() => setKind(item.id)}
            style={{ textAlign: "left", padding: "6px 8px", borderRadius: 6, border: "none", cursor: "pointer", color: "inherit", background: item.id === kind ? "rgba(240,138,36,0.25)" : "transparent" }}
          >
            {item.label}
          </button>
        ))}
        <p className="hardware-playground__hint" style={{ opacity: 0.7, marginTop: 12, padding: "0 8px" }}>
          Turn a device on in Settings › For developers › Hardware, then choose it here.
        </p>
      </nav>
      )}
      {/* One panel at a time: leaving a kind closes what it had open. */}
      <section className="hardware-playground__panel" key={current.id} aria-label={current.label} style={{ flex: 1, minWidth: 0, overflow: "auto" }}>
        <p className="hardware-playground__scope" style={{ opacity: 0.7, margin: 0, padding: "12px 16px 0" }}>
          {`Scope: ${current.scope} · Turn a device on in Settings › For developers › Hardware, then choose it here.`}
        </p>
        <Panel ctx={ctx} />
      </section>
    </div>
  );
}

function AddView({ ctx }: { ctx: AppletCtx }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { ctx.view?.setHeight(140); }, [ctx]);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const created = (await ctx.sdk.resources.create({
        projectId: ctx.projectId,
        name: "Hardware Playground",
        resourceType: TYPE,
        provider: "local",
      } as never)) as { id: string };
      ctx.view?.close({ resourceId: created.id });
    } catch (e) {
      setError(String(e));
      setBusy(false);
    }
  };
  return (
    <div className="hardware-playground-add" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <button className="hardware-playground-add__create" disabled={busy} onClick={() => void create()}>
        {busy ? "Adding..." : "Add Hardware Playground"}
      </button>
      {error && <p className="hardware-playground-add__error" style={{ color: "red" }}>{error}</p>}
    </div>
  );
}

export const { mount } = defineApplet({
  id: APPLET_ID,
  bundleId: APPLET_ID,
  resourceTypes: [TYPE],
  render: defineViews({
    main: ({ ctx }) => <Page ctx={ctx} />,
    tabs: { content: ({ ctx }) => <Page ctx={ctx} /> },
    add: ({ ctx }) => <AddView ctx={ctx} />,
  }),
});
