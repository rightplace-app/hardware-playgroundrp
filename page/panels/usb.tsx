// USB device panel of Hardware Playground: tries ctx.sdk.hardware.usb against a real device.
// Every step and every refusal is shown as text, so a run can be read from a screenshot.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";


// The surface as Core's SDK declares it (apps/rightplace-applet-sdk/src/v2/hardware.ts). Kept here
// so the page also builds against a kit that predates it; the page then says the surface is missing.
interface Device { deviceKey: string; connected: boolean; label: string | null; facts: Record<string, unknown> | null }
interface Endpoint { endpointNumber: number; direction: "in" | "out"; type: string; packetSize: number }
interface Layout {
  activeConfiguration: number | null;
  configurations: Array<{
    configurationValue: number;
    interfaces: Array<{
      interfaceNumber: number;
      claimed: boolean;
      alternates: Array<{ alternateSetting: number; interfaceClass: number; interfaceSubclass: number; interfaceProtocol: number; endpoints: Endpoint[] }>;
    }>;
  }>;
}
interface Setup { requestType: "standard" | "class" | "vendor"; recipient: "device" | "interface" | "endpoint" | "other"; request: number; value: number; index: number }
interface Session {
  sessionId: string;
  describe(): Promise<Layout>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  controlTransferIn(setup: Setup, length: number): Promise<{ data: Uint8Array; status: string }>;
  transferIn(endpointNumber: number, length: number, timeoutMs?: number): Promise<{ data: Uint8Array; status: string }>;
  transferOut(endpointNumber: number, data: Uint8Array, timeoutMs?: number): Promise<{ bytesWritten: number; status: string }>;
  clearHalt(direction: "in" | "out", endpointNumber: number): Promise<void>;
  close(): Promise<void>;
}
interface Client {
  request(): Promise<{ deviceKey: string } | null>;
  list(): Promise<Device[]>;
  open(deviceKey: string): Promise<Session>;
}

function clientOf(ctx: AppletCtx): Client | null {
  return (ctx.sdk as unknown as { hardware?: { usb?: Client } }).hardware?.usb ?? null;
}

const hex4 = (value: unknown) => (typeof value === "number" ? `0x${value.toString(16).padStart(4, "0")}` : "?");
const hexOf = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(" ");

/** "01 02 ff" or "0102ff" as bytes; null when it is not hex. */
function bytesOf(text: string): Uint8Array | null {
  const clean = text.replace(/[\s,]|0x/gi, "");
  if (clean.length % 2 || /[^0-9a-f]/i.test(clean)) return null;
  return Uint8Array.from(clean.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}

function named(device: Device): string {
  if (!device.connected) return "Not connected";
  const facts = device.facts ?? {};
  const ids = `vendor ${hex4(facts.vendorId)} · product ${hex4(facts.productId)}`;
  return device.label ? `Reports itself as “${device.label}” · ${ids}` : `Reports no name · ${ids}`;
}

function describe(layout: Layout): string {
  const lines = [`active configuration: ${layout.activeConfiguration ?? "none"}`];
  for (const configuration of layout.configurations) {
    lines.push(`configuration ${configuration.configurationValue}`);
    for (const item of configuration.interfaces) {
      lines.push(`  interface ${item.interfaceNumber}${item.claimed ? " (claimed)" : ""}`);
      for (const alternate of item.alternates) {
        lines.push(`    setting ${alternate.alternateSetting}: class ${alternate.interfaceClass}/${alternate.interfaceSubclass}/${alternate.interfaceProtocol}`);
        for (const endpoint of alternate.endpoints) {
          lines.push(`      endpoint ${endpoint.endpointNumber} ${endpoint.direction} ${endpoint.type}, packets of ${endpoint.packetSize}`);
        }
      }
    }
  }
  return lines.join("\n");
}

export function UsbPanel({ ctx }: { ctx: AppletCtx }) {
  const client = clientOf(ctx);
  const [devices, setDevices] = useState<Device[]>([]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("Not started");
  const [layout, setLayout] = useState("");
  const [interfaceNumber, setInterfaceNumber] = useState("0");
  const [endpoint, setEndpoint] = useState("1");
  const [length, setLength] = useState("64");
  const [data, setData] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const sessionRef = useRef<Session | null>(null);

  const note = (line: string) => setLog((before) => [...before, line].slice(-40));

  const refresh = useCallback(async () => {
    if (!client) return;
    try {
      setDevices(await client.list());
    } catch (e) {
      setStatus(`list failed: ${String(e)}`);
    }
  }, [client]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => () => { void sessionRef.current?.close(); }, []);

  const choose = async () => {
    if (!client) return;
    try {
      const picked = await client.request();
      setStatus(picked ? "Approved in the chooser" : "The chooser was closed without a choice");
      await refresh();
    } catch (e) {
      setStatus(`request failed: ${String(e)}`);
    }
  };

  const stop = async () => {
    const session = sessionRef.current;
    sessionRef.current = null;
    setOpen(false);
    if (session) await session.close().catch(() => undefined);
    setStatus("Stopped");
  };

  const start = async (deviceKey: string) => {
    if (!client) return;
    await stop();
    setStatus("Opening");
    setLog([]);
    try {
      const session = await client.open(deviceKey);
      sessionRef.current = session;
      setOpen(true);
      setLayout(describe(await session.describe()));
      setStatus("Open, nothing claimed");
    } catch (e) {
      setStatus(`open failed: ${String(e)}`);
    }
  };

  /** Runs one call on the open session and writes its result or refusal to the log. */
  const run = (label: string, work: (session: Session) => Promise<string>) => {
    const session = sessionRef.current;
    if (!session) return;
    void work(session).then(
      async (result) => {
        note(`${label}: ${result}`);
        if (sessionRef.current === session) setLayout(describe(await session.describe()));
      },
      (e) => {
        note(`${label} failed: ${String(e)}`);
        if (/session_ended|no_session/.test(String(e)) && sessionRef.current === session) {
          sessionRef.current = null;
          setOpen(false);
          setStatus(`Ended: ${String(e)}`);
        }
      },
    );
  };

  if (!client) {
    return (
      <div className="hardware-playground-usb hardware-playground-usb--missing" style={{ padding: 16 }}>
        <h2>USB device</h2>
        <p className="hardware-playground-usb__missing" style={{ color: "red" }}>ctx.sdk.hardware.usb is missing: this RightPlace predates it.</p>
      </div>
    );
  }

  const field = { autoComplete: "off", autoCorrect: "off", autoCapitalize: "off", spellCheck: false } as const;
  const numberOf = (text: string) => Number(text) || 0;

  return (
    <div className="hardware-playground-usb" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <h2>USB device</h2>
      <p className="hardware-playground-usb__status" data-rp-id="status" data-rp-type="rightplace.hardware-playground.usb-status" data-rp-label={status}>
        {status}
      </p>
      <div className="hardware-playground-usb__actions" style={{ display: "flex", gap: 8 }}>
        <button className="hardware-playground-usb__choose" onClick={() => void choose()}>Choose a USB device</button>
        <button className="hardware-playground-usb__refresh" onClick={() => void refresh()}>Refresh list</button>
        {open && <button className="hardware-playground-usb__stop" onClick={() => void stop()}>Stop</button>}
      </div>
      <ul className="hardware-playground-usb__devices" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {devices.length === 0 && <li className="hardware-playground-usb__none" style={{ opacity: 0.7 }}>No approved USB device yet.</li>}
        {devices.map((device) => (
          <li
            key={device.deviceKey}
            className="hardware-playground-usb__device"
            data-rp-id={device.deviceKey}
            data-rp-type="rightplace.hardware-playground.usb-device"
            data-rp-label={named(device)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}
          >
            <span>{named(device)}</span>
            <button className="hardware-playground-usb__start" disabled={!device.connected} onClick={() => void start(device.deviceKey)}>Open</button>
          </li>
        ))}
      </ul>
      <pre className="hardware-playground-usb__layout" style={{ margin: 0, padding: 8, minHeight: 60, maxHeight: 240, overflow: "auto", background: "rgba(127,127,127,0.12)", borderRadius: 6 }}>
        {layout}
      </pre>
      <div className="hardware-playground-usb__controls" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button
          className="hardware-playground-usb__device-descriptor"
          title="Needs a claimed interface"
          disabled={!open}
          onClick={() => run("device descriptor", async (session) => {
            const answer = await session.controlTransferIn({ requestType: "standard", recipient: "device", request: 6, value: 0x0100, index: 0 }, 18);
            return `${answer.status}, ${answer.data.length} bytes: ${hexOf(answer.data)}`;
          })}
        >
          Read device descriptor
        </button>
        <label className="hardware-playground-usb__interface-label">
          Interface{" "}
          <input className="hardware-playground-usb__interface" value={interfaceNumber} onChange={(e) => setInterfaceNumber(e.target.value)} {...field} style={{ width: 40 }} />
        </label>
        <button className="hardware-playground-usb__claim" disabled={!open} onClick={() => run(`claim ${interfaceNumber}`, async (session) => { await session.claimInterface(numberOf(interfaceNumber)); return "claimed"; })}>Claim</button>
        <button className="hardware-playground-usb__release" disabled={!open} onClick={() => run(`release ${interfaceNumber}`, async (session) => { await session.releaseInterface(numberOf(interfaceNumber)); return "released"; })}>Release</button>
      </div>
      <div className="hardware-playground-usb__transfers" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label className="hardware-playground-usb__endpoint-label">
          Endpoint{" "}
          <input className="hardware-playground-usb__endpoint" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} {...field} style={{ width: 40 }} />
        </label>
        <label className="hardware-playground-usb__length-label">
          Length{" "}
          <input className="hardware-playground-usb__length" value={length} onChange={(e) => setLength(e.target.value)} {...field} style={{ width: 60 }} />
        </label>
        <button
          className="hardware-playground-usb__in"
          disabled={!open}
          onClick={() => run(`in ${endpoint}`, async (session) => {
            const answer = await session.transferIn(numberOf(endpoint), numberOf(length), 1000);
            return `${answer.status}, ${answer.data.length} bytes: ${hexOf(answer.data.slice(0, 64))}`;
          })}
        >
          Transfer in
        </button>
        <input className="hardware-playground-usb__data" value={data} placeholder="Bytes to send, as hex: 01 02 ff" onChange={(e) => setData(e.target.value)} {...field} style={{ flex: 1, minWidth: 160 }} />
        <button
          className="hardware-playground-usb__out"
          disabled={!open}
          onClick={() => {
            const bytes = bytesOf(data);
            if (!bytes) return note("out: the bytes are not hex");
            run(`out ${endpoint}`, async (session) => {
              const answer = await session.transferOut(numberOf(endpoint), bytes, 1000);
              return `${answer.status}, ${answer.bytesWritten} bytes written`;
            });
          }}
        >
          Transfer out
        </button>
        <button className="hardware-playground-usb__clear-in" disabled={!open} onClick={() => run(`clear halt in ${endpoint}`, async (session) => { await session.clearHalt("in", numberOf(endpoint)); return "cleared"; })}>Clear halt (in)</button>
      </div>
      <pre className="hardware-playground-usb__log" style={{ margin: 0, padding: 8, minHeight: 120, maxHeight: 320, overflow: "auto", background: "rgba(127,127,127,0.12)", borderRadius: 6, whiteSpace: "pre-wrap" }}>
        {log.join("\n")}
      </pre>
    </div>
  );
}
