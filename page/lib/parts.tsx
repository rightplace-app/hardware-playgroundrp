// The parts every kind shows: the wire of three steps, the one strip for refusals and errors, the
// stage before a device is open, the activity log, and the page's own menus and small windows.

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Art, CopyContextIcon, Icon } from "./icons";
import { FAM, clearLog, clock, endedWords, hex2, isNet, quote, refusalWords, span, useFamily, useLog, type Fam, type Family, type Kind, type Level } from "./core";

// ---- what the page gives its parts ----

export type MenuItem = { label: string; note?: string; checked?: boolean; run: () => void } | null;
export interface Ui {
  families: Record<Fam, Family>;
  go(kind: Kind): void;
  /** Opens Settings on the Hardware page, or says the way there. */
  settings(): void;
  toast(text: string): void;
  menu(anchor: HTMLElement, items: MenuItem[]): void;
  confirm(input: { title: string; text: string; button: string; run: () => void }): void;
  ask(input: { title: string; value: string; button: string; run: (value: string) => void }): void;
  show(input: { title: string; body: ReactNode }): void;
  closeWindow(): void;
  copy(text: string, said: string): void;
  /** Hands the activity of some families to an agent as an rpid. */
  copyContext(fams: Fam[], title: string): void;
}
export const UiContext = createContext<Ui | null>(null);
export const useUi = (): Ui => useContext(UiContext)!;

// ---- small controls ----

export function Pick({ label, value, options, onPick, disabled }: { label: string; value: string; options: string[]; onPick: (value: string) => void; disabled?: boolean }) {
  const ui = useUi();
  return (
    <div className="hp-field">
      <span>{label}</span>
      <button type="button" className="hp-pick" aria-label={label} disabled={disabled} onClick={(event) => ui.menu(event.currentTarget, options.map((option) => ({ label: option, checked: option === value, run: () => onPick(option) })))}>
        {value}<Icon name="down" size={14} />
      </button>
    </div>
  );
}

export function Field({ label, value, onChange, width, placeholder, hideLabel }: { label: string; value: string; onChange: (value: string) => void; width?: number; placeholder?: string; hideLabel?: boolean }) {
  const input = (
    <input className="hp-in" value={value} placeholder={placeholder} aria-label={label} onChange={(event) => onChange(event.target.value)} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
  );
  if (hideLabel) return input;
  return <label className="hp-field" style={width ? { width } : undefined}><span>{label}</span>{input}</label>;
}

export function Seg({ label, value, options, onPick }: { label: string; value: string; options: string[]; onPick: (value: string) => void }) {
  return (
    <div className="hp-seg" role="group" aria-label={label}>
      {options.map((option) => <button key={option} type="button" aria-pressed={option === value} onClick={() => onPick(option)}>{option}</button>)}
    </div>
  );
}

export function HexDump({ bytes }: { bytes: Uint8Array }) {
  const rows = [];
  for (let at = 0; at < bytes.length; at += 8) {
    const part = Array.from(bytes.subarray(at, at + 8));
    rows.push(
      <div key={at}>
        <span className="hp-hex__at">{at.toString(16).padStart(2, "0")}</span>
        <span style={{ minWidth: "21ch" }}>{part.map((byte, index) => <span key={index} className="hp-byte">{hex2(byte)}</span>)}</span>
        <span className="hp-soft">{part.map((byte) => (byte > 31 && byte < 127 ? String.fromCharCode(byte) : ".")).join("")}</span>
      </div>,
    );
  }
  return <div className="hp-hex hp-num">{rows}</div>;
}

export function Facts({ rows }: { rows: Array<[string, string]> }) {
  return <dl className="hp-facts hp-num">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}

// ---- the wire ----

function Node({ level, index }: { level: Level; index: number }) {
  return (
    <span className={`hp-node hp-node--${level}`}>
      {level === "done" ? <Icon name="check" size={13} /> : level === "live" || level === "busy" ? null : level === "broken" ? "!" : index + 1}
    </span>
  );
}

/** Counts the open time once a second without drawing the whole kind again. */
function Running({ family }: { family: Family }) {
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(timer); }, []);
  return <span className="hp-num">{span(family.ranSeconds())}</span>;
}

export function Wire({ family, extra }: { family: Family; extra?: () => MenuItem[] }) {
  useFamily(family);
  const ui = useUi();
  const fam = family.fam;
  const info = FAM[fam];
  const [l0, l1, l2] = family.levels;
  const phase = family.phase;
  const dev = family.current;
  const named = l1 === "done" && !isNet(fam) && dev;
  const label0 = l0 === "done" ? "Turned on" : l0 === "broken" ? "Turned off" : "Turn on in Settings";
  const label1 = l1 === "done" ? (named ? quote(fam, dev) : "Approved") : l1 === "broken" ? "Not approved" : "Approve";
  const label2 = l2 === "live" ? null : l2 === "busy" ? "Opening" : phase === "ended" ? "Ended" : phase === "refused" && l2 === "broken" ? "Did not open" : "Open";
  const line = (level: Level) => <i className={`hp-wire__line ${level === "live" ? "hp-wire__line--live" : level === "done" || level === "busy" ? "hp-wire__line--on" : ""}`} />;
  const again = isNet(fam) ? "Ask for approval again…" : `Choose another ${info.one}…`;
  return (
    <div className="hp-wire" role="group" aria-label={`Connection steps, ${info.name}`}>
      <span className={`hp-wire__step hp-wire__step--${l0}`}><Node level={l0} index={0} /><span className="hp-wire__label">{label0}</span></span>
      {line(l1)}
      <span className={`hp-wire__step hp-wire__step--${l1}`}>
        <Node level={l1} index={1} />
        {named ? (
          <button
            type="button"
            className="hp-wire__label"
            title="The name the device reports about itself"
            onClick={(event) => ui.menu(event.currentTarget, [
              ...family.approved.map((item) => ({ label: quote(fam, item), note: item.connected ? undefined : "not connected", checked: item.deviceKey === dev.deviceKey, run: () => family.pick(item.deviceKey) })),
              null,
              { label: again, run: () => void family.choose() },
            ])}
          >
            {label1}<Icon name="down" size={14} />
          </button>
        ) : <span className="hp-wire__label">{label1}</span>}
      </span>
      {line(l2)}
      <span className={`hp-wire__step hp-wire__step--${l2}`}><Node level={l2} index={2} /><span className="hp-wire__label">{label2 ?? <>Open <Running family={family} /></>}</span></span>
      <span className="hp-wire__end">
        {phase === "open" && <button type="button" className="hp-btn" onClick={() => void family.close()}>Close</button>}
        <button
          type="button"
          className="hp-tool"
          title="More"
          aria-label={`More for ${info.name}`}
          onClick={(event) => ui.menu(event.currentTarget, [
            { label: again, run: () => void family.choose() },
            { label: "Hardware settings", run: () => ui.settings() },
            ...(extra?.() ?? []),
          ])}
        >
          <Icon name="more" />
        </button>
      </span>
    </div>
  );
}

// ---- the one place for refusals and errors ----

export function Notice({ family }: { family: Family }) {
  useFamily(family);
  const ui = useUi();
  const [open, setOpen] = useState(false);
  const { ended, refused, err } = family.state;
  let text: string; let code: string; let raw: string; let button: ReactNode = null; let after = "";
  if (ended) {
    text = `${endedWords(family, ended.why)} It was open for ${Math.floor(ended.ran / 60)} min ${ended.ran % 60} s.`;
    code = "session_ended";
    raw = "session_ended";
    after = " The page then read its device list again to tell what happened.";
    button = ended.why === "gone"
      ? <button type="button" className="hp-btn" onClick={() => ui.settings()}>Open Hardware settings</button>
      : <button type="button" className="hp-btn" onClick={() => void family.open()}>{family.fam === "tcp" ? "Connect again" : "Open again"}</button>;
  } else if (refused) {
    const words = refusalWords(refused.code);
    text = words.text; code = refused.code; raw = refused.raw;
    if (words.remedy === "settings") button = <button type="button" className="hp-btn" onClick={() => ui.settings()}>Open Hardware settings</button>;
    if (words.remedy === "choose") button = <button type="button" className="hp-btn" onClick={() => void family.choose()}>Choose again</button>;
    if (words.remedy === "overview") button = <button type="button" className="hp-btn" onClick={() => ui.go("overview")}>Show what is open</button>;
  } else if (err) {
    text = err.text; code = err.code; raw = err.raw;
    button = <button type="button" className="hp-tool" title="Dismiss" aria-label="Dismiss" onClick={() => family.dismiss()}><Icon name="x" /></button>;
  } else return null;
  return (
    <div className="hp-notice" role="alert">
      <Icon name="warn" />
      <span className="hp-notice__text">{text}</span>
      <button type="button" className="hp-link" aria-expanded={open} onClick={() => setOpen(!open)}>Details</button>
      {button}
      {open && <p className="hp-notice__more">Code <b>{code}</b>. RightPlace answered: “{raw}”.{after}</p>}
    </div>
  );
}

// ---- before it is open: the instrument unlit and the one next step ----

export function Stage({ family, options, note }: { family: Family; options?: ReactNode; note?: string }) {
  useFamily(family);
  const ui = useUi();
  const fam = family.fam;
  const info = FAM[fam];
  const net = isNet(fam);
  const phase = family.phase;
  const dev = family.current;
  if (phase === "loading") {
    return <div className="hp-stage"><div className="hp-bones" role="status" aria-label="Reading what this page is approved for"><i style={{ width: "70%" }} /><i /><i style={{ width: "84%" }} /><i style={{ width: "46%" }} /></div></div>;
  }
  let title: string; let text = ""; let go: ReactNode = null; let opts: ReactNode = null;
  const code = family.state.refused?.code;
  if (phase === "missing") {
    title = "This RightPlace is too old for this";
    text = `Update RightPlace to use a ${info.one} from an Applet.`;
  } else if (phase === "none") {
    title = net ? "Not approved yet" : `No ${info.one} approved yet`;
    text = net ? "Turn it on in Settings first. Then approve it here." : "Turn it on in Settings first. Then choose it here and RightPlace asks you to allow it.";
    go = <>
      <button type="button" className="hp-link" onClick={() => ui.settings()}>Hardware settings</button>
      <button type="button" className="hp-btn hp-btn--main hp-btn--lg" onClick={() => void family.choose()}>{net ? "Approve…" : `Choose a ${info.one}…`}</button>
    </>;
  } else if (phase === "unplugged") {
    title = `The ${info.one} you approved is not connected`;
    text = fam === "drive" ? "Put it in, then look again." : "Plug it in or switch it on, then look again.";
    go = <button type="button" className="hp-btn hp-btn--main hp-btn--lg" onClick={() => void family.refresh()}>Look again</button>;
  } else if (phase === "opening") {
    title = fam === "tcp" ? `Connecting to ${family.opts.host}` : fam === "udp" ? "Binding the port" : `Opening ${quote(fam, dev)}`;
    text = fam === "camera" ? "The system may ask once whether RightPlace can use the camera." : "";
    go = <button type="button" className="hp-btn" onClick={() => void family.close()}>Cancel</button>;
  } else if (phase === "refused" && (code === "device_off" || code === "not_approved")) {
    title = "It cannot be opened";
  } else {
    title = net ? (fam === "tcp" ? "Connect to a machine" : "Open a port for datagrams") : phase === "refused" ? `Try ${quote(fam, dev)} again` : `${quote(fam, dev)} is ready`;
    text = phase === "refused" ? "" : note ?? "";
    opts = options;
    go = <button type="button" className="hp-btn hp-btn--main hp-btn--lg" onClick={() => void family.open()}>{info.open}</button>;
  }
  return (
    <div className="hp-stage">
      <div className="hp-stage__art">{net ? null : <Art kind={info.kind} />}</div>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {opts && <div className="hp-stage__opts">{opts}</div>}
      {go && <div className="hp-stage__go">{go}</div>}
    </div>
  );
}

/** The frame of one family: wire, strip, then the open device or the stage. */
export function FamilyFrame({ family, view, options, note, extra }: { family: Family; view: () => ReactNode; options?: ReactNode; note?: string; extra?: () => MenuItem[] }) {
  useFamily(family);
  const lit = family.isOpen || family.state.ended !== null;
  return (
    <>
      <Wire family={family} extra={extra} />
      <Notice family={family} />
      <div className={`hp-body ${family.state.ended ? "hp-frozen" : ""}`}>{lit ? view() : <Stage family={family} options={options} note={note} />}</div>
    </>
  );
}

// ---- the activity log ----

export function Activity({ fams, title, tagged }: { fams: Fam[]; title: string; tagged: boolean }) {
  const ui = useUi();
  const rows = useLog(fams);
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [rows.length, open]);
  const last = rows[rows.length - 1];
  const text = () => rows.map((row) => `${clock(row.t)} ${FAM[row.fam].name}: ${row.text}`).join("\n");
  return (
    <div className="hp-act">
      <div className="hp-act__bar">
        <button type="button" className="hp-act__open" aria-expanded={open} onClick={() => setOpen(!open)}>
          <Icon name={open ? "down" : "up"} size={14} /><span>Activity</span><span className="hp-act__last">{!open && last ? last.text : ""}</span>
        </button>
        <button type="button" className="hp-tool" title="Copy the activity" aria-label="Copy the activity" onClick={() => ui.copy(text(), "Activity copied")}><Icon name="copy" /></button>
        <button type="button" className="hp-tool" title="Copy context" aria-label="Copy context" onClick={() => ui.copyContext(fams, title)}><CopyContextIcon /></button>
        <button type="button" className="hp-tool" title="Clear" aria-label="Clear the activity" onClick={() => clearLog(fams)}><Icon name="trash" /></button>
      </div>
      {open && (
        <div className="hp-act__list" ref={list} role="log">
          {rows.length === 0 && <p className="hp-soft">Nothing has happened yet.</p>}
          {rows.map((row, index) => (
            <div key={index} className={`hp-act__row ${row.err ? "hp-act__row--err" : ""}`}>
              <time className="hp-num">{clock(row.t)}</time>
              <span>{tagged && <span className="hp-soft">{FAM[row.fam].short} </span>}{row.text}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- the page's own menu and small windows ----

export function Menu({ anchor, items, onClose }: { anchor: HTMLElement; items: MenuItem[]; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const at = anchor.getBoundingClientRect();
    const height = el.offsetHeight;
    const width = el.offsetWidth;
    el.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - width - 8))}px`;
    el.style.top = `${at.bottom + height + 8 > window.innerHeight ? Math.max(8, at.top - height - 4) : at.bottom + 4}px`;
    el.querySelector("button")?.focus();
  }, [anchor, items]);
  useEffect(() => {
    const down = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) onClose(); };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const buttons = Array.from(box.current?.querySelectorAll("button") ?? []);
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        buttons[(at + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
      }
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", down, true); document.removeEventListener("keydown", key); };
  }, [onClose]);
  return (
    <div className="hp-menu" role="menu" ref={box}>
      {items.map((item, index) => item === null ? <hr key={index} /> : (
        <button key={index} type="button" role="menuitem" onClick={() => { onClose(); item.run(); }}>
          <span>{item.label}{item.note ? <small> {item.note}</small> : null}</span>
          {item.checked ? <Icon name="check" size={14} /> : null}
        </button>
      ))}
    </div>
  );
}

export type WindowSpec =
  | { type: "confirm"; title: string; text: string; button: string; run: () => void }
  | { type: "ask"; title: string; value: string; button: string; run: (value: string) => void }
  | { type: "show"; title: string; body: ReactNode };

export function Window({ spec, onClose }: { spec: WindowSpec; onClose: () => void }) {
  const [value, setValue] = useState(spec.type === "ask" ? spec.value : "");
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);
  if (spec.type === "confirm") {
    return (
      <div className="hp-shade">
        <section className="hp-win hp-win--small" role="alertdialog" aria-label={spec.title}>
          <h2 style={{ marginBottom: 6 }}>{spec.title}</h2>
          <p className="hp-soft">{spec.text}</p>
          <div className="hp-two">
            <button type="button" className="hp-btn" autoFocus onClick={onClose}>Cancel</button>
            <button type="button" className="hp-btn hp-btn--danger" onClick={() => { onClose(); spec.run(); }}>{spec.button}</button>
          </div>
        </section>
      </div>
    );
  }
  if (spec.type === "ask") {
    return (
      <div className="hp-shade">
        <form className="hp-win hp-win--small" aria-label={spec.title} onSubmit={(event) => { event.preventDefault(); const text = value.trim(); if (!text) return; onClose(); spec.run(text); }}>
          <h2 style={{ marginBottom: 12 }}>{spec.title}</h2>
          <input className="hp-in" autoFocus value={value} aria-label={spec.title} onChange={(event) => setValue(event.target.value)} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
          <div className="hp-two">
            <button type="button" className="hp-btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="hp-btn hp-btn--main">{spec.button}</button>
          </div>
        </form>
      </div>
    );
  }
  return (
    <div className="hp-shade" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="hp-win" role="dialog" aria-label={spec.title}>
        <header><h2>{spec.title}</h2><button type="button" className="hp-tool" aria-label="Close" title="Close" onClick={onClose}><Icon name="x" /></button></header>
        <div className="hp-win__in">{spec.body}</div>
      </section>
    </div>
  );
}
