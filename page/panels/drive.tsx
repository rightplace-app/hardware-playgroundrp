// Removable drive panel of Hardware Playground: tries ctx.sdk.hardware.drive against a real device.
// Every step and every refusal is shown as text, so a run can be read from a screenshot.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";

const TEST_FILE = "rightplace-hardware-playground.txt";

// The surface as Core's SDK declares it (apps/rightplace-applet-sdk/src/v2/hardware.ts). Kept here
// so the page also builds against a kit that predates it; the page then says the surface is missing.
interface Device { deviceKey: string; connected: boolean; label: string | null; facts: Record<string, unknown> | null }
interface Entry { name: string; kind: "file" | "folder" | "link"; size: number; modifiedMs: number | null }
interface Session {
  sessionId: string;
  info(): Promise<{ fileSystem: string; totalBytes: number; availableBytes: number; readOnly: boolean }>;
  entries(path?: string): Promise<{ entries: Entry[]; more: boolean }>;
  readFile(path: string, options?: { offset?: number; maxBytes?: number }): Promise<{ data: Uint8Array; offset: number; size: number; end: boolean }>;
  writeFile(path: string, data: Uint8Array, options?: { append?: boolean }): Promise<number>;
  remove(path: string): Promise<void>;
  close(): Promise<void>;
}
interface Client {
  request(): Promise<{ deviceKey: string } | null>;
  list(): Promise<Device[]>;
  open(deviceKey: string): Promise<Session>;
}

function clientOf(ctx: AppletCtx): Client | null {
  return (ctx.sdk as unknown as { hardware?: { drive?: Client } }).hardware?.drive ?? null;
}

function named(device: Device): string {
  if (!device.connected) return "Not mounted";
  const facts = device.facts ?? {};
  const size = typeof facts.totalBytes === "number" ? ` · ${Math.round(facts.totalBytes / 1e6)} MB` : "";
  return `${device.label ? `Reports itself as “${device.label}”` : "Reports no name"} · ${String(facts.fileSystem ?? "?")}${size}`;
}

export function DrivePanel({ ctx }: { ctx: AppletCtx }) {
  const client = clientOf(ctx);
  const [devices, setDevices] = useState<Device[]>([]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("Not started");
  const [folder, setFolder] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [shown, setShown] = useState("");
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

  /** Runs one step on the open session; a refusal goes to the log, and an ended session closes the page's view of it. */
  const run = (label: string, work: (session: Session) => Promise<string>) => {
    const session = sessionRef.current;
    if (!session) return;
    void work(session).then(
      (result) => note(`${label}: ${result}`),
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

  const show = (path: string) =>
    run(`entries of "${path || "/"}"`, async (session) => {
      const listed = await session.entries(path || undefined);
      setFolder(path);
      setEntries(listed.entries);
      return `${listed.entries.length} entries${listed.more ? " (more not shown)" : ""}`;
    });

  const start = async (deviceKey: string) => {
    if (!client) return;
    await stop();
    setStatus("Opening");
    setLog([]);
    setShown("");
    try {
      const session = await client.open(deviceKey);
      sessionRef.current = session;
      setOpen(true);
      const info = await session.info();
      setStatus(`Open: ${info.fileSystem}, ${info.availableBytes} of ${info.totalBytes} bytes free${info.readOnly ? ", read-only" : ""}`);
      show("");
    } catch (e) {
      setStatus(`open failed: ${String(e)}`);
    }
  };

  if (!client) {
    return (
      <div className="hardware-playground-drive hardware-playground-drive--missing" style={{ padding: 16 }}>
        <h2>Removable drive</h2>
        <p className="hardware-playground-drive__missing" style={{ color: "red" }}>ctx.sdk.hardware.drive is missing: this RightPlace predates it.</p>
      </div>
    );
  }

  const inFolder = (name: string) => (folder ? `${folder}/${name}` : name);

  return (
    <div className="hardware-playground-drive" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <h2>Removable drive</h2>
      <p className="hardware-playground-drive__status" data-rp-id="status" data-rp-type="rightplace.hardware-playground.drive-status" data-rp-label={status}>
        {status}
      </p>
      <div className="hardware-playground-drive__actions" style={{ display: "flex", gap: 8 }}>
        <button className="hardware-playground-drive__choose" onClick={() => void choose()}>Choose a removable drive</button>
        <button className="hardware-playground-drive__refresh" onClick={() => void refresh()}>Refresh list</button>
        {open && <button className="hardware-playground-drive__stop" onClick={() => void stop()}>Stop</button>}
      </div>
      <ul className="hardware-playground-drive__devices" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {devices.length === 0 && <li className="hardware-playground-drive__none" style={{ opacity: 0.7 }}>No approved removable drive yet.</li>}
        {devices.map((device) => (
          <li
            key={device.deviceKey}
            className="hardware-playground-drive__device"
            data-rp-id={device.deviceKey}
            data-rp-type="rightplace.hardware-playground.drive-device"
            data-rp-label={named(device)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}
          >
            <span>{named(device)}</span>
            <button className="hardware-playground-drive__start" disabled={!device.connected} onClick={() => void start(device.deviceKey)}>Open</button>
          </li>
        ))}
      </ul>
      {open && (
        <div className="hardware-playground-drive__tools" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="hardware-playground-drive__folder">{`Folder: /${folder}`}</span>
          {folder && <button className="hardware-playground-drive__up" onClick={() => show(folder.split("/").slice(0, -1).join("/"))}>Up</button>}
          <button
            className="hardware-playground-drive__write"
            onClick={() => run(`write ${TEST_FILE}`, async (session) => {
              const written = await session.writeFile(TEST_FILE, new TextEncoder().encode("written by Hardware Playground\n"));
              await session.writeFile(TEST_FILE, new TextEncoder().encode("second part\n"), { append: true });
              show(folder);
              return `${written} bytes, then a second part added`;
            })}
          >
            Write test file
          </button>
          <button className="hardware-playground-drive__remove" onClick={() => run(`remove ${TEST_FILE}`, async (session) => { await session.remove(TEST_FILE); show(folder); return "removed"; })}>Remove test file</button>
          <button className="hardware-playground-drive__outside" onClick={() => run("read outside the volume", async (session) => { await session.readFile("../outside.txt"); return "READ: this must not happen"; })}>Try to leave the volume</button>
        </div>
      )}
      <ul className="hardware-playground-drive__entries" style={{ listStyle: "none", padding: 0, margin: 0, maxHeight: 260, overflow: "auto" }}>
        {entries.map((entry) => (
          <li
            key={entry.name}
            className="hardware-playground-drive__entry"
            data-rp-id={inFolder(entry.name)}
            data-rp-type="rightplace.hardware-playground.drive-entry"
            data-rp-label={entry.name}
            style={{ display: "flex", gap: 8, alignItems: "center", padding: "2px 0" }}
          >
            <span>{`${entry.kind === "folder" ? "[folder]" : entry.kind === "link" ? "[link]" : ""} ${entry.name}${entry.kind === "file" ? ` · ${entry.size} bytes` : ""}`}</span>
            {entry.kind === "folder" && <button className="hardware-playground-drive__enter" onClick={() => show(inFolder(entry.name))}>Open</button>}
            {entry.kind === "file" && (
              <button
                className="hardware-playground-drive__read"
                onClick={() => run(`read ${entry.name}`, async (session) => {
                  const read = await session.readFile(inFolder(entry.name), { maxBytes: 4096 });
                  setShown(new TextDecoder().decode(read.data));
                  return `${read.data.length} of ${read.size} bytes${read.end ? "" : " (the first part)"}`;
                })}
              >
                Read
              </button>
            )}
          </li>
        ))}
      </ul>
      <pre className="hardware-playground-drive__shown" style={{ margin: 0, padding: 8, minHeight: 60, maxHeight: 200, overflow: "auto", background: "rgba(127,127,127,0.12)", borderRadius: 6, whiteSpace: "pre-wrap" }}>
        {shown}
      </pre>
      <pre className="hardware-playground-drive__log" style={{ margin: 0, padding: 8, minHeight: 100, maxHeight: 260, overflow: "auto", background: "rgba(127,127,127,0.12)", borderRadius: 6, whiteSpace: "pre-wrap" }}>
        {log.join("\n")}
      </pre>
    </div>
  );
}
