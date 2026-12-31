// Local network panel of Hardware Playground: tries ctx.sdk.net against a real device.
// Every step and every refusal is shown as text, so a run can be read from a screenshot.

import { useEffect, useRef, useState } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";


// The surface as Core's SDK declares it (apps/rightplace-applet-sdk/src/v2/net.ts). Kept here so
// the page also builds against a kit that predates it; the page then says the surface is missing.
interface Connection {
  onData(listener: (data: Uint8Array, dropped: number) => void, onEnd?: (error: unknown) => void): () => void;
  write(data: Uint8Array | string): Promise<number>;
  close(): Promise<void>;
}
interface Datagram { seq: number; from: string; port: number; data: Uint8Array }
interface Port {
  localPort: number;
  onDatagram(listener: (datagram: Datagram, dropped: number) => void, onEnd?: (error: unknown) => void): () => void;
  send(host: string, port: number, data: Uint8Array | string): Promise<number>;
  joinMulticast(group: string): Promise<void>;
  setBroadcast(enabled: boolean): Promise<void>;
  close(): Promise<void>;
}
interface Client {
  tcp: { request(): Promise<boolean>; approved(): Promise<boolean>; connect(host: string, port: number): Promise<Connection> };
  udp: { request(): Promise<boolean>; approved(): Promise<boolean>; bind(options?: { port?: number }): Promise<Port> };
}

function clientOf(ctx: AppletCtx): Client | null {
  return (ctx.sdk as unknown as { net?: Client }).net ?? null;
}

export function NetPanel({ ctx }: { ctx: AppletCtx }) {
  const client = clientOf(ctx);
  const [status, setStatus] = useState("Not started");
  const [host, setHost] = useState("192.168.1.1");
  const [port, setPort] = useState("80");
  const [text, setText] = useState("hello");
  const [group, setGroup] = useState("239.255.0.1");
  const [bindPort, setBindPort] = useState("0");
  const [log, setLog] = useState<string[]>([]);
  const [tcpOpen, setTcpOpen] = useState(false);
  const [udpOpen, setUdpOpen] = useState(false);
  const tcpRef = useRef<Connection | null>(null);
  const udpRef = useRef<Port | null>(null);

  const note = (line: string) => setLog((before) => [...before, line].slice(-60));
  useEffect(() => () => { void tcpRef.current?.close(); void udpRef.current?.close(); }, []);

  /** Runs one step; the result or the refusal goes to the log. */
  const run = (label: string, work: () => Promise<string>) => {
    void work().then((result) => note(`${label}: ${result}`), (e) => note(`${label} failed: ${String(e)}`));
  };

  if (!client) {
    return (
      <div className="hardware-playground-net hardware-playground-net--missing" style={{ padding: 16 }}>
        <h2>Local network</h2>
        <p className="hardware-playground-net__missing" style={{ color: "red" }}>ctx.sdk.net is missing: this RightPlace predates it.</p>
      </div>
    );
  }

  const field = { autoComplete: "off", autoCorrect: "off", autoCapitalize: "off", spellCheck: false } as const;
  const numberOf = (value: string) => Number(value) || 0;

  const connect = () =>
    run(`connect ${host}:${port}`, async () => {
      await tcpRef.current?.close().catch(() => undefined);
      const connection = await client.tcp.connect(host, numberOf(port));
      tcpRef.current = connection;
      setTcpOpen(true);
      const decoder = new TextDecoder();
      connection.onData(
        (data, dropped) => note(`tcp in: ${data.length} bytes${dropped ? ` (${dropped} lost before)` : ""}: ${decoder.decode(data).slice(0, 200)}`),
        (e) => {
          if (tcpRef.current !== connection) return;
          tcpRef.current = null;
          setTcpOpen(false);
          note(`tcp ended: ${String(e)}`);
        },
      );
      return "connected";
    });

  const bind = () =>
    run(`bind ${bindPort}`, async () => {
      await udpRef.current?.close().catch(() => undefined);
      const bound = await client.udp.bind({ port: numberOf(bindPort) });
      udpRef.current = bound;
      setUdpOpen(true);
      bound.onDatagram(
        (datagram, dropped) => note(`udp in #${datagram.seq} from ${datagram.from}:${datagram.port}: ${datagram.data.length} bytes${dropped ? ` (${dropped} lost before)` : ""}`),
        (e) => {
          if (udpRef.current !== bound) return;
          udpRef.current = null;
          setUdpOpen(false);
          note(`udp ended: ${String(e)}`);
        },
      );
      return `bound to port ${bound.localPort}`;
    });

  return (
    <div className="hardware-playground-net" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <h2>Local network</h2>
      <p className="hardware-playground-net__status" data-rp-id="status" data-rp-type="rightplace.hardware-playground.net-status" data-rp-label={status}>
        {status}
      </p>
      <div className="hardware-playground-net__approval" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="hardware-playground-net__ask-tcp" onClick={() => run("ask for TCP", async () => ((await client.tcp.request()) ? "approved in the chooser" : "the chooser was closed"))}>Ask for TCP</button>
        <button className="hardware-playground-net__ask-udp" onClick={() => run("ask for UDP", async () => ((await client.udp.request()) ? "approved in the chooser" : "the chooser was closed"))}>Ask for UDP</button>
        <button
          className="hardware-playground-net__check"
          onClick={() => run("approved", async () => {
            const answer = `tcp ${await client.tcp.approved()} · udp ${await client.udp.approved()}`;
            setStatus(answer);
            return answer;
          })}
        >
          Check approval
        </button>
      </div>
      <div className="hardware-playground-net__target" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label className="hardware-playground-net__host-label">Host <input className="hardware-playground-net__host" value={host} onChange={(e) => setHost(e.target.value)} {...field} style={{ width: 150 }} /></label>
        <label className="hardware-playground-net__port-label">Port <input className="hardware-playground-net__port" value={port} onChange={(e) => setPort(e.target.value)} {...field} style={{ width: 70 }} /></label>
        <label className="hardware-playground-net__text-label">Text <input className="hardware-playground-net__text" value={text} onChange={(e) => setText(e.target.value)} {...field} style={{ width: 160 }} /></label>
      </div>
      <div className="hardware-playground-net__tcp" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <strong>TCP</strong>
        <button className="hardware-playground-net__connect" onClick={connect}>Connect</button>
        <button className="hardware-playground-net__write" disabled={!tcpOpen} onClick={() => run("tcp write", async () => `${await tcpRef.current!.write(`${text}\r\n`)} bytes`)}>Send line</button>
        <button className="hardware-playground-net__tcp-close" disabled={!tcpOpen} onClick={() => run("tcp close", async () => { const open = tcpRef.current; tcpRef.current = null; setTcpOpen(false); await open?.close(); return "closed"; })}>Close</button>
        <button className="hardware-playground-net__tcp-self" onClick={() => run("connect to this computer", async () => { await client.tcp.connect("127.0.0.1", 80); return "CONNECTED: this must not happen"; })}>Try this computer</button>
        <button className="hardware-playground-net__tcp-outside" onClick={() => run("connect outside", async () => { await client.tcp.connect("1.1.1.1", 80); return "CONNECTED: this must not happen"; })}>Try outside</button>
      </div>
      <div className="hardware-playground-net__udp" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <strong>UDP</strong>
        <label className="hardware-playground-net__bind-label">Bind port <input className="hardware-playground-net__bind-port" value={bindPort} onChange={(e) => setBindPort(e.target.value)} {...field} style={{ width: 70 }} /></label>
        <button className="hardware-playground-net__bind" onClick={bind}>Bind</button>
        <button className="hardware-playground-net__send" disabled={!udpOpen} onClick={() => run(`udp send to ${host}:${port}`, async () => `${await udpRef.current!.send(host, numberOf(port), text)} bytes`)}>Send datagram</button>
        <label className="hardware-playground-net__group-label">Group <input className="hardware-playground-net__group" value={group} onChange={(e) => setGroup(e.target.value)} {...field} style={{ width: 120 }} /></label>
        <button className="hardware-playground-net__join" disabled={!udpOpen} onClick={() => run(`join ${group}`, async () => { await udpRef.current!.joinMulticast(group); return "joined"; })}>Join group</button>
        <button className="hardware-playground-net__group-send" disabled={!udpOpen} onClick={() => run(`udp send to group ${group}:${port}`, async () => `${await udpRef.current!.send(group, numberOf(port), text)} bytes`)}>Send to group</button>
        <button className="hardware-playground-net__broadcast" disabled={!udpOpen} onClick={() => run("broadcast", async () => { await udpRef.current!.setBroadcast(true); return `${await udpRef.current!.send("255.255.255.255", numberOf(port), text)} bytes`; })}>Broadcast</button>
        <button className="hardware-playground-net__udp-close" disabled={!udpOpen} onClick={() => run("udp close", async () => { const open = udpRef.current; udpRef.current = null; setUdpOpen(false); await open?.close(); return "closed"; })}>Close</button>
      </div>
      <pre className="hardware-playground-net__log" style={{ margin: 0, padding: 8, minHeight: 200, maxHeight: 420, overflow: "auto", background: "rgba(127,127,127,0.12)", borderRadius: 6, whiteSpace: "pre-wrap" }}>
        {log.join("\n")}
      </pre>
    </div>
  );
}
