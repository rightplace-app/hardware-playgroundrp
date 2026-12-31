// Local network: a TCP connection or a UDP port. Each is added to the Overview by itself, because
// RightPlace turns them on and approves them apart.

import { useLayoutEffect, useRef } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";
import { codeOf, log, parseNumber, sdkOf, useFamily, type Family } from "../lib/core";
import { Icon } from "../lib/icons";
import { Field, FamilyFrame, useUi, type MenuItem, type Ui } from "../lib/parts";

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
  leaveMulticast(group: string): Promise<void>;
  setBroadcast(enabled: boolean): Promise<void>;
  close(): Promise<void>;
}
interface Client {
  tcp: { request(): Promise<boolean>; approved(): Promise<boolean>; connect(host: string, port: number): Promise<Connection> };
  udp: { request(): Promise<boolean>; approved(): Promise<boolean>; bind(options?: { port?: number }): Promise<Port> };
}

interface Message { d: "in" | "out"; text: string; who: string }
const decoder = new TextDecoder();
const push = (list: Message[], message: Message) => { list.push(message); if (list.length > 200) list.shift(); };

export function setupTcp(ctx: AppletCtx, tcp: Family): void {
  const client = (): Client | undefined => sdkOf(ctx).net;

  tcp.opts = { host: "", port: "", line: "" };
  const freshTcp = () => ({ m: [] as Message[], rx: 0, tx: 0, conn: null as Connection | null, peer: "" });
  tcp.data = freshTcp();
  tcp.driver = {
    available: () => !!client()?.tcp,
    list: async () => [],
    approved: () => client()!.tcp.approved(),
    request: async () => ((await client()!.tcp.request()) ? true : null),
    async start() {
      const host = String(tcp.opts.host).trim();
      const port = parseNumber(String(tcp.opts.port));
      if (!host || port === null || port < 1 || port > 65535) throw new Error("host_not_found: write the address of a machine and a port from 1 to 65535");
      const conn = await client()!.tcp.connect(host, port);
      const data = freshTcp();
      data.conn = conn;
      data.peer = `${host}:${port}`;
      tcp.data = data;
      const stop = conn.onData(
        (bytes) => { data.rx += bytes.length; push(data.m, { d: "in", text: decoder.decode(bytes), who: `${bytes.length} bytes` }); tcp.bump(); },
        (error) => void tcp.sessionEnded(error),
      );
      return async () => { stop(); data.conn = null; await conn.close(); };
    },
    opened: () => `Connected to ${tcp.data.peer}`,
    signal: () => [String(tcp.data.rx), " bytes in"],
  };

}

export function setupUdp(ctx: AppletCtx, udp: Family): void {
  const client = (): Client | undefined => sdkOf(ctx).net;
  udp.opts = { bind: "", to: "", toPort: "", text: "ping", bcast: false };
  const freshUdp = () => ({ m: [] as Message[], rx: 0, tx: 0, n: 0, groups: [] as string[], port: null as Port | null, local: 0 });
  udp.data = freshUdp();
  udp.driver = {
    available: () => !!client()?.udp,
    list: async () => [],
    approved: () => client()!.udp.approved(),
    request: async () => ((await client()!.udp.request()) ? true : null),
    async start() {
      const text = String(udp.opts.bind).trim();
      const wanted = text ? parseNumber(text) : undefined;
      if (wanted === null || (wanted !== undefined && (wanted < 1 || wanted > 65535))) throw new Error("bind_failed: the port is a number from 1 to 65535, or empty");
      const port = await client()!.udp.bind(wanted === undefined ? undefined : { port: wanted });
      const data = freshUdp();
      data.port = port;
      data.local = port.localPort;
      udp.data = data;
      udp.opts.bcast = false;
      const stop = port.onDatagram(
        (datagram) => { data.n = datagram.seq; data.rx += datagram.data.length; push(data.m, { d: "in", text: decoder.decode(datagram.data), who: `${datagram.from}:${datagram.port}` }); udp.bump(); },
        (error) => void udp.sessionEnded(error),
      );
      return async () => { stop(); data.port = null; await port.close(); };
    },
    opened: () => `Bound port ${udp.data.local}`,
    signal: () => [String(udp.data.n), " datagrams"],
  };
}

/** The checks that must be refused, in the "…" menu. */
export function tcpMenu(ctx: AppletCtx, family: Family, ui: Ui): MenuItem[] {
  const client = (sdkOf(ctx).net as Client | undefined)?.tcp;
  if (!client || !family.state.netApproved) return [];
  const check = (label: string, host: string, port: number): MenuItem => ({
    label: `Check: ${label}`,
    run: () => {
      client.connect(host, port).then(
        (conn) => { void conn.close(); log(family, `Was not refused: ${host}:${port} was connected`, true); ui.toast("It was not refused"); },
        (error) => { log(family, `Refused, as it should be: ${host}:${port} answered ${codeOf(error)}`); ui.toast("Refused, as it should be"); },
      );
    },
  });
  return [null, check("connect to this computer", "127.0.0.1", 80), check("connect outside the local network", "1.1.1.1", 80)];
}
export function udpMenu(family: Family, ui: Ui): MenuItem[] {
  const port = family.data.port as Port | null;
  if (!family.isOpen || !port) return [];
  const check = (label: string, host: string): MenuItem => ({
    label: `Check: ${label}`,
    run: () => {
      port.send(host, 9, "x").then(
        () => { log(family, `Was not refused: a datagram went to ${host}`, true); ui.toast("It was not refused"); },
        (error) => { log(family, `Refused, as it should be: ${host} answered ${codeOf(error)}`); ui.toast("Refused, as it should be"); },
      );
    },
  });
  return [null, check("send to this computer", "127.0.0.1"), ...(family.opts.bcast ? [] : [check("broadcast while it is off", "255.255.255.255")])];
}

function Messages({ list }: { list: Message[] }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [list.length]);
  return (
    <div className="hp-msgs" ref={box} role="log">
      {list.map((message, index) => (
        <div key={index} className={`hp-msg hp-msg--${message.d}`}>
          <span style={{ paddingTop: 3 }}><Icon name={message.d === "in" ? "inn" : "out"} size={14} /></span>
          <p>{message.text.trimEnd()}</p>
          <span className="hp-soft hp-num">{message.who}</span>
        </div>
      ))}
    </div>
  );
}

function TcpOpen({ family }: { family: Family }) {
  useFamily(family);
  const d = family.data;
  const o = family.opts;
  const conn = d.conn as Connection | null;
  const send = () => {
    if (!conn || !o.line) return;
    const text = `${o.line}\r\n`;
    conn.write(text).then(
      (written) => { d.tx += written; push(d.m, { d: "out", text, who: `${written} bytes` }); log(family, `Sent ${written} bytes`); o.line = ""; family.bump(); },
      (error) => family.fail(error, "The line was not sent."),
    );
  };
  return (
    <>
      <div className="hp-bar"><span className="hp-num">{d.peer}</span><span className="hp-grow" /><span className="hp-soft hp-num">Received {d.rx} bytes, sent {d.tx}</span></div>
      <Messages list={d.m} />
      <form className="hp-bar hp-bar--foot" style={{ flexWrap: "nowrap" }} onSubmit={(event) => { event.preventDefault(); send(); }}>
        <Field hideLabel label="Line to send" placeholder="Line to send" value={o.line} onChange={(value) => { o.line = value; family.bump(); }} />
        <button type="submit" className="hp-btn hp-btn--main" disabled={!family.isOpen}>Send</button>
      </form>
    </>
  );
}

function UdpOpen({ family }: { family: Family }) {
  useFamily(family);
  const ui = useUi();
  const d = family.data;
  const o = family.opts;
  const port = d.port as Port | null;
  const open = family.isOpen && !!port;
  const set = (key: string) => (value: string) => { o[key] = value; family.bump(); };
  const join = (group: string) => {
    port?.joinMulticast(group).then(
      () => { if (!d.groups.includes(group)) d.groups.push(group); log(family, `Joined the group ${group}`); family.bump(); },
      (error) => family.fail(error, `The group ${group} was not joined.`),
    );
  };
  const target = (host: string, bcast: boolean) => () => {
    const apply = () => { o.to = host; o.bcast = bcast; family.bump(); };
    if (bcast === o.bcast) { apply(); return; }
    port?.setBroadcast(bcast).then(() => { log(family, `Broadcast ${bcast ? "on" : "off"}`); apply(); }, (error) => family.fail(error, "Broadcast was not changed."));
  };
  const send = () => {
    const toPort = parseNumber(String(o.toPort));
    const host = o.bcast ? "255.255.255.255" : String(o.to).trim();
    if (!port || !o.text) return;
    if (!host || toPort === null || toPort < 1 || toPort > 65535) { family.refuseHere("Choose where the datagram goes, and a port from 1 to 65535."); return; }
    port.send(host, toPort, o.text).then(
      (written) => { d.tx += written; push(d.m, { d: "out", text: o.text, who: `to ${o.bcast ? "broadcast" : host}:${toPort}` }); log(family, `Sent ${written} bytes to ${host}:${toPort}`); family.bump(); },
      (error) => family.fail(error),
    );
  };
  return (
    <>
      <div className="hp-bar">
        <span className="hp-num">Port {d.local}</span>
        {(d.groups as string[]).map((group) => (
          <span key={group} className="hp-chip hp-num">
            {group}
            <button
              type="button"
              className="hp-tool"
              aria-label={`Leave ${group}`}
              title="Leave the group"
              onClick={() => { port?.leaveMulticast(group).then(() => { d.groups = d.groups.filter((item: string) => item !== group); log(family, `Left the group ${group}`); family.bump(); }, (error) => family.fail(error, `The group ${group} was not left.`)); }}
            >
              <Icon name="x" size={13} />
            </button>
          </span>
        ))}
        <button
          type="button"
          className="hp-pick"
          disabled={!open}
          onClick={(event) => ui.menu(event.currentTarget, [
            { label: "239.255.0.1", run: () => join("239.255.0.1") },
            { label: "224.0.0.251", note: "mDNS", run: () => join("224.0.0.251") },
            null,
            { label: "Another address…", run: () => ui.ask({ title: "Join a multicast group", value: "239.255.0.1", button: "Join", run: join }) },
          ])}
        >
          Join a group<Icon name="down" size={14} />
        </button>
        <span className="hp-grow" />
        <span className="hp-soft hp-num">Received {d.rx} bytes, sent {d.tx}</span>
      </div>
      <Messages list={d.m} />
      <form className="hp-bar hp-bar--foot" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <button
          type="button"
          className="hp-pick hp-num"
          title="Where the datagram goes"
          disabled={!open}
          onClick={(event) => ui.menu(event.currentTarget, [
            ...(o.to ? [{ label: String(o.to), checked: !o.bcast, run: target(String(o.to), false) }] : []),
            ...(d.groups as string[]).filter((group) => group !== o.to).map((group) => ({ label: group, note: "group", run: target(group, false) })),
            { label: "Everyone, broadcast", checked: !!o.bcast, run: target("255.255.255.255", true) },
            null,
            { label: "Another address…", run: () => ui.ask({ title: "Send to", value: String(o.to || "192.168.1.42"), button: "Use", run: (value) => target(value, false)() }) },
          ])}
        >
          To {o.bcast ? "everyone, broadcast" : o.to || "…"}<Icon name="down" size={14} />
        </button>
        <span style={{ width: 76 }}><Field hideLabel label="Port to send to" placeholder="Port" value={o.toPort} onChange={set("toPort")} /></span>
        <span style={{ flex: "1 1 90px" }}><Field hideLabel label="Text to send" placeholder="Text to send" value={o.text} onChange={set("text")} /></span>
        <button type="submit" className="hp-btn hp-btn--main" disabled={!open}>Send</button>
      </form>
    </>
  );
}

export function TcpPage({ ctx, family }: { ctx: AppletCtx; family: Family }) {
  useFamily(family);
  const ui = useUi();
  const o = family.opts;
  const set = (key: string) => (value: string) => { o[key] = value; family.bump(); };
  return (
    <FamilyFrame
      family={family}
      extra={() => tcpMenu(ctx, family, ui)}
      view={() => <TcpOpen family={family} />}
      options={<><Field label="Machine on the local network" placeholder="192.168.1.42" value={o.host} onChange={set("host")} width={190} /><Field label="Port" placeholder="9000" value={o.port} onChange={set("port")} width={84} /></>}
    />
  );
}

export function UdpPage({ family }: { family: Family }) {
  useFamily(family);
  const ui = useUi();
  const o = family.opts;
  return (
    <FamilyFrame
      family={family}
      extra={() => udpMenu(family, ui)}
      view={() => <UdpOpen family={family} />}
      options={<Field label="Port (empty: the system picks one)" value={o.bind} onChange={(value) => { o.bind = value; family.bump(); }} width={230} />}
    />
  );
}
