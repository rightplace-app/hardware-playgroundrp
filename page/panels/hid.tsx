// HID device panel of Hardware Playground: tries ctx.sdk.hardware.hid against a real device.
// Every step and every refusal is shown as text, so a run can be read from a screenshot.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";


// The surface as Core's SDK declares it (apps/rightplace-applet-sdk/src/v2/hardware.ts). Kept here
// so the page also builds against a kit that predates it; the page then says the surface is missing.
interface Device { deviceKey: string; connected: boolean; label: string | null; facts: Record<string, unknown> | null }
interface Report { seq: number; tMs: number; data: Uint8Array }
interface Session {
  sessionId: string;
  onReport(listener: (report: Report, dropped: number) => void, onEnd?: (error: unknown) => void): () => void;
  descriptor(): Promise<Uint8Array>;
  close(): Promise<void>;
}
interface Client {
  request(): Promise<{ deviceKey: string } | null>;
  list(): Promise<Device[]>;
  open(deviceKey: string, options?: Record<string, unknown>): Promise<Session>;
}

function clientOf(ctx: AppletCtx): Client | null {
  return (ctx.sdk as unknown as { hardware?: { hid?: Client } }).hardware?.hid ?? null;
}

function named(device: Device): string {
  if (device.label) return `Reports itself as “${device.label}”`;
  const facts = device.facts ?? {};
  if (typeof facts.path === "string") return `The system names it ${facts.path}`;
  const hex = (value: unknown) => (typeof value === "number" ? `0x${value.toString(16).padStart(4, "0")}` : "?");
  return device.connected ? `vendor ${hex(facts.vendorId)} · product ${hex(facts.productId)} · usage ${hex(facts.usagePage)}/${hex(facts.usage)}` : "Not connected";
}

export function HidPanel({ ctx }: { ctx: AppletCtx }) {
  const client = clientOf(ctx);
  const [devices, setDevices] = useState<Device[]>([]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("Not started");
  const [reports, setReports] = useState<string[]>([]);
  const [counts, setCounts] = useState({ reports: 0, dropped: 0, descriptor: 0 });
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
      const session = await client.open(deviceKey);
      sessionRef.current = session;
      setOpen(true);
      setReports([]);
      setCounts({ reports: 0, dropped: 0, descriptor: 0 });
      setStatus("Open: use the device to see its input reports");
      const hex = (bytes: Uint8Array) => Array.from(bytes.slice(0, 32), (byte) => byte.toString(16).padStart(2, "0")).join(" ");
      session.descriptor().then(
        (descriptor) => setCounts((before) => ({ ...before, descriptor: descriptor.length })),
        (e) => setStatus(`descriptor failed: ${String(e)}`),
      );
      session.onReport((report, dropped) => {
        if (sessionRef.current !== session) return;
        // The last 20 reports are shown, 32 bytes of each; the counts cover every report.
        setReports((before) => [`#${report.seq} ${report.tMs} ms · ${report.data.length} bytes · ${hex(report.data)}`, ...before].slice(0, 20));
        setCounts((before) => ({ ...before, reports: before.reports + 1, dropped: before.dropped + dropped }));
      }, ended(session));
    } catch (e) {
      setStatus(`open failed: ${String(e)}`);
    }
  };

  if (!client) {
    return (
      <div className="hardware-playground-hid hardware-playground-hid--missing" style={{ padding: 16 }}>
        <h2>HID device</h2>
        <p className="hardware-playground-hid__missing" style={{ color: "red" }}>ctx.sdk.hardware.hid is missing: this RightPlace predates it.</p>
      </div>
    );
  }

  return (
    <div className="hardware-playground-hid" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <h2>HID device</h2>
      <p className="hardware-playground-hid__status" data-rp-id="status" data-rp-type="rightplace.hardware-playground.hid-status" data-rp-label={status}>
        {status}
      </p>
      <div className="hardware-playground-hid__actions" style={{ display: "flex", gap: 8 }}>
        <button className="hardware-playground-hid__choose" onClick={() => void choose()}>Choose a HID device</button>
        <button className="hardware-playground-hid__refresh" onClick={() => void refresh()}>Refresh list</button>
        {open && <button className="hardware-playground-hid__stop" onClick={() => void stop()}>Stop</button>}
      </div>
      <ul className="hardware-playground-hid__devices" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {devices.length === 0 && <li className="hardware-playground-hid__none" style={{ opacity: 0.7 }}>No approved HID device yet.</li>}
        {devices.map((device) => (
          <li
            key={device.deviceKey}
            className="hardware-playground-hid__device"
            data-rp-id={device.deviceKey}
            data-rp-type="rightplace.hardware-playground.hid-device"
            data-rp-label={named(device)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}
          >
            <span>{named(device)}</span>
            <button className="hardware-playground-hid__start" disabled={!device.connected} onClick={() => void start(device.deviceKey)}>Start</button>
          </li>
        ))}
      </ul>
      <p className="hardware-playground-hid__counts" style={{ opacity: 0.7 }}>{`reports received ${counts.reports} · dropped ${counts.dropped} · report descriptor ${counts.descriptor} bytes`}</p>
      <ol className="hardware-playground-hid__reports" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {reports.map((line) => (
          <li key={line} className="hardware-playground-hid__report">{line}</li>
        ))}
      </ol>
    </div>
  );
}
