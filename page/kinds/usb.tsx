// USB device: the tree the device describes on the left; on the right only the form that fits
// what is picked (the device, an interface or an endpoint), and the result of the last transfer.

import type { ReactNode } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";
import { codeOf, hex2, hx, log, parseHex, parseNumber, quote, sdkOf, useFamily, type Dev, type Family } from "../lib/core";
import { Icon } from "../lib/icons";
import { Facts, Field, HexDump, Pick, useUi, type MenuItem, type Ui } from "../lib/parts";

interface Endpoint { endpointNumber: number; direction: "in" | "out"; type: string; packetSize: number }
interface Interface { interfaceNumber: number; claimed: boolean; alternates: Array<{ alternateSetting: number; interfaceClass: number; interfaceSubclass: number; interfaceProtocol: number; endpoints: Endpoint[] }> }
interface Layout { activeConfiguration: number | null; configurations: Array<{ configurationValue: number; interfaces: Interface[] }> }
interface Setup { requestType: string; recipient: string; request: number; value: number; index: number; interfaceNumber?: number }
interface Session {
  describe(): Promise<Layout>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  controlTransferIn(setup: Setup, length: number): Promise<{ data: Uint8Array; status: string }>;
  controlTransferOut(setup: Setup, data?: Uint8Array): Promise<{ bytesWritten: number; status: string }>;
  transferIn(endpointNumber: number, length: number, timeoutMs?: number): Promise<{ data: Uint8Array; status: string }>;
  transferOut(endpointNumber: number, data: Uint8Array, timeoutMs?: number): Promise<{ bytesWritten: number; status: string }>;
  clearHalt(direction: "in" | "out", endpointNumber: number): Promise<void>;
  reset(): Promise<void>;
  close(): Promise<void>;
}
interface Client { request(): Promise<{ deviceKey: string } | null>; list(): Promise<Dev[]>; open(deviceKey: string): Promise<Session> }

interface Result { title: string; status: string; len: number; ms: number; data?: Uint8Array; dec?: Array<[string, string]>; halt?: { direction: "in" | "out"; endpoint: number } }
const fresh = () => ({ layout: null as Layout | null, sel: "device", res: null as Result | null, session: null as Session | null });
const CLASSES: Record<number, string> = { 1: "Audio", 2: "Communications", 3: "Input, HID", 7: "Printer", 8: "Storage", 9: "Hub", 10: "Data", 11: "Smart card", 14: "Video", 224: "Wireless", 254: "Application", 255: "Vendor" };
const claimedOf = (layout: Layout | null) => (layout?.configurations ?? []).flatMap((config) => config.interfaces).filter((item) => item.claimed).map((item) => item.interfaceNumber);

export function setupUsb(ctx: AppletCtx, family: Family): void {
  const client = (): Client | undefined => sdkOf(ctx).hardware?.usb;
  family.opts = { cType: "standard", cTo: "device", cReq: "0x06", cVal: "0x0100", cIdx: "0x0000", cLen: "18", cData: "", epLen: "64", epWait: "1000", epData: "01 02 03" };
  family.data = fresh();
  family.driver = {
    available: () => !!client(),
    list: () => client()!.list(),
    request: async () => (await client()!.request())?.deviceKey ?? null,
    async start(dev) {
      const session = await client()!.open(dev!.deviceKey);
      const data = fresh();
      data.session = session;
      family.data = data;
      try { data.layout = await session.describe(); } catch (error) { await session.close().catch(() => undefined); throw error; }
      return async () => { data.session = null; await session.close(); };
    },
    opened: (dev) => `Opened ${quote("usb", dev)}, nothing claimed`,
    signal: () => { const n = claimedOf(family.data.layout).length; return ["", `${n || "Nothing"} claimed`]; },
  };
}

async function describeAgain(family: Family) {
  const session = family.data.session as Session | null;
  if (!session) return;
  try { family.data.layout = await session.describe(); family.bump(); } catch (error) { family.fail(error, "The layout of the device could not be read again."); }
}

/** What the "…" menu adds while a USB device is open. */
export function usbMenu(family: Family, ui: Ui): MenuItem[] {
  const session = family.data.session as Session | null;
  if (!family.isOpen || !session) return [];
  return [
    null,
    {
      label: "Reset the device…",
      run: () => ui.confirm({
        title: `Reset ${quote("usb", family.lastDev)}?`,
        text: "Claimed interfaces are released. The device may come back as a new one to open.",
        button: "Reset",
        run: () => { session.reset().then(() => { log(family, "Reset the device"); void describeAgain(family); }, (error) => family.fail(error, "The device was not reset.")); },
      }),
    },
    null,
    {
      label: "Check: send a request that changes the device",
      run: () => {
        session.controlTransferOut({ requestType: "standard", recipient: "device", request: 0x09, value: 1, index: 0 }).then(
          () => { log(family, "Was not refused: SET_CONFIGURATION was carried out", true); ui.toast("It was not refused"); },
          (error) => { log(family, `Refused, as it should be: SET_CONFIGURATION answered ${codeOf(error)}`); ui.toast("Refused, as it should be"); },
        );
      },
    },
  ];
}

function decodeDeviceDescriptor(data: Uint8Array): Array<[string, string]> | undefined {
  if (data.length < 18 || data[1] !== 1) return undefined;
  const word = (at: number) => data[at] | (data[at + 1] << 8);
  const bcd = (value: number) => `${value >> 8}.${(value & 0xff).toString(16).padStart(2, "0")}`;
  return [["USB version", bcd(word(2))], ["Vendor", hx(word(8))], ["Product", hx(word(10))], ["Device version", bcd(word(12))], ["Configurations", String(data[17])]];
}

export function UsbView({ family }: { family: Family }) {
  useFamily(family);
  const d = family.data;
  const o = family.opts;
  const session = d.session as Session | null;
  const open = family.isOpen && !!session;
  const layout = d.layout as Layout | null;
  const claimed = claimedOf(layout);
  const sel = String(d.sel);
  const set = (key: string) => (value: string) => { o[key] = value; family.bump(); };
  const pick = (id: string) => {
    d.sel = id;
    if (id.startsWith("if:")) { o.cTo = "interface"; o.cIdx = hx(Number(id.slice(3))); }
    if (id === "device") { o.cTo = "device"; o.cIdx = "0x0000"; }
    family.bump();
  };
  const result = (res: Omit<Result, "ms">, started: number) => {
    d.res = { ...res, ms: Math.round(performance.now() - started) };
    log(family, `${res.title}: ${res.status}, ${res.len} bytes${res.data && res.data.length ? ` ${Array.from(res.data.subarray(0, 18), hex2).join(" ")}` : ""}`, res.status === "stall");
    family.bump();
  };
  const claim = (item: Interface, on: boolean) => {
    if (!session) return;
    const n = item.interfaceNumber;
    (on ? session.claimInterface(n) : session.releaseInterface(n)).then(
      () => { family.dismiss(); log(family, `${on ? "Claimed" : "Released"} interface ${n}`); void describeAgain(family); },
      (error) => {
        const code = codeOf(error);
        family.fail(error, code === "interface_busy" ? `Interface ${n} is held by another program or by the system's own driver.` : code === "permission_denied" ? `Interface ${n} is an input interface. It can only be used through a device turned on as an input device.` : `Interface ${n} was not ${on ? "claimed" : "released"}.`);
      },
    );
  };
  const setup = (): Setup | null => {
    const request = parseNumber(o.cReq); const value = parseNumber(o.cVal); const index = parseNumber(o.cIdx);
    if (request === null || value === null || index === null || request > 255 || value > 65535 || index > 65535) { family.refuseHere("Request, value and index are numbers, like 6 or 0x0100."); return null; }
    return { requestType: o.cType, recipient: o.cTo, request, value, index };
  };

  const row = (id: string, depth: number, type: string, label: string, body: ReactNode, end?: ReactNode) => (
    <div
      key={id}
      className="hp-tree__row"
      role="treeitem"
      tabIndex={0}
      style={{ paddingLeft: 8 + depth * 20 }}
      aria-selected={sel === id}
      data-rp-id={id}
      data-rp-type={`rightplace.hardware-playground.usb-${type}`}
      data-rp-label={label}
      onClick={() => pick(id)}
      onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); pick(id); } }}
    >
      {body}{end}
    </div>
  );
  const tree: ReactNode[] = [row("device", 0, "device", quote("usb", family.lastDev), <><Icon name="usb" size={15} /><span className="hp-tree__t">{quote("usb", family.lastDev)}</span></>)];
  for (const config of layout?.configurations ?? []) {
    const active = config.configurationValue === layout?.activeConfiguration;
    tree.push(row(`config:${config.configurationValue}`, 1, "config", `Configuration ${config.configurationValue}`, <span className="hp-tree__t">Configuration {config.configurationValue} {active && <span className="hp-soft">active</span>}</span>));
    for (const item of config.interfaces) {
      const alt = item.alternates[0];
      const cls = alt ? `${CLASSES[alt.interfaceClass] ?? "Class"} (${alt.interfaceClass}/${alt.interfaceSubclass}/${alt.interfaceProtocol})` : "";
      tree.push(row(
        `if:${item.interfaceNumber}`, 2, "if", `Interface ${item.interfaceNumber}`,
        <span className="hp-tree__t">Interface {item.interfaceNumber} <span className="hp-soft">{cls}</span></span>,
        active ? <button type="button" className="hp-btn" disabled={!open} onClick={(event) => { event.stopPropagation(); claim(item, !item.claimed); }}>{item.claimed ? "Release" : "Claim"}</button> : null,
      ));
      for (const ep of alt?.endpoints ?? []) {
        tree.push(row(
          `ep:${item.interfaceNumber}:${ep.endpointNumber}:${ep.direction}`, 3, "ep", `Endpoint ${ep.endpointNumber} ${ep.direction}`,
          <><Icon name={ep.direction === "in" ? "inn" : "out"} size={14} /><span className="hp-tree__t">Endpoint {ep.endpointNumber} {ep.direction} <span className="hp-soft">{ep.type}, {ep.packetSize} byte packets</span></span></>,
        ));
      }
    }
  }

  let work: ReactNode;
  const part = sel.split(":");
  if (part[0] === "ep") {
    const ifn = Number(part[1]); const epn = Number(part[2]); const dir = part[3] as "in" | "out";
    const own = claimed.includes(ifn);
    const can = own && open;
    const wait = () => { const ms = parseNumber(o.epWait); return ms === null ? 1000 : Math.max(1, Math.min(5000, ms)); };
    work = (
      <>
        <h2>Endpoint {epn} {dir}</h2>
        {!own && <p>Claim interface {ifn} first.</p>}
        {dir === "in" ? (
          <div className="hp-form">
            <Field label="Bytes to read" value={o.epLen} onChange={set("epLen")} />
            <Field label="Wait at most (ms)" value={o.epWait} onChange={set("epWait")} />
            <button
              type="button"
              className="hp-btn hp-btn--main"
              disabled={!can}
              onClick={() => {
                const length = parseNumber(o.epLen);
                if (length === null || length < 1 || !session) { family.refuseHere("Bytes to read is a number, like 64."); return; }
                const started = performance.now();
                session.transferIn(epn, length, wait()).then(
                  (answer) => result({ title: `Read endpoint ${epn}`, status: answer.status, len: answer.data.length, data: answer.data, halt: answer.status === "stall" ? { direction: "in", endpoint: epn } : undefined }, started),
                  (error) => family.fail(error, `Endpoint ${epn} was not read.`),
                );
              }}
            >
              Read
            </button>
          </div>
        ) : (
          <>
            <Field label="Bytes to send, as hex" value={o.epData} onChange={set("epData")} />
            <div className="hp-form">
              <Field label="Wait at most (ms)" value={o.epWait} onChange={set("epWait")} />
              <button
                type="button"
                className="hp-btn hp-btn--main"
                disabled={!can}
                onClick={() => {
                  const bytes = parseHex(o.epData);
                  if (!bytes || !session) { family.refuseHere("The bytes to send are not hex. Write them like 01 02 ff."); return; }
                  const started = performance.now();
                  session.transferOut(epn, bytes, wait()).then(
                    (answer) => result({ title: `Sent to endpoint ${epn}`, status: answer.status, len: answer.bytesWritten, halt: answer.status === "stall" ? { direction: "out", endpoint: epn } : undefined }, started),
                    (error) => family.fail(error, `Nothing was sent to endpoint ${epn}.`),
                  );
                }}
              >
                Send
              </button>
            </div>
          </>
        )}
      </>
    );
  } else if (part[0] === "config") {
    const value = Number(part[1]);
    const active = value === layout?.activeConfiguration;
    work = (
      <>
        <h2>Configuration {value}</h2>
        <p className="hp-soft">{active ? "This configuration is active." : "Selecting it releases every claimed interface first. It is not possible on Windows."}</p>
        <button
          type="button"
          className="hp-btn"
          style={{ alignSelf: "start" }}
          disabled={active || !open}
          onClick={() => { session?.selectConfiguration(value).then(() => { log(family, `Selected configuration ${value}`); void describeAgain(family); }, (error) => family.fail(error, `Configuration ${value} was not selected.`)); }}
        >
          Select
        </button>
      </>
    );
  } else {
    const can = claimed.length > 0 && open;
    work = (
      <>
        <h2>{part[0] === "if" ? `Interface ${part[1]}` : "Control transfer"}</h2>
        {claimed.length === 0 && <p>Claim an interface first. Control requests go through a claimed one.</p>}
        <div className="hp-form">
          <Pick label="Type" value={o.cType} options={["standard", "class", "vendor"]} onPick={set("cType")} />
          <Pick label="To" value={o.cTo} options={["device", "interface", "endpoint", "other"]} onPick={set("cTo")} />
          <Field label="Request" value={o.cReq} onChange={set("cReq")} />
          <Field label="Value" value={o.cVal} onChange={set("cVal")} />
          <Field label="Index" value={o.cIdx} onChange={set("cIdx")} />
          <Field label="Length" value={o.cLen} onChange={set("cLen")} />
        </div>
        <Field label="Bytes to send, as hex (empty for none)" value={o.cData} onChange={set("cData")} />
        <div className="hp-send__row">
          <button
            type="button"
            className="hp-btn hp-btn--main"
            disabled={!can}
            onClick={() => {
              const request = setup(); const length = parseNumber(o.cLen);
              if (!request || !session) return;
              if (length === null || length > 65535) { family.refuseHere("Length is a number up to 65535."); return; }
              const started = performance.now();
              session.controlTransferIn(request, length).then(
                (answer) => result({ title: "Control read", status: answer.status, len: answer.data.length, data: answer.data, dec: request.requestType === "standard" && request.request === 6 && request.value >> 8 === 1 ? decodeDeviceDescriptor(answer.data) : undefined }, started),
                (error) => family.fail(error, codeOf(error) === "permission_denied" ? "RightPlace refused this request. A request may name only what this page claimed." : "The control request was not carried out."),
              );
            }}
          >
            Read
          </button>
          <button
            type="button"
            className="hp-btn"
            disabled={!can}
            onClick={() => {
              const request = setup();
              if (!request || !session) return;
              const bytes = String(o.cData).trim() ? parseHex(o.cData) : new Uint8Array();
              if (!bytes) { family.refuseHere("The bytes to send are not hex. Write them like 01 02 ff."); return; }
              const started = performance.now();
              session.controlTransferOut(request, bytes.length ? bytes : undefined).then(
                (answer) => result({ title: "Control send", status: answer.status, len: answer.bytesWritten }, started),
                (error) => family.fail(error, codeOf(error) === "permission_denied" ? "RightPlace refused this request. A standard request that changes the device is never sent: use Claim, Select or Clear halt." : "The control request was not carried out."),
              );
            }}
          >
            Send
          </button>
          <span className="hp-grow" />
          <button type="button" className="hp-link" onClick={() => { Object.assign(o, { cType: "standard", cTo: "device", cReq: "0x06", cVal: "0x0100", cIdx: "0x0000", cLen: "18", cData: "" }); family.bump(); }}>Fill in: device descriptor</button>
        </div>
      </>
    );
  }

  const res = d.res as Result | null;
  return (
    <div className="hp-split hardware-playground-usb" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
      <div className="hp-tree hp-scroll" role="tree" aria-label="Device layout">{tree}</div>
      <div className="hp-usbwork">
        {work}
        {res && (
          <div className="hp-send">
            <p className="hp-num">{res.title} <span className="hp-soft">{res.status === "ok" ? "ended ok" : res.status === "stall" ? "was refused by the endpoint (stall)" : res.status === "timeout" ? "ran out of time" : res.status}, {res.len} bytes, {res.ms} ms</span></p>
            {res.data && res.data.length > 0 && <HexDump bytes={res.data.subarray(0, 512)} />}
            {res.data && res.data.length > 512 && <p className="hp-soft">The first 512 bytes are shown.</p>}
            {res.dec && <Facts rows={res.dec} />}
            {res.halt && (
              <button
                type="button"
                className="hp-btn"
                style={{ justifySelf: "start" }}
                disabled={!open}
                onClick={() => {
                  const halt = res.halt!;
                  session?.clearHalt(halt.direction, halt.endpoint).then(
                    () => { d.res = null; log(family, `Cleared the halt of endpoint ${halt.endpoint} ${halt.direction}`); family.bump(); },
                    (error) => family.fail(error, "The halt was not cleared."),
                  );
                }}
              >
                Clear halt
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
