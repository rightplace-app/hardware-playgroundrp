// Overview: the devices the person added, each with the same wire of three steps, what is arriving
// and the one next step. Nothing is listed that was not added.

import { useEffect, useState } from "react";
import { FAM, isNet, type Family, type Level } from "../lib/core";
import { Icon } from "../lib/icons";
import { useUi } from "../lib/parts";
import { useRoster, type Roster } from "../lib/roster";

const STEP = ["Turned on in Settings", "Approved for this page", "Open"];
const SAID: Record<Level, string> = { done: "yes", live: "yes", next: "next step", todo: "not yet", unknown: "RightPlace does not tell the page", broken: "stopped here", busy: "opening" };

function Row({ family }: { family: Family }) {
  const ui = useUi();
  const info = FAM[family.fam];
  const phase = family.phase;
  const net = isNet(family.fam);
  const about = phase === "loading" ? "reading" : phase === "missing" ? "needs a newer RightPlace"
    : phase === "none" ? "not allowed now" : phase === "unplugged" ? "not connected" : "";
  const kind = net ? "Local network" : info.short;
  const sub = about ? `${kind}, ${about}` : kind;
  const signal = phase === "open" ? family.driver.signal?.() : null;
  let button: [string, () => void] | null = null;
  if (phase === "open") button = ["Close", () => void family.close()];
  else if (phase === "opening") button = ["Cancel", () => void family.close()];
  else if (phase === "none") button = ["Approve…", () => void family.choose()];
  else if (phase === "unplugged") button = ["Look again", () => void family.refresh()];
  else if (phase === "approved" || phase === "ended" || phase === "refused") {
    if (family.fam === "tcp" && !(family.opts.host && family.opts.port)) button = ["Set up…", () => ui.go(family.id)];
    else button = [family.fam === "tcp" ? "Connect" : phase === "approved" ? "Open" : "Open again", () => void family.open()];
  }
  return (
    <div className="hp-ov__row" data-rp-id={family.id} data-rp-type="rightplace.hardware-playground.device" data-rp-label={family.name}>
      <button type="button" className="hp-ov__cell hp-ov__name" aria-label={`${family.name}, ${sub}`} title={net ? undefined : "The name the device reports about itself"} onClick={() => ui.go(family.id)}>
        <Icon name={info.kind} size={18} />
        <span><b>{family.name}</b><small>{sub}</small></span>
      </button>
      <div className="hp-ov__cell">
        <div className="hp-ov__wire">
          {family.levels.map((level, index) => (
            <div key={index} className={level === "live" ? "hp-live" : level === "done" || level === "busy" ? "hp-on" : ""} title={`${STEP[index]}: ${SAID[level]}`}>
              <span className={`hp-node hp-node--${level}`}>{level === "done" ? <Icon name="check" size={13} /> : level === "live" || level === "busy" ? null : level === "broken" ? "!" : index + 1}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="hp-ov__cell hp-ov__sig">
        <span>{signal ? <><b className="hp-num">{signal[0]}</b>{signal[1]}</> : phase === "ended" ? "Ended" : phase === "refused" ? "Did not open" : ""}</span>
      </div>
      <div className="hp-ov__cell hp-ov__do">
        {button && <button type="button" className="hp-btn" onClick={button[1]}>{button[0]}</button>}
        <button
          type="button"
          className="hp-tool"
          title="More"
          aria-label={`More for ${family.name}`}
          onClick={(event) => ui.menu(event.currentTarget, [
            { label: "Show", run: () => ui.go(family.id) },
            { label: "Hardware settings", run: () => ui.settings() },
            null,
            { label: "Remove from the Overview", run: () => ui.remove(family) },
          ])}
        >
          <Icon name="more" />
        </button>
      </div>
    </div>
  );
}

export function Overview({ roster }: { roster: Roster }) {
  const ui = useUi();
  useRoster(roster);
  // What arrives changes many times a second: the Overview reads it twice a second.
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(timer); }, []);

  if (roster.loading) {
    return <div className="hp-body hardware-playground-overview"><div className="hp-ov"><div className="hp-bones" role="status" aria-label="Reading the devices you added"><i style={{ width: "40%" }} /><i /><i /><i /></div></div></div>;
  }
  if (roster.failed) {
    return (
      <div className="hp-body hardware-playground-overview">
        <div className="hp-stage" role="alert">
          <h2>The devices you added could not be read</h2>
          <p>RightPlace answered: “{roster.failed}”. The saved list was not changed.</p>
          <div className="hp-stage__go"><button type="button" className="hp-btn hp-btn--main hp-btn--lg" onClick={() => void roster.load()}>Read it again</button></div>
        </div>
      </div>
    );
  }
  if (!roster.items.length) {
    return (
      <div className="hp-body hardware-playground-overview">
        <div className="hp-stage hardware-playground-overview__empty">
          <h2>Add the first device</h2>
          <p>Choose a kind, such as a camera or a game controller, then the one you want to try.</p>
          <div className="hp-stage__go"><button type="button" className="hp-btn hp-btn--main hp-btn--lg" onClick={() => ui.add()}><Icon name="plus" />Add a device</button></div>
        </div>
      </div>
    );
  }
  const count = roster.items.length;
  const open = roster.items.filter((item) => item.isOpen).length;
  return (
    <div className="hp-body hardware-playground-overview">
      <div className="hp-ov">
        <header className="hp-ov__top">
          <h1>{count} {count === 1 ? "device" : "devices"}, {open ? `${open} open` : "none open"}</h1>
          <button type="button" className="hp-btn hp-btn--main hardware-playground-overview__add" onClick={() => ui.add()}><Icon name="plus" />Add a device</button>
        </header>
        {!roster.keeps && <p className="hp-soft">This RightPlace does not keep the list after the page closes.</p>}
        <div className="hp-ov__grid">
          <span className="hp-ov__head">Device</span>
          <span className="hp-ov__head hp-ov__steps"><span>Turned on</span><span>Approved</span><span>Open</span></span>
          <span className="hp-ov__head hp-ov__sig">Arriving</span>
          <span className="hp-ov__head" />
          {roster.items.map((family) => <Row key={family.id} family={family} />)}
        </div>
      </div>
    </div>
  );
}
