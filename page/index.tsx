// Hardware Playground: try the hardware RightPlace opens to Applets (ctx.sdk.hardware and
// ctx.sdk.net) against real devices.
//
// The Overview holds the devices the person added; each one is also in the Applet's menu in
// RightPlace's own left sidebar. Every device shows the same wire of three steps (turned on,
// approved, open), one strip for refusals and errors, the open device as the page, and its activity.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { defineApplet, defineViews, useSidebarHost, type AppletCtx } from "@rightplace/applet-sdk/v2";
import { FAM, SIDEBAR_ICON, Family, clock, isNet, logOf, sdkOf, type Fam, type LogOf } from "./lib/core";
import { Roster, useRoster } from "./lib/roster";
import { STYLES } from "./lib/styles";
import { buildHardwarePlaygroundSidebarModel } from "./lib/hardware-playground-host-sidebar";
import { Activity, FamilyFrame, Menu, UiContext, Window, useUi, type MenuItem, type Ui, type WindowSpec } from "./lib/parts";
import { CameraOptions, CameraView, setupCamera } from "./kinds/camera";
import { GamepadView, setupGamepad } from "./kinds/gamepad";
import { HidView, setupHid } from "./kinds/hid";
import { SerialOptions, SerialView, setupSerial } from "./kinds/serial";
import { UsbView, setupUsb, usbMenu } from "./kinds/usb";
import { DriveView, driveMenu, setupDrive } from "./kinds/drive";
import { TcpPage, UdpPage, setupTcp, setupUdp } from "./kinds/net";
import { AddWindow } from "./kinds/add";
import { Overview } from "./kinds/overview";

const APPLET_ID = "@rightplace/hardware-playground";
const TYPE = "rightplace.hardware-playground.playground";
const SETTINGS_WORDS = "Open Settings › For developers › Hardware";

const SETUP: Record<Fam, (ctx: AppletCtx, family: Family) => void> = {
  camera: setupCamera, gamepad: setupGamepad, hid: setupHid, serial: setupSerial, usb: setupUsb, drive: setupDrive, tcp: setupTcp, udp: setupUdp,
};

function DevicePage({ ctx, family }: { ctx: AppletCtx; family: Family }) {
  const ui = useUi();
  switch (family.fam) {
    case "camera": return <FamilyFrame family={family} view={() => <CameraView family={family} />} options={<CameraOptions family={family} />} />;
    case "gamepad": return <FamilyFrame family={family} view={() => <GamepadView family={family} />} note="A Bluetooth controller is paired in the system's own settings first." />;
    case "hid": return <FamilyFrame family={family} view={() => <HidView family={family} />} note="The system keeps using it while it is open here." />;
    case "serial": return <FamilyFrame family={family} view={() => <SerialView family={family} />} options={<SerialOptions family={family} />} />;
    case "usb": return <FamilyFrame family={family} view={() => <UsbView family={family} />} note="Opening claims nothing. You choose an interface afterwards." extra={() => usbMenu(family, ui)} />;
    case "drive": return <FamilyFrame family={family} view={() => <DriveView family={family} />} extra={() => driveMenu(family, ui)} />;
    case "tcp": return <TcpPage ctx={ctx} family={family} />;
    case "udp": return <UdpPage family={family} />;
  }
}

function Page({ ctx }: { ctx: AppletCtx }) {
  const roster = useMemo(() => new Roster(ctx, (id, fam) => { const family = new Family(id, fam); SETUP[fam](ctx, family); return family; }), [ctx]);
  const [wanted, setShown] = useState("overview");
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: MenuItem[] } | null>(null);
  const [win, setWin] = useState<WindowSpec | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useRoster(roster);
  const family = roster.get(wanted);
  const shown = family ? wanted : "overview";

  // A device stays open while another one is on screen; all are closed when the page goes away.
  useEffect(() => {
    void roster.load();
    return () => roster.closeAll();
  }, [roster]);
  // A device that was plugged in, turned on or turned off shows when the person comes back.
  useEffect(() => {
    const look = () => { if (document.hidden) return; void roster.follow(); roster.items.forEach((item) => { if (!item.isOpen && !item.state.opening) void item.refresh(); }); };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => { document.removeEventListener("visibilitychange", look); window.removeEventListener("focus", look); };
  }, [roster]);

  const say = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);
  const copy = useCallback(async (text: string, said: string) => {
    try {
      const clipboard = sdkOf(ctx).clipboard;
      if (clipboard?.write) await clipboard.write(text);
      else await navigator.clipboard.writeText(text);
      say(said);
    } catch {
      say("It could not be copied");
    }
  }, [ctx, say]);

  const ui = useMemo<Ui>(() => ({
    go: (id) => setShown(id),
    add: () => { if (!roster.loading && !roster.failed) setAdding(true); },
    remove: (item) => { void roster.remove(item); say(`${item.name} was removed. Its approval stays in Settings.`); },
    settings: () => {
      const navigation = sdkOf(ctx).navigation;
      if (!navigation?.setActiveRoute) { say(SETTINGS_WORDS); return; }
      Promise.resolve(navigation.setActiveRoute("/settings/hardware")).then(
        (answer: unknown) => { if (!(answer as { opened?: boolean } | null)?.opened) say(SETTINGS_WORDS); },
        () => say(SETTINGS_WORDS),
      );
    },
    toast: say,
    menu: (anchor, items) => setMenu({ anchor, items }),
    confirm: (input) => setWin({ type: "confirm", ...input }),
    ask: (input) => setWin({ type: "ask", ...input }),
    show: (input) => setWin({ type: "show", ...input }),
    closeWindow: () => setWin(null),
    copy: (text, said) => void copy(text, said),
    copyContext: (of, title) => { void copyContext(ctx, of, title, copy, say); },
  }), [ctx, roster, say, copy]);
  const said = useCallback((item: Family, added: boolean) => say(added ? `${item.name} was added` : `${item.name} is already in the Overview`), [say]);
  useEffect(() => {
    roster.onSaveError = () => say("The list could not be saved");
    roster.onOther = said;
  }, [roster, say, said]);
  const closeAdd = useCallback(() => setAdding(false), []);

  // The menu in RightPlace's left sidebar. The row of buttons below is only the fallback where
  // that is not available (a modal, a web browser, an older RightPlace).
  const devices = roster.items.map((item) => ({ id: item.id, label: item.name, icon: SIDEBAR_ICON[FAM[item.fam].kind], open: item.isOpen }));
  const key = JSON.stringify([shown, devices]);
  const model = useMemo(
    () => buildHardwarePlaygroundSidebarModel({ title: "Hardware Playground", devices, shownId: shown }),
    [key],
  );
  const { hostSidebar } = useSidebarHost({
    ctx,
    model,
    onAction: (action) => {
      if (action.type === "toolbar" && action.id === "add") ui.add();
      if (action.type === "select" && action.id) setShown(action.id);
    },
  });
  // RightPlace answers a moment after the first model is sent: wait before showing the
  // fallback, so it does not flash each time the page opens.
  const canHost = typeof sdkOf(ctx).workspaces?.setSidebar === "function";
  const [waited, setWaited] = useState(!canHost);
  useEffect(() => {
    if (waited) return;
    const timer = setTimeout(() => setWaited(true), 1000);
    return () => clearTimeout(timer);
  }, [waited]);

  const title = family ? family.name : "Overview";
  return (
    <UiContext.Provider value={ui}>
      <style>{STYLES}</style>
      <div className="hp hardware-playground">
        {!hostSidebar && waited && (
          <nav className="hp-fallback hardware-playground__devices" aria-label="Devices">
            {[{ id: "overview", label: "Overview", open: false }, ...devices].map((item) => (
              <button key={item.id} type="button" aria-current={item.id === shown} onClick={() => setShown(item.id)}>
                {item.label}{item.open ? ", open" : ""}
              </button>
            ))}
            <button type="button" onClick={() => ui.add()}>Add a device</button>
          </nav>
        )}
        {family ? <DevicePage key={family.id} ctx={ctx} family={family} /> : <Overview roster={roster} />}
        <Activity of={family ? family.id : null} title={title} />
        {adding && <AddWindow roster={roster} onClose={closeAdd} onDone={(item, added) => { setAdding(false); setShown("overview"); said(item, added); }} />}
        {win && <Window key={win.title} spec={win} onClose={() => setWin(null)} />}
        {toast && <div className="hp-toast" role="status">{toast}</div>}
      </div>
      {menu && <div className="hp-layer"><Menu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} /></div>}
    </UiContext.Provider>
  );
}

/** "Copy context": the activity of the device on screen, or of all of them, handed to an agent as an rpid. */
async function copyContext(ctx: AppletCtx, of: LogOf, title: string, copy: (text: string, said: string) => Promise<void>, say: (text: string) => void) {
  const rows = logOf(of);
  const name = `Hardware Playground, ${title}`;
  const text = [
    `Activity of the Hardware Playground page for: ${of === null ? "every device" : title}.`,
    "Each line is what the page did through ctx.sdk.hardware or ctx.sdk.net and what RightPlace answered.",
    "",
    ...rows.map((row) => `${clock(row.t)} ${isNet(row.fam) ? "" : `${FAM[row.fam].name} `}${row.name}: ${row.text}`),
  ].join("\n").slice(-15000);
  try {
    const made = await sdkOf(ctx).contextIds.create({
      kind: "hardware-playground.activity",
      title: name,
      refs: ctx.resourceId ? [{ type: "resource", id: ctx.resourceId, resourceId: ctx.resourceId, label: "Hardware Playground" }] : [],
      text,
      ttlSeconds: 2_592_000,
    });
    await copy(`“${name}” (${made.rpid}, read it with \`rprp context ${made.rpid}\`)`, "Context copied for an agent");
  } catch {
    await copy(`“${name}”\n${text}`, "Copied without an rpid");
    say("Copied without an rpid: RightPlace did not make one");
  }
}
function AddView({ ctx }: { ctx: AppletCtx }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { ctx.view?.setHeight(140); }, [ctx]);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const created = (await ctx.sdk.resources!.create({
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
      {error && <p className="hardware-playground-add__error">{error}</p>}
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
