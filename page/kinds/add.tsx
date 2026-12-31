// The window that adds a device: first the kind, then one device of that kind.
//
// RightPlace tells a page only about devices it is already approved for. Those are listed here; any
// other one is chosen in RightPlace's own card, which lists what is turned on and asks for approval.

import { useEffect, useRef, useState } from "react";
import { FAM, FAMS, codeOf, isNet, quote, rawOf, type Dev, type Fam, type Family } from "../lib/core";
import { Icon } from "../lib/icons";
import { useUi } from "../lib/parts";
import type { Roster } from "../lib/roster";

const a = (words: string) => `${/^(HID|[aeiou])/i.test(words) ? "an" : "a"} ${words}`;
const ids = (dev: Dev) => {
  const hex = (value: unknown) => (typeof value === "number" ? value.toString(16).padStart(4, "0") : "");
  const vendor = hex(dev.facts?.vendorId); const product = hex(dev.facts?.productId);
  const path = dev.facts?.path;
  return [typeof path === "string" && dev.label ? path : "", vendor && product ? `${vendor}:${product}` : ""].filter(Boolean).join(", ");
};

export function AddWindow({ roster, onDone, onClose }: { roster: Roster; onDone: (family: Family, added: boolean) => void; onClose: () => void }) {
  const ui = useUi();
  const [fam, setFam] = useState<Fam | null>(null);
  const [devices, setDevices] = useState<Dev[] | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<{ text: string; raw: string } | null>(null);
  const probes = useRef(new Map<Fam, Family>()).current;
  const probe = (kind: Fam) => { let one = probes.get(kind); if (!one) { one = roster.probe(kind); probes.set(kind, one); } return one; };
  // An answer that comes after the window was closed, or for another kind, changes nothing.
  const turn = useRef(0);
  useEffect(() => () => { turn.current += 1; }, []);
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onClose]);

  const done = (kind: Fam, dev: Dev | null) => { const { family, added } = roster.add(kind, dev); onDone(family, added); };
  const ask = async (kind: Fam, mine: number) => {
    setAsking(true); setError(null);
    try {
      const picked = await probe(kind).driver.request();
      if (mine !== turn.current) return;
      if (picked === true) { done(kind, null); return; }
      if (picked !== null) {
        const list = await probe(kind).driver.list();
        if (mine !== turn.current) return;
        done(kind, list.find((dev) => dev.deviceKey === picked) ?? { deviceKey: picked, connected: true, label: null, facts: null });
        return;
      }
    } catch (problem) {
      if (mine === turn.current) setError({ text: `RightPlace could not ask for the approval (${codeOf(problem)}).`, raw: rawOf(problem) });
    }
    if (mine === turn.current) setAsking(false);
  };
  const choose = async (kind: Fam) => {
    const mine = (turn.current += 1);
    setFam(kind); setDevices(null); setError(null); setAsking(false);
    try {
      const driver = probe(kind).driver;
      if (isNet(kind)) {
        const approved = (await driver.approved?.()) ?? false;
        if (mine !== turn.current) return;
        if (approved) { done(kind, null); return; }
        setDevices([]);
        await ask(kind, mine);
        return;
      }
      const list = await driver.list();
      if (mine !== turn.current) return;
      setDevices(list);
      // Nothing to pick from here: RightPlace's card is the next step.
      if (!list.length) await ask(kind, mine);
    } catch (problem) {
      if (mine !== turn.current) return;
      setDevices([]);
      setError({ text: `The devices could not be read (${codeOf(problem)}).`, raw: rawOf(problem) });
    }
  };
  const back = () => { turn.current += 1; setFam(null); setAsking(false); setError(null); };

  const net = fam !== null && isNet(fam);
  return (
    <div className="hp-shade" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="hp-win hardware-playground-add-device" role="dialog" aria-modal="true" aria-label={fam ? `Add ${a(FAM[fam].one)}` : "Add a device"}>
        <header>
          {fam && <button type="button" className="hp-tool" aria-label="Back to the kinds" title="Back to the kinds" onClick={back}><Icon name="left" /></button>}
          <h2>{fam ? `Add ${a(FAM[fam].one)}` : "What do you want to add?"}</h2>
          <button type="button" className="hp-tool" aria-label="Close" title="Close" onClick={onClose}><Icon name="x" /></button>
        </header>
        {!fam ? (
          <div className="hp-pickers">
            {FAMS.map((kind, index) => {
              const there = probe(kind).driver.available();
              return (
                <button key={kind} type="button" className="hp-picker" autoFocus={index === 0} disabled={!there} data-kind={kind} onClick={() => void choose(kind)}>
                  <Icon name={FAM[kind].kind} size={18} />
                  <span><b>{FAM[kind].short}</b>{!there && <small>Needs a newer RightPlace</small>}</span>
                  <Icon name="right" size={14} />
                </button>
              );
            })}
          </div>
        ) : (
          <>
            {devices === null && <div className="hp-win__in"><div className="hp-bones" role="status" aria-label="Reading the devices"><i style={{ width: "70%" }} /><i style={{ width: "84%" }} /></div></div>}
            {!!devices?.length && (
              <div className="hp-pickers">
                {devices.map((dev) => {
                  const known = roster.find(fam, dev.deviceKey);
                  const notes = [ids(dev), dev.connected ? "" : "not connected", known ? "already in the Overview" : ""].filter(Boolean).join(", ");
                  return (
                    <button key={dev.deviceKey} type="button" className="hp-picker" disabled={!!known} data-rp-id={dev.deviceKey} data-rp-type={`hardware.${fam}`} data-rp-label={quote(fam, dev)} onClick={() => done(fam, dev)}>
                      <Icon name={FAM[fam].kind} size={18} />
                      <span><b>{quote(fam, dev)}</b>{notes && <small>{notes}</small>}</span>
                      {!known && <Icon name="plus" size={15} />}
                    </button>
                  );
                })}
              </div>
            )}
            {devices !== null && (
              <div className="hp-win__in hp-win__foot">
                {error && <p role="alert" title={error.raw}>{error.text}</p>}
                <p className="hp-soft">{net
                  ? "RightPlace asks you to allow this page on the local network. Turn it on in Hardware settings first."
                  : `RightPlace shows each ${FAM[fam].one} that is connected and turned on in Hardware settings, and asks you to allow the one you pick.`}</p>
                <div className="hp-win__go">
                  <button type="button" className="hp-link" onClick={() => ui.settings()}>Hardware settings</button>
                  <button type="button" className={`hp-btn ${devices.length ? "" : "hp-btn--main"}`} disabled={asking} onClick={() => void ask(fam, turn.current)}>
                    {asking ? "Waiting for your answer" : net ? "Approve…" : devices.length ? `Another ${FAM[fam].one}…` : `Choose ${a(FAM[fam].one)}…`}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
