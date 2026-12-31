// Game controller: a drawn controller that lights up, with the numbers at the side.

import type { AppletCtx } from "@rightplace/applet-sdk/v2";
import { quote, sdkOf, useFamily, type Dev, type Family } from "../lib/core";
import { Facts } from "../lib/parts";

const BUTTONS = ["south", "east", "north", "west", "leftBumper", "rightBumper", "leftTrigger", "rightTrigger", "select", "start", "mode", "leftStick", "rightStick", "dpadUp", "dpadDown", "dpadLeft", "dpadRight", "c", "z"] as const;
const AXES = ["leftX", "leftY", "rightX", "rightY", "leftZ", "rightZ"] as const;
interface State { seq: number; buttons: Record<string, number>; axes: Record<string, number> }
interface Session { onState(listener: (state: State) => void, onEnd?: (error: unknown) => void): () => void; close(): Promise<void> }
interface Client { request(): Promise<{ deviceKey: string } | null>; list(): Promise<Dev[]>; open(deviceKey: string): Promise<Session> }

const fresh = () => ({ state: null as State | null, n: 0, tl: [] as number[][], tr: [] as number[][] });

export function setupGamepad(ctx: AppletCtx, family: Family): void {
  const client = (): Client | undefined => sdkOf(ctx).hardware?.gamepad;
  family.data = fresh();
  family.driver = {
    available: () => !!client(),
    list: () => client()!.list(),
    request: async () => (await client()!.request())?.deviceKey ?? null,
    async start(dev) {
      const session = await client()!.open(dev!.deviceKey);
      const data = fresh();
      family.data = data;
      const stop = session.onState(
        (state) => {
          data.state = state;
          data.n = state.seq;
          const push = (trail: number[][], x: number, y: number) => { trail.push([x, y]); if (trail.length > 220) trail.shift(); };
          push(data.tl, 165 + (state.axes.leftX ?? 0) * 42, 165 - (state.axes.leftY ?? 0) * 42);
          push(data.tr, 395 + (state.axes.rightX ?? 0) * 42, 235 - (state.axes.rightY ?? 0) * 42);
          family.bump();
        },
        (error) => void family.sessionEnded(error),
      );
      return async () => { stop(); await session.close(); };
    },
    opened: (dev) => `Opened ${quote("gamepad", dev)}`,
    signal: () => {
      const state = family.data.state as State | null;
      const pressed = state ? BUTTONS.find((name) => (state.buttons[name] ?? 0) > 0.5) : undefined;
      return pressed ? [pressed, ""] : ["", "No button pressed"];
    },
  };
}

const FACE: Record<string, [number, number]> = { north: [475, 131], south: [475, 199], west: [441, 165], east: [509, 165] };
const DPAD: Record<string, [number, number, number, number]> = { dpadUp: [232, 192, 26, 27], dpadDown: [232, 245, 26, 27], dpadLeft: [205, 219, 27, 26], dpadRight: [258, 219, 27, 26] };

export function GamepadView({ family }: { family: Family }) {
  useFamily(family);
  const d = family.data;
  const state = d.state as State | null;
  const b = (name: string) => state?.buttons[name] ?? 0;
  const a = (name: string) => state?.axes[name] ?? 0;
  const key = (name: string) => `hp-pad__key ${b(name) > 0.5 && !/Trigger/.test(name) ? "hp-pad__key--lit" : ""}`;
  const path = (trail: number[][]) => (trail.length ? `M${trail.map((point) => point.map((v) => v.toFixed(1)).join(" ")).join("L")}` : "");
  return (
    <div className="hp-split hardware-playground-gamepad">
      <div className="hp-pad">
        <svg viewBox="20 6 600 376" role="img" aria-label="The controller as RightPlace reports it">
          <rect className={key("leftTrigger")} x="122" y="14" width="96" height="34" rx="12" />
          <rect className="hp-pad__fill" x="122" y="14" width={96 * b("leftTrigger")} height="34" rx="12" />
          <rect className={key("rightTrigger")} x="422" y="14" width="96" height="34" rx="12" />
          <rect className="hp-pad__fill" x="422" y="14" width={96 * b("rightTrigger")} height="34" rx="12" />
          <rect className={key("leftBumper")} x="112" y="56" width="124" height="24" rx="11" />
          <rect className={key("rightBumper")} x="404" y="56" width="124" height="24" rx="11" />
          <path className="hp-pad__body" d="M170 90C120 90 90 120 72 190 52 270 40 340 78 362c40 22 72-32 112-72h260c40 40 74 94 112 72 38-22 26-92 6-172C550 120 520 90 470 90z" />
          <circle className="hp-pad__well" cx="165" cy="165" r="44" />
          <path className="hp-pad__trail" d={path(d.tl)} />
          <circle className={key("leftStick")} cx={165 + a("leftX") * 20} cy={165 - a("leftY") * 20} r="26" />
          <circle className="hp-pad__well" cx="395" cy="235" r="44" />
          <path className="hp-pad__trail" d={path(d.tr)} />
          <circle className={key("rightStick")} cx={395 + a("rightX") * 20} cy={235 - a("rightY") * 20} r="26" />
          {Object.entries(DPAD).map(([name, r]) => <rect key={name} className={key(name)} x={r[0]} y={r[1]} width={r[2]} height={r[3]} rx="5" />)}
          {Object.entries(FACE).map(([name, c]) => <circle key={name} className={key(name)} cx={c[0]} cy={c[1]} r="18" />)}
          <text x="475" y="135">N</text><text x="475" y="203">S</text><text x="441" y="169">W</text><text x="509" y="169">E</text>
          <rect className={key("select")} x="262" y="152" width="34" height="16" rx="8" />
          <rect className={key("start")} x="344" y="152" width="34" height="16" rx="8" />
          <circle className={key("mode")} cx="320" cy="122" r="13" />
        </svg>
      </div>
      <aside className="hp-side">
        <div>
          {AXES.map((name) => {
            const v = a(name);
            return (
              <div key={name} className="hp-axis hp-num" data-rp-id={`axis:${name}`} data-rp-type="rightplace.hardware-playground.gamepad-axis" data-rp-label={name}>
                <span>{name}</span>
                <span className="hp-axis__rail hp-axis__rail--mid"><i style={{ left: `${v < 0 ? 50 + v * 50 : 50}%`, width: `${Math.abs(v) * 50}%` }} /></span>
                <b>{v.toFixed(2)}</b>
              </div>
            );
          })}
        </div>
        <div className="hp-keys" aria-label="Buttons">
          {BUTTONS.map((name) => {
            const v = b(name);
            return <span key={name} className={v > 0.02 ? "hp-lit" : ""}>{name}{v > 0.02 && v < 1 ? ` ${v.toFixed(2)}` : ""}</span>;
          })}
        </div>
        <Facts rows={[["Changes received", Number(d.n).toLocaleString("en")]]} />
        <button type="button" className="hp-btn" onClick={() => { d.tl.length = 0; d.tr.length = 0; family.bump(); }}>Clear stick traces</button>
        <p className="hp-soft">The traces show where a stick travels and where it rests.</p>
      </aside>
    </div>
  );
}
