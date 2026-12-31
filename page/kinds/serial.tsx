// Serial port: a terminal fills the page; counters and the control lines stand at the side.

import { useLayoutEffect, useRef } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";
import { hex2, log, quote, sdkOf, useFamily, type Dev, type Family } from "../lib/core";
import { Icon } from "../lib/icons";
import { Facts, Pick, Seg, useUi } from "../lib/parts";

interface Session {
  onData(listener: (data: Uint8Array, dropped: number) => void, onEnd?: (error: unknown) => void): () => void;
  write(data: Uint8Array | string): Promise<number>;
  setSignals(signals: { dtr?: boolean; rts?: boolean }): Promise<void>;
  signals(): Promise<{ cts: boolean; dsr: boolean; ri: boolean; cd: boolean }>;
  sendBreak(durationMs?: number): Promise<void>;
  close(): Promise<void>;
}
interface Client {
  request(): Promise<{ deviceKey: string } | null>;
  list(): Promise<Dev[]>;
  open(deviceKey: string, options?: Record<string, unknown>): Promise<Session>;
}

interface Entry { d: "in" | "out"; bytes: Uint8Array }
const fresh = () => ({ entries: [] as Entry[], rx: 0, tx: 0, drop: 0, dtr: true, rts: true, cts: false, dsr: false, ri: false, cd: false, session: null as Session | null });
const EOL: Record<string, string> = { "CR LF": "\r\n", LF: "\n", CR: "\r", Nothing: "" };
const settings = (o: Record<string, any>) => `${o.baud} ${o.bits}${String(o.parity)[0].toUpperCase()}${o.stop}`;
const decoder = new TextDecoder();

export function setupSerial(ctx: AppletCtx, family: Family): void {
  const client = (): Client | undefined => sdkOf(ctx).hardware?.serial;
  family.opts = { baud: "115200", bits: "8", parity: "none", stop: "1", flow: "none", eol: "CR LF", view: "Text", line: "" };
  family.data = fresh();
  family.driver = {
    available: () => !!client(),
    list: () => client()!.list(),
    request: async () => (await client()!.request())?.deviceKey ?? null,
    async start(dev) {
      const o = family.opts;
      const session = await client()!.open(dev!.deviceKey, { baudRate: Number(o.baud), dataBits: Number(o.bits), stopBits: Number(o.stop), parity: o.parity, flowControl: o.flow });
      const data = fresh();
      data.session = session;
      family.data = data;
      // The page sets both lines itself, so that the switches show what is true.
      await session.setSignals({ dtr: true, rts: true }).catch(() => undefined);
      const stop = session.onData(
        (bytes, dropped) => {
          data.rx += bytes.length;
          data.drop += dropped;
          const last = data.entries[data.entries.length - 1];
          // Bytes of one line can arrive in parts: they join the line that is still open.
          if (last && last.d === "in" && last.bytes.length < 4096 && last.bytes[last.bytes.length - 1] !== 0x0a) {
            const joined = new Uint8Array(last.bytes.length + bytes.length);
            joined.set(last.bytes); joined.set(bytes, last.bytes.length);
            last.bytes = joined;
          } else data.entries.push({ d: "in", bytes });
          splitLines(data.entries);
          while (data.entries.length > 400) data.entries.shift();
          family.bump();
        },
        (error) => void family.sessionEnded(error),
      );
      const lines = setInterval(() => {
        session.signals().then((now) => { if (now.cts !== data.cts || now.dsr !== data.dsr || now.ri !== data.ri || now.cd !== data.cd) { Object.assign(data, now); family.bump(); } }, () => undefined);
      }, 1000);
      return async () => { clearInterval(lines); stop(); data.session = null; await session.close(); };
    },
    opened: (dev) => `Opened ${quote("serial", dev)} at ${settings(family.opts)}`,
    signal: () => [`${family.data.rx} bytes`, " in"],
  };
}

/** A received entry that holds several lines becomes one entry per line. */
function splitLines(entries: Entry[]) {
  const last = entries[entries.length - 1];
  if (!last || last.d !== "in") return;
  const parts: Uint8Array[] = [];
  let from = 0;
  for (let i = 0; i < last.bytes.length - 1; i += 1) if (last.bytes[i] === 0x0a) { parts.push(last.bytes.subarray(from, i + 1)); from = i + 1; }
  if (!parts.length) return;
  parts.push(last.bytes.subarray(from));
  entries.splice(entries.length - 1, 1, ...parts.map((bytes) => ({ d: "in" as const, bytes })));
}

function LineOptions({ family }: { family: Family }) {
  useFamily(family);
  const o = family.opts;
  const set = (key: string) => (value: string) => { o[key] = value; family.bump(); };
  return (
    <>
      <Pick label="Baud rate" value={o.baud} options={["9600", "19200", "57600", "115200", "230400", "460800", "921600"]} onPick={set("baud")} />
      <Pick label="Data bits" value={o.bits} options={["5", "6", "7", "8"]} onPick={set("bits")} />
      <Pick label="Parity" value={o.parity} options={["none", "odd", "even"]} onPick={set("parity")} />
      <Pick label="Stop bits" value={o.stop} options={["1", "2"]} onPick={set("stop")} />
      <Pick label="Flow control" value={o.flow} options={["none", "xon/xoff", "rts/cts"]} onPick={set("flow")} />
    </>
  );
}
export const SerialOptions = LineOptions;

export function SerialView({ family }: { family: Family }) {
  useFamily(family);
  const ui = useUi();
  const d = family.data;
  const o = family.opts;
  const session = d.session as Session | null;
  const open = family.isOpen && !!session;
  const term = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useLayoutEffect(() => { if (term.current && stick.current) term.current.scrollTop = term.current.scrollHeight; });
  const set = (key: string) => (value: string) => { o[key] = value; family.bump(); };
  const signal = (name: "dtr" | "rts") => {
    if (!session) return;
    const next = !d[name];
    session.setSignals({ [name]: next }).then(
      () => { d[name] = next; log("serial", `Set ${name.toUpperCase()} ${next ? "on" : "off"}`); family.bump(); },
      (error) => family.fail(error, `${name.toUpperCase()} was not set.`),
    );
  };
  const send = () => {
    if (!session) return;
    const text = `${o.line}${EOL[o.eol] ?? ""}`;
    if (!text) return;
    const bytes = new TextEncoder().encode(text);
    session.write(bytes).then(
      (written) => { d.tx += written; d.entries.push({ d: "out", bytes }); log("serial", `Sent ${written} bytes: ${o.line}`); o.line = ""; family.bump(); },
      (error) => family.fail(error, "The line was not sent."),
    );
  };
  return (
    <div className="hp-split hardware-playground-serial" style={{ gridTemplateColumns: "minmax(0,1fr) 216px" }}>
      <div className="hp-col">
        <div className="hp-bar">
          <button
            type="button"
            className="hp-pick"
            title="Line settings"
            onClick={() => ui.show({
              title: "Line settings",
              body: (
                <>
                  <div className="hp-stage__opts" style={{ margin: 0, justifyContent: "flex-start" }}><LineOptions family={family} /></div>
                  <p className="hp-soft" style={{ marginTop: 14 }}>They take effect when the port opens.</p>
                  <div className="hp-two">
                    <button type="button" className="hp-btn" onClick={() => ui.closeWindow()}>Cancel</button>
                    <button type="button" className="hp-btn hp-btn--main" onClick={() => { ui.closeWindow(); void family.close().then(() => family.open()); }}>Reopen the port</button>
                  </div>
                </>
              ),
            })}
          >
            {o.baud} baud, {o.bits}{String(o.parity)[0].toUpperCase()}{o.stop}{o.flow === "none" ? "" : `, ${o.flow}`}<Icon name="down" size={14} />
          </button>
          <span className="hp-grow" />
          <Seg label="Show received bytes as" value={o.view} options={["Text", "Hex"]} onPick={set("view")} />
          <button type="button" className="hp-btn" onClick={() => { d.entries.length = 0; family.bump(); }}>Clear</button>
        </div>
        <div
          className="hp-term"
          ref={term}
          role="log"
          onScroll={(event) => { const el = event.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}
        >
          {(d.entries as Entry[]).map((entry, index) => (
            <div key={index} className={`hp-term__${entry.d}`}>
              {entry.d === "out" ? "> " : ""}
              {o.view === "Hex"
                ? <span className="hp-num">{Array.from(entry.bytes, (byte, at) => <span key={at} className="hp-byte">{hex2(byte)}</span>)}</span>
                : decoder.decode(entry.bytes).replace(/\r?\n$/, "") || " "}
            </div>
          ))}
        </div>
        <form className="hp-bar hp-bar--foot" style={{ flexWrap: "nowrap" }} onSubmit={(event) => { event.preventDefault(); send(); }}>
          <input className="hp-in" value={o.line} placeholder="Line to send" aria-label="Line to send" onChange={(event) => set("line")(event.target.value)} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
          <button
            type="button"
            className="hp-pick"
            title="Added at the end of the line"
            onClick={(event) => ui.menu(event.currentTarget, Object.keys(EOL).map((name) => ({ label: name, checked: name === o.eol, run: () => set("eol")(name) })))}
          >
            {o.eol}<Icon name="down" size={14} />
          </button>
          <button type="submit" className="hp-btn hp-btn--main" disabled={!open}>Send</button>
        </form>
      </div>
      <aside className="hp-side">
        <Facts rows={[["Received", `${Number(d.rx).toLocaleString("en")} bytes`], ["Sent", `${Number(d.tx).toLocaleString("en")} bytes`], ["Dropped", `${d.drop} bytes`]]} />
        <div>
          <p className="hp-soft">Lines you set</p>
          {([["dtr", "Data terminal ready"], ["rts", "Request to send"]] as const).map(([name, title]) => (
            <div key={name} className="hp-lamp" title={title}>
              <button type="button" className="hp-sw" role="switch" aria-checked={!!d[name]} aria-label={title} disabled={!open} onClick={() => signal(name)} />
              <span>{name.toUpperCase()}</span>
            </div>
          ))}
        </div>
        <div>
          <p className="hp-soft">Lines the device sets</p>
          {([["cts", "Clear to send"], ["dsr", "Data set ready"], ["ri", "Ring indicator"], ["cd", "Carrier detect"]] as const).map(([name, title]) => (
            <div key={name} className="hp-lamp" title={title}><i className={d[name] ? "hp-lit" : ""} /><span>{name.toUpperCase()}</span></div>
          ))}
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <button
            type="button"
            className="hp-btn"
            title="Sets DTR off and RTS on for 100 ms, then back"
            disabled={!open}
            onClick={() => {
              if (!session) return;
              const back = { dtr: !!d.dtr, rts: !!d.rts };
              session.setSignals({ dtr: false, rts: true })
                .then(() => new Promise((done) => setTimeout(done, 100)))
                .then(() => session.setSignals(back))
                .then(
                  () => log("serial", "Reset the board: DTR off and RTS on for 100 ms, then back"),
                  (error) => family.fail(error, "The board was not reset."),
                );
            }}
          >
            Reset the board
          </button>
          <button
            type="button"
            className="hp-btn"
            title="Holds the break condition for 250 ms"
            disabled={!open}
            onClick={() => {
              session?.sendBreak(250).then(
                () => { log("serial", "Held the break condition for 250 ms"); ui.toast("Break sent"); },
                (error) => family.fail(error, "The break was not sent."),
              );
            }}
          >
            Send break
          </button>
        </div>
      </aside>
    </div>
  );
}
