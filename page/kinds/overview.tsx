// Overview: one row per approval, each with the same wire of three steps, what is arriving and the
// one next step.

import { useEffect, useState } from "react";
import { FAM, FAMS, isNet, quote, useSteps, type Fam, type Family, type Level } from "../lib/core";
import { Icon } from "../lib/icons";
import { useUi } from "../lib/parts";

const STEP = ["Turned on in Settings", "Approved for this page", "Open"];
const SAID: Record<Level, string> = { done: "yes", live: "yes", next: "next step", todo: "not yet", unknown: "RightPlace does not tell the page", broken: "stopped here", busy: "opening" };

export function Overview({ families }: { families: Record<Fam, Family> }) {
  const ui = useUi();
  useSteps(families);
  // What arrives changes many times a second: the Overview reads it twice a second.
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(timer); }, []);

  const phases = FAMS.map((fam) => families[fam].phase);
  const open = phases.filter((phase) => phase === "open").length;
  const ready = phases.filter((phase) => phase === "approved" || phase === "ended" || phase === "refused").length;
  const none = phases.filter((phase) => phase === "none").length;
  const say = [open ? `${open} open` : "Nothing is open", ready ? `${ready} ready to open` : "", none ? `${none} not approved yet` : ""].filter(Boolean);

  return (
    <div className="hp-body hardware-playground-overview">
      <div className="hp-ov">
        <h1>{say.join(", ")}</h1>
        <div className="hp-ov__grid">
          <span className="hp-ov__head">Hardware</span>
          <span className="hp-ov__head hp-ov__steps"><span>Turned on</span><span>Approved</span><span>Open</span></span>
          <span className="hp-ov__head hp-ov__sig" style={{ paddingLeft: 14 }}>Arriving</span>
          <span className="hp-ov__head" />
          {FAMS.map((fam) => {
            const family = families[fam];
            const info = FAM[fam];
            const phase = family.phase;
            const net = isNet(fam);
            const dev = family.current;
            const sub = phase === "loading" ? "Reading" : phase === "missing" ? "Needs a newer RightPlace"
              : net ? (family.state.netApproved ? "This computer's local network" : "Not approved yet")
              : dev ? quote(fam, dev) : family.lastDev ? quote(fam, family.lastDev) : "None yet";
            const signal = phase === "open" ? family.driver.signal?.() : null;
            let button: [string, () => void] | null = null;
            if (phase === "open") button = ["Close", () => void family.close()];
            else if (phase === "none") button = [net ? "Approve…" : "Choose…", () => void family.choose()];
            else if (phase === "unplugged") button = ["Look again", () => void family.refresh()];
            else if (phase === "approved" || phase === "ended" || phase === "refused") button = net ? ["Set up…", () => ui.go("net")] : [phase === "approved" ? "Open" : "Open again", () => void family.open()];
            return (
              <div key={fam} className="hp-ov__row" data-rp-id={fam} data-rp-type="rightplace.hardware-playground.kind" data-rp-label={info.name}>
                <button type="button" className="hp-ov__cell hp-ov__name" onClick={() => ui.go(info.kind)}>
                  <Icon name={info.kind} size={18} />
                  <span><b>{info.short}</b><small>{sub}</small></span>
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
                <div className="hp-ov__cell hp-ov__do">{button && <button type="button" className="hp-btn" onClick={button[1]}>{button[0]}</button>}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
