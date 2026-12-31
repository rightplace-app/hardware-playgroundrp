// HID device: the stream of input reports with the changed bytes lit, the values the device's own
// report descriptor names, and a form to send an output or a feature report.

import type { AppletCtx } from "@rightplace/applet-sdk/v2";
import { hex2, parseHex, parseNumber, quote, sdkOf, useFamily, log, type Dev, type Family } from "../lib/core";
import { Icon } from "../lib/icons";
import { Field, HexDump, Seg, useUi } from "../lib/parts";

interface Report { seq: number; tMs: number; data: Uint8Array }
interface Session {
  onReport(listener: (report: Report, dropped: number) => void, onEnd?: (error: unknown) => void): () => void;
  write(data: Uint8Array): Promise<number>;
  sendFeatureReport(data: Uint8Array): Promise<void>;
  getFeatureReport(reportId: number, length?: number): Promise<Uint8Array>;
  descriptor(): Promise<Uint8Array>;
  close(): Promise<void>;
}
interface Client { request(): Promise<{ deviceKey: string } | null>; list(): Promise<Dev[]>; open(deviceKey: string): Promise<Session> }

// ---- the input fields a report descriptor describes ----

interface HidField { reportId: number; bit: number; bits: number; page: number; usage: number; min: number; max: number }
const USAGE: Record<number, string> = { 0x30: "X", 0x31: "Y", 0x32: "Z", 0x33: "Rx", 0x34: "Ry", 0x35: "Rz", 0x36: "Slider", 0x37: "Dial", 0x38: "Wheel", 0x39: "Hat switch" };
const fieldName = (field: HidField) => (field.page === 1 && USAGE[field.usage]) || (field.page === 9 ? `Button ${field.usage}` : `${field.page.toString(16)}:${field.usage.toString(16)}`);

/** Reads the variable input fields of a report descriptor. Arrays and constants only take their bits. */
export function parseDescriptor(desc: Uint8Array): { fields: HidField[]; numbered: boolean } {
  const fields: HidField[] = [];
  const offsets = new Map<number, number>();
  let global = { page: 0, min: 0, max: 0, size: 0, count: 0, id: 0 };
  const stack: Array<typeof global> = [];
  let usages: number[] = [];
  let usageMin: number | null = null;
  let usageMax: number | null = null;
  let numbered = false;
  for (let at = 0; at < desc.length;) {
    const head = desc[at];
    if (head === 0xfe) { at += 3 + (desc[at + 1] ?? 0); continue; }
    const length = (head & 3) === 3 ? 4 : head & 3;
    const type = (head >> 2) & 3;
    const tag = head >> 4;
    let value = 0;
    for (let i = 0; i < length; i += 1) value |= (desc[at + 1 + i] ?? 0) << (8 * i);
    value >>>= 0;
    const signed = length === 0 ? 0 : length === 4 ? value | 0 : value & (1 << (length * 8 - 1)) ? value - 2 ** (length * 8) : value;
    at += 1 + length;
    if (type === 1) {
      if (tag === 0) global.page = value;
      else if (tag === 1) global.min = signed;
      else if (tag === 2) global.max = signed;
      else if (tag === 7) global.size = value;
      else if (tag === 8) { global.id = value; numbered = true; }
      else if (tag === 9) global.count = value;
      else if (tag === 10) stack.push({ ...global });
      else if (tag === 11) global = stack.pop() ?? global;
    } else if (type === 2) {
      if (tag === 0) usages.push(value);
      else if (tag === 1) usageMin = value;
      else if (tag === 2) usageMax = value;
    } else if (type === 0) {
      if (tag === 8) {
        let bit = offsets.get(global.id) ?? 0;
        const constant = (value & 1) === 1;
        const variable = (value & 2) === 2;
        if (!constant && variable && global.size > 0 && global.size <= 32) {
          for (let i = 0; i < global.count && fields.length < 256; i += 1) {
            const usage = usages[i] ?? (usageMin !== null ? Math.min(usageMin + i, usageMax ?? usageMin + i) : usages[usages.length - 1] ?? 0);
            const max = global.max < global.min ? global.max + 2 ** global.size : global.max;
            fields.push({ reportId: global.id, bit: bit + i * global.size, bits: global.size, page: global.page, usage, min: global.min, max });
          }
        }
        bit += global.size * global.count;
        offsets.set(global.id, bit);
      }
      usages = []; usageMin = null; usageMax = null;
    }
  }
  return { fields, numbered };
}

function fieldValue(field: HidField, data: Uint8Array, numbered: boolean): number | null {
  const start = (numbered ? 8 : 0) + field.bit;
  if (start + field.bits > data.length * 8) return null;
  let value = 0;
  for (let i = 0; i < field.bits; i += 1) {
    const at = start + i;
    if ((data[at >> 3] >> (at & 7)) & 1) value += 2 ** i;
  }
  if (field.min < 0 && value >= 2 ** (field.bits - 1)) value -= 2 ** field.bits;
  return value;
}

// ---- the session ----

interface Row { n: number; t: number; b: Uint8Array; hot: boolean[] }
const fresh = () => ({ rows: [] as Row[], held: null as Row[] | null, n: 0, drop: 0, sel: null as number | null, feat: null as Uint8Array | null, desc: null as Uint8Array | null, fields: [] as HidField[], numbered: false, session: null as Session | null });

export function setupHid(ctx: AppletCtx, family: Family): void {
  const client = (): Client | undefined => sdkOf(ctx).hardware?.hid;
  family.opts = { send: "00 01 ff", feat: "3", tab: "Output report" };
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
      session.descriptor().then(
        (desc) => { data.desc = desc; const parsed = parseDescriptor(desc); data.fields = parsed.fields; data.numbered = parsed.numbered; family.bump(); },
        () => undefined,
      );
      const stop = session.onReport(
        (report, dropped) => {
          data.n = report.seq;
          data.drop += dropped;
          const prev = data.rows[0];
          const bytes = report.data;
          data.rows.unshift({ n: report.seq, t: report.tMs, b: bytes, hot: Array.from(bytes, (byte, index) => !!prev && prev.b[index] !== byte) });
          if (data.rows.length > 60) data.rows.pop();
          family.bump();
        },
        (error) => void family.sessionEnded(error),
      );
      return async () => { stop(); data.session = null; await session.close(); };
    },
    opened: (dev) => `Opened ${quote("hid", dev)}`,
    signal: () => [String(family.data.n), " reports"],
  };
}

function Decoded({ family }: { family: Family }) {
  const d = family.data;
  const rows = (d.held ?? d.rows) as Row[];
  const row = rows.find((item) => item.n === d.sel) ?? rows[0];
  if (!row) return <p className="hp-soft">Use the device to see its first report.</p>;
  const fields = (d.fields as HidField[]).filter((field) => !d.numbered || field.reportId === row.b[0]);
  const buttons = fields.filter((field) => field.bits === 1).slice(0, 64);
  const values = fields.filter((field) => field.bits > 1).slice(0, 16);
  return (
    <>
      <p>{d.sel ? <>Report {row.n} <button type="button" className="hp-link" onClick={() => { d.sel = null; family.bump(); }}>Follow the latest</button></> : "Latest report"}</p>
      {buttons.length > 0 && (
        <div className="hp-dec__grid">
          {buttons.map((field, index) => <span key={index} title={fieldName(field)} className={fieldValue(field, row.b, d.numbered) ? "hp-lit" : ""}>{field.page === 9 ? field.usage : index + 1}</span>)}
        </div>
      )}
      {values.length > 0 && (
        <div>
          {values.map((field, index) => {
            const value = fieldValue(field, row.b, d.numbered) ?? 0;
            const range = Math.max(1, field.max - field.min);
            const centred = field.min < 0;
            const share = centred ? value / Math.max(1, Math.max(Math.abs(field.min), Math.abs(field.max))) : (value - field.min) / range;
            return (
              <div key={index} className="hp-axis hp-num">
                <span>{fieldName(field)}</span>
                <span className={`hp-axis__rail ${centred ? "hp-axis__rail--mid" : ""}`}>
                  <i style={centred ? { left: `${share < 0 ? 50 + share * 50 : 50}%`, width: `${Math.min(50, Math.abs(share) * 50)}%` } : { left: 0, width: `${Math.max(0, Math.min(100, share * 100))}%` }} />
                </span>
                <b>{value}</b>
              </div>
            );
          })}
        </div>
      )}
      {buttons.length === 0 && values.length === 0 && (
        <>
          <p className="hp-soft">{d.desc ? "The report descriptor names no values for this report. Its bytes:" : "The report descriptor was not read. The bytes of the report:"}</p>
          <HexDump bytes={row.b} />
        </>
      )}
    </>
  );
}

export function HidView({ family }: { family: Family }) {
  useFamily(family);
  const ui = useUi();
  const d = family.data;
  const o = family.opts;
  const session = d.session as Session | null;
  const open = family.isOpen && !!session;
  const rows = (d.held ?? d.rows) as Row[];
  const set = (key: string) => (value: string) => { o[key] = value; family.bump(); };
  const sendBytes = (): Uint8Array | null => {
    const bytes = parseHex(o.send);
    if (!bytes) family.refuseHere("The bytes to send are not hex. Write them like 00 01 ff.");
    return bytes;
  };
  const reportId = (): number | null => {
    const id = parseNumber(o.feat);
    if (id === null || id > 255) { family.refuseHere("The report id is a number from 0 to 255."); return null; }
    return id;
  };
  return (
    <div className="hp-split hardware-playground-hid" style={{ gridTemplateColumns: "minmax(0,1fr) 312px" }}>
      <div className="hp-col">
        <div className="hp-bar">
          <button type="button" className="hp-btn" onClick={() => { d.held = d.held ? null : [...d.rows]; family.bump(); }}>
            <Icon name={d.held ? "play" : "pause"} size={14} />{d.held ? "Go on" : "Pause"}
          </button>
          <span className="hp-soft hp-num">{d.n} reports, {d.drop} dropped</span>
          <span className="hp-grow" />
          <button type="button" className="hp-link" disabled={!d.desc} onClick={() => ui.show({ title: `Report descriptor, ${d.desc.length} bytes`, body: <HexDump bytes={d.desc} /> })}>Report descriptor</button>
        </div>
        <div className="hp-grow hp-scroll" style={{ overflow: "auto" }}>
          <table className="hp-tbl hp-num">
            <thead><tr><th>Report</th><th>Since open</th><th>Bytes (changed ones are lit)</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.n}
                  tabIndex={0}
                  aria-selected={row.n === d.sel}
                  data-rp-id={`report:${row.n}`}
                  data-rp-type="rightplace.hardware-playground.hid-report"
                  data-rp-label={`Report ${row.n}`}
                  onClick={() => { d.sel = row.n; family.bump(); }}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); d.sel = row.n; family.bump(); } }}
                >
                  <td>{row.n}</td>
                  <td>{(row.t / 1000).toFixed(3)} s</td>
                  <td>{Array.from(row.b, (byte, index) => <span key={index} className={`hp-byte ${row.hot[index] ? "hp-byte--hot" : ""}`}>{hex2(byte)}</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <aside className="hp-side">
        <div className="hp-dec"><Decoded family={family} /></div>
        <div className="hp-send">
          <div style={{ justifySelf: "start" }}><Seg label="Kind of report" value={o.tab} options={["Output report", "Feature report"]} onPick={set("tab")} /></div>
          {o.tab === "Output report" ? (
            <>
              <Field label="Bytes as hex; the first is the report id (00 for none)" value={o.send} onChange={set("send")} />
              <div className="hp-send__row">
                <button
                  type="button"
                  className="hp-btn"
                  disabled={!open}
                  onClick={() => {
                    const bytes = sendBytes();
                    if (!bytes || !session) return;
                    session.write(bytes).then(
                      (written) => { log(family, `Sent output report, ${written} bytes: ${Array.from(bytes, hex2).join(" ")}`); ui.toast(`${written} bytes sent`); },
                      (error) => family.fail(error, "The output report was not sent."),
                    );
                  }}
                >
                  Send report
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="hp-send__row">
                <Field label="Report id" value={o.feat} onChange={set("feat")} width={74} />
                <Field label="Bytes to send, after the id" value={o.send} onChange={set("send")} />
              </div>
              <div className="hp-send__row">
                <button
                  type="button"
                  className="hp-btn"
                  disabled={!open}
                  onClick={() => {
                    const id = reportId();
                    if (id === null || !session) return;
                    session.getFeatureReport(id).then(
                      (bytes) => { d.feat = bytes; log(family, `Read feature report ${id}: ${Array.from(bytes, hex2).join(" ")}`); family.bump(); },
                      (error) => family.fail(error, "The feature report was not read."),
                    );
                  }}
                >
                  Read
                </button>
                <button
                  type="button"
                  className="hp-btn"
                  disabled={!open}
                  onClick={() => {
                    const id = reportId();
                    const bytes = sendBytes();
                    if (id === null || !bytes || !session) return;
                    const whole = Uint8Array.from([id, ...bytes]);
                    session.sendFeatureReport(whole).then(
                      () => { log(family, `Sent feature report ${id}: ${Array.from(bytes, hex2).join(" ")}`); ui.toast("Feature report sent"); },
                      (error) => family.fail(error, "The feature report was not sent."),
                    );
                  }}
                >
                  Send
                </button>
              </div>
              {d.feat && <HexDump bytes={d.feat} />}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
