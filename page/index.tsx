// Hardware Playground: one page to try each kind of hardware RightPlace opens to Applets
// (ctx.sdk.hardware and ctx.sdk.net) against real devices.
//
// The Overview and the kinds are the Applet's menu in RightPlace's own left sidebar; the page has
// no menu inside it. Every kind shows the same wire of three steps (turned on, approved, open), one
// strip for refusals and errors, the open device as the page, and one activity log.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { defineApplet, defineViews, useSidebarHost, type AppletCtx } from "@rightplace/applet-sdk/v2";
import { FAM, FAMS, KINDS, Family, clock, famsOf, isNet, logOf, sdkOf, useSteps, type Fam, type Kind } from "./lib/core";
import { STYLES } from "./lib/styles";
import { buildHardwarePlaygroundSidebarModel } from "./lib/hardware-playground-host-sidebar";
import { Activity, FamilyFrame, Menu, UiContext, Window, useUi, type MenuItem, type Ui, type WindowSpec } from "./lib/parts";
import { CameraOptions, CameraView, setupCamera } from "./kinds/camera";
import { GamepadView, setupGamepad } from "./kinds/gamepad";
import { HidView, setupHid } from "./kinds/hid";
import { SerialOptions, SerialView, setupSerial } from "./kinds/serial";
import { UsbView, setupUsb, usbMenu } from "./kinds/usb";
import { DriveView, driveMenu, setupDrive } from "./kinds/drive";
import { NetView, setupNet } from "./kinds/net";
import { Overview } from "./kinds/overview";

const APPLET_ID = "@rightplace/hardware-playground";
const TYPE = "rightplace.hardware-playground.playground";
const SETTINGS_WORDS = "Open Settings › For developers › Hardware";

function makeFamilies(ctx: AppletCtx): Record<Fam, Family> {
  const families = Object.fromEntries(FAMS.map((fam) => [fam, new Family(fam)])) as Record<Fam, Family>;
  setupCamera(ctx, families.camera);
  setupGamepad(ctx, families.gamepad);
  setupHid(ctx, families.hid);
  setupSerial(ctx, families.serial);
  setupUsb(ctx, families.usb);
  setupDrive(ctx, families.drive);
  setupNet(ctx, families.tcp, families.udp);
  return families;
}

function KindPage({ ctx, kind, families }: { ctx: AppletCtx; kind: Kind; families: Record<Fam, Family> }) {
  const ui = useUi();
  switch (kind) {
    case "overview": return <Overview families={families} />;
    case "camera": return <FamilyFrame family={families.camera} view={() => <CameraView family={families.camera} />} options={<CameraOptions family={families.camera} />} />;
    case "gamepad": return <FamilyFrame family={families.gamepad} view={() => <GamepadView family={families.gamepad} />} note="A Bluetooth controller is paired in the system's own settings first." />;
    case "hid": return <FamilyFrame family={families.hid} view={() => <HidView family={families.hid} />} note="The system keeps using it while it is open here." />;
    case "serial": return <FamilyFrame family={families.serial} view={() => <SerialView family={families.serial} />} options={<SerialOptions family={families.serial} />} />;
    case "usb": return <FamilyFrame family={families.usb} view={() => <UsbView family={families.usb} />} note="Opening claims nothing. You choose an interface afterwards." extra={() => usbMenu(families.usb, ui)} />;
    case "drive": return <FamilyFrame family={families.drive} view={() => <DriveView family={families.drive} />} extra={() => driveMenu(families.drive, ui)} />;
    case "net": return <NetView ctx={ctx} tcp={families.tcp} udp={families.udp} />;
  }
}

function Page({ ctx }: { ctx: AppletCtx }) {
  const families = useMemo(() => makeFamilies(ctx), [ctx]);
  const [kind, setKind] = useState<Kind>("overview");
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: MenuItem[] } | null>(null);
  const [win, setWin] = useState<WindowSpec | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useSteps(families);

  // Read what this page is approved for; a device stays open while another kind is on screen,
  // and everything is closed when the page goes away.
  useEffect(() => {
    FAMS.forEach((fam) => void families[fam].refresh());
    return () => { FAMS.forEach((fam) => void families[fam].close()); };
  }, [families]);
  // A device that was plugged in, turned on or turned off shows when the person comes back.
  useEffect(() => {
    const look = () => { if (!document.hidden) FAMS.forEach((fam) => { const family = families[fam]; if (!family.isOpen && !family.state.opening) void family.refresh(); }); };
    document.addEventListener("visibilitychange", look);
    window.addEventListener("focus", look);
    return () => { document.removeEventListener("visibilitychange", look); window.removeEventListener("focus", look); };
  }, [families]);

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
    families,
    go: (next) => setKind(next),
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
    copyContext: (fams, title) => { void copyContext(ctx, fams, title, copy, say); },
  }), [ctx, families, say, copy]);

  // The menu in RightPlace's left sidebar. The row of buttons below is only the fallback where
  // that is not available (a modal, a web browser, an older RightPlace).
  const openKinds = KINDS.filter((item) => famsOf(item.id).some((fam) => families[fam].isOpen)).map((item) => item.id);
  const openKey = openKinds.join(",");
  const model = useMemo(
    () => buildHardwarePlaygroundSidebarModel({ title: "Hardware Playground", kinds: KINDS, openId: kind, openKinds: openKey ? openKey.split(",") : [] }),
    [kind, openKey],
  );
  const { hostSidebar } = useSidebarHost({
    ctx,
    model,
    onAction: (action) => {
      if (action.type !== "select") return;
      if (action.id === "overview") setKind("overview");
      const picked = KINDS.find((item) => item.id === action.id);
      if (picked) setKind(picked.id);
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

  const fams = famsOf(kind);
  const title = kind === "overview" ? "Overview" : KINDS.find((item) => item.id === kind)!.label;
  return (
    <UiContext.Provider value={ui}>
      <style>{STYLES}</style>
      <div className="hp hardware-playground">
        {!hostSidebar && waited && (
          <nav className="hp-fallback hardware-playground__kinds" aria-label="Kinds of hardware">
            {[{ id: "overview" as Kind, label: "Overview" }, ...KINDS].map((item) => (
              <button key={item.id} type="button" aria-current={item.id === kind} data-rp-id={item.id} data-rp-type="rightplace.hardware-playground.kind" data-rp-label={item.label} onClick={() => setKind(item.id)}>
                {item.label}{openKinds.includes(item.id as never) ? " · Open" : ""}
              </button>
            ))}
          </nav>
        )}
        <KindPage ctx={ctx} kind={kind} families={families} />
        <Activity fams={fams} title={title} tagged={kind === "overview" || kind === "net"} />
        {win && <Window key={win.title} spec={win} onClose={() => setWin(null)} />}
        {toast && <div className="hp-toast" role="status">{toast}</div>}
      </div>
      {menu && <div className="hp-layer"><Menu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} /></div>}
    </UiContext.Provider>
  );
}

/** "Copy context": the activity of the kind on screen, handed to an agent as an rpid. */
async function copyContext(ctx: AppletCtx, fams: Fam[], title: string, copy: (text: string, said: string) => Promise<void>, say: (text: string) => void) {
  const rows = logOf(fams);
  const name = `Hardware Playground, ${title}`;
  const text = [
    `Activity of the Hardware Playground page for: ${fams.map((fam) => FAM[fam].name).join(", ")}.`,
    "Each line is what the page did through ctx.sdk.hardware or ctx.sdk.net and what RightPlace answered.",
    "",
    ...rows.map((row) => `${clock(row.t)} ${isNet(row.fam) ? FAM[row.fam].short : FAM[row.fam].name}: ${row.text}`),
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
