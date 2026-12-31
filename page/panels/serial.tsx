// Serial port panel of Hardware Playground: tries ctx.sdk.hardware.serial against a real device.
// Every step and every refusal is shown as text, so a run can be read from a screenshot.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";


// The surface as Core's SDK declares it (apps/rightplace-applet-sdk/src/v2/hardware.ts). Kept here
// so the page also builds against a kit that predates it; the page then says the surface is missing.
interface Device { deviceKey: string; connected: boolean; label: string | null; facts: Record<string, unknown> | null }
interface Session {
  sessionId: string;
  device: { baudRate: number };
  onData(listener: (data: Uint8Array, dropped: number) => void, onEnd?: (error: unknown) => void): () => void;
  write(data: Uint8Array | string): Promise<number>;
  setSignals(signals: { dtr?: boolean; rts?: boolean }): Promise<void>;
  close(): Promise<void>;
}
interface Client {
  request(): Promise<{ deviceKey: string } | null>;
  list(): Promise<Device[]>;
  open(deviceKey: string, options?: Record<string, unknown>): Promise<Session>;
}

function clientOf(ctx: AppletCtx): Client | null {
  return (ctx.sdk as unknown as { hardware?: { serial?: Client } }).hardware?.serial ?? null;
}

function named(device: Device): string {
  if (device.label) return `Reports itself as “${device.label}”`;
  const facts = device.facts ?? {};
  if (typeof facts.path === "string") return `The system names it ${facts.path}`;
  const hex = (value: unknown) => (typeof value === "number" ? `0x${value.toString(16).padStart(4, "0")}` : "?");
  return device.connected ? `vendor ${hex(facts.vendorId)} · product ${hex(facts.productId)} · usage ${hex(facts.usagePage)}/${hex(facts.usage)}` : "Not connected";
}

export function SerialPanel({ ctx }: { ctx: AppletCtx }) {
  const client = clientOf(ctx);
  const [devices, setDevices] = useState<Device[]>([]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("Not started");
  const [baud, setBaud] = useState("115200");
  const [text, setText] = useState("");
  const [received, setReceived] = useState("");
  const [counts, setCounts] = useState({ bytes: 0, dropped: 0 });
  const sessionRef = useRef<Session | null>(null);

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

  const ended = (session: Session) => (error: unknown) => {
    if (sessionRef.current !== session) return;
    sessionRef.current = null;
    setOpen(false);
    setStatus(`Ended: ${String(error)}`);
  };

  const start = async (deviceKey: string) => {
    if (!client) return;
    await stop();
    setStatus("Opening");
    try {
      const session = await client.open(deviceKey, { baudRate: Number(baud) || 115200 });
      sessionRef.current = session;
      setOpen(true);
      setReceived("");
      setCounts({ bytes: 0, dropped: 0 });
      setStatus(`Open at ${session.device.baudRate}`);
      const decoder = new TextDecoder();
      session.onData((data, dropped) => {
        if (sessionRef.current !== session) return;
        // The last 4000 characters are shown; the counts cover everything received.
        setReceived((before) => (before + decoder.decode(data, { stream: true })).slice(-4000));
        setCounts((before) => ({ bytes: before.bytes + data.length, dropped: before.dropped + dropped }));
      }, ended(session));
    } catch (e) {
      setStatus(`open failed: ${String(e)}`);
    }
  };

  if (!client) {
    return (
      <div className="hardware-playground-serial hardware-playground-serial--missing" style={{ padding: 16 }}>
        <h2>Serial port</h2>
        <p className="hardware-playground-serial__missing" style={{ color: "red" }}>ctx.sdk.hardware.serial is missing: this RightPlace predates it.</p>
      </div>
    );
  }

  return (
    <div className="hardware-playground-serial" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <h2>Serial port</h2>
      <p className="hardware-playground-serial__status" data-rp-id="status" data-rp-type="rightplace.hardware-playground.serial-status" data-rp-label={status}>
        {status}
      </p>
      <div className="hardware-playground-serial__actions" style={{ display: "flex", gap: 8 }}>
        <button className="hardware-playground-serial__choose" onClick={() => void choose()}>Choose a serial port</button>
        <button className="hardware-playground-serial__refresh" onClick={() => void refresh()}>Refresh list</button>
        {open && <button className="hardware-playground-serial__stop" onClick={() => void stop()}>Stop</button>}
      </div>
      <ul className="hardware-playground-serial__devices" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {devices.length === 0 && <li className="hardware-playground-serial__none" style={{ opacity: 0.7 }}>No approved serial port yet.</li>}
        {devices.map((device) => (
          <li
            key={device.deviceKey}
            className="hardware-playground-serial__device"
            data-rp-id={device.deviceKey}
            data-rp-type="rightplace.hardware-playground.serial-device"
            data-rp-label={named(device)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}
          >
            <span>{named(device)}</span>
            <button className="hardware-playground-serial__start" disabled={!device.connected} onClick={() => void start(device.deviceKey)}>Start</button>
          </li>
        ))}
      </ul>
      <div className="hardware-playground-serial__settings" style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <label className="hardware-playground-serial__baud-label">
          Baud rate{" "}
          <input className="hardware-playground-serial__baud" value={baud} onChange={(e) => setBaud(e.target.value)} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} style={{ width: 90 }} />
        </label>
        <input
          className="hardware-playground-serial__text"
          value={text}
          placeholder="Text to send"
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          style={{ flex: 1 }}
        />
        <button
          className="hardware-playground-serial__send"
          disabled={!open}
          onClick={() => void sessionRef.current?.write(`${text}\r\n`).then((written) => setStatus(`Sent ${written} bytes`), (e) => setStatus(`write failed: ${String(e)}`))}
        >
          Send line
        </button>
        <button
          className="hardware-playground-serial__reset"
          disabled={!open}
          onClick={() => void (async () => {
            const session = sessionRef.current;
            if (!session) return;
            try {
              await session.setSignals({ dtr: false, rts: true });
              await new Promise((resolve) => setTimeout(resolve, 100));
              await session.setSignals({ dtr: true, rts: false });
              setStatus("Toggled DTR and RTS");
            } catch (e) {
              setStatus(`setSignals failed: ${String(e)}`);
            }
          })()}
        >
          Toggle DTR/RTS
        </button>
      </div>
      <p className="hardware-playground-serial__counts" style={{ opacity: 0.7 }}>{`bytes received ${counts.bytes} · dropped ${counts.dropped}`}</p>
      <pre className="hardware-playground-serial__received" style={{ margin: 0, padding: 8, minHeight: 160, maxHeight: 360, overflow: "auto", background: "rgba(127,127,127,0.12)", borderRadius: 6, whiteSpace: "pre-wrap" }}>
        {received}
      </pre>
    </div>
  );
}
