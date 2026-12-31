// Game controller panel of Hardware Playground: tries ctx.sdk.hardware.gamepad against a real device.
// Every step and every refusal is shown as text, so a run can be read from a screenshot.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";


// The surface as Core's SDK declares it (apps/rightplace-applet-sdk/src/v2/hardware.ts). Kept here
// so the page also builds against a kit that predates it; the page then says the surface is missing.
interface PadDevice { deviceKey: string; connected: boolean; label: string | null }
interface PadState { seq: number; tMs: number; buttons: Record<string, number>; axes: Record<string, number> }
interface PadSession {
  sessionId: string;
  onState(listener: (state: PadState) => void, onEnd?: (error: unknown) => void): () => void;
  close(): Promise<void>;
}
interface PadClient {
  request(): Promise<{ deviceKey: string } | null>;
  list(): Promise<PadDevice[]>;
  open(deviceKey: string): Promise<PadSession>;
}

function gamepadOf(ctx: AppletCtx): PadClient | null {
  return (ctx.sdk as unknown as { hardware?: { gamepad?: PadClient } }).hardware?.gamepad ?? null;
}

export function GamepadPanel({ ctx }: { ctx: AppletCtx }) {
  const gamepad = gamepadOf(ctx);
  const [devices, setDevices] = useState<PadDevice[]>([]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("Not started");
  const [state, setState] = useState<PadState | null>(null);
  const [changes, setChanges] = useState(0);
  const sessionRef = useRef<PadSession | null>(null);

  const refresh = useCallback(async () => {
    if (!gamepad) return;
    try {
      setDevices(await gamepad.list());
    } catch (e) {
      setStatus(`list failed: ${String(e)}`);
    }
  }, [gamepad]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => () => { void sessionRef.current?.close(); }, []);

  const choose = async () => {
    if (!gamepad) return;
    try {
      const picked = await gamepad.request();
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

  const start = async (deviceKey: string) => {
    if (!gamepad) return;
    await stop();
    setStatus("Opening");
    try {
      const session = await gamepad.open(deviceKey);
      sessionRef.current = session;
      setOpen(true);
      setChanges(0);
      setStatus("Open: press buttons and move the sticks");
      session.onState(
        (next) => {
          if (sessionRef.current !== session) return;
          setState(next);
          setChanges((count) => count + 1);
        },
        (error) => {
          if (sessionRef.current !== session) return;
          sessionRef.current = null;
          setOpen(false);
          setStatus(`Ended: ${String(error)}`);
        },
      );
    } catch (e) {
      setStatus(`open failed: ${String(e)}`);
    }
  };

  if (!gamepad) {
    return (
      <div className="hardware-playground-gamepad hardware-playground-gamepad--missing" style={{ padding: 16 }}>
        <h2>Game controller</h2>
        <p className="hardware-playground-gamepad__missing" style={{ color: "red" }}>ctx.sdk.hardware.gamepad is missing: this RightPlace predates the hardware SDK.</p>
      </div>
    );
  }

  const pressed = state ? Object.entries(state.buttons).filter(([, value]) => value > 0.5).map(([name]) => name) : [];

  return (
    <div className="hardware-playground-gamepad" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <h2>Game controller</h2>
      <p className="hardware-playground-gamepad__status" data-rp-id="status" data-rp-type="rightplace.hardware-playground.gamepad-status" data-rp-label={status}>
        {status}
      </p>
      <div className="hardware-playground-gamepad__actions" style={{ display: "flex", gap: 8 }}>
        <button className="hardware-playground-gamepad__choose" onClick={() => void choose()}>Choose a controller</button>
        <button className="hardware-playground-gamepad__refresh" onClick={() => void refresh()}>Refresh list</button>
        {open && <button className="hardware-playground-gamepad__stop" onClick={() => void stop()}>Stop</button>}
      </div>
      <ul className="hardware-playground-gamepad__devices" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {devices.length === 0 && <li className="hardware-playground-gamepad__none" style={{ opacity: 0.7 }}>No approved controller yet.</li>}
        {devices.map((device) => (
          <li
            key={device.deviceKey}
            className="hardware-playground-gamepad__device"
            data-rp-id={device.deviceKey}
            data-rp-type="rightplace.hardware-playground.gamepad-controller"
            data-rp-label={device.label ?? device.deviceKey}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}
          >
            <span>{device.label ? `Reports itself as “${device.label}”` : "Not connected"}</span>
            <button className="hardware-playground-gamepad__start" disabled={!device.connected} onClick={() => void start(device.deviceKey)}>Start</button>
          </li>
        ))}
      </ul>
      <p className="hardware-playground-gamepad__changes" style={{ opacity: 0.7 }}>{`changes received ${changes} · state ${state?.seq ?? 0}`}</p>
      <p className="hardware-playground-gamepad__pressed">{`Pressed: ${pressed.length ? pressed.join(", ") : "none"}`}</p>
      {state && (
        <div className="hardware-playground-gamepad__values" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 4 }}>
          {Object.entries(state.axes).map(([name, value]) => (
            <span key={name} className="hardware-playground-gamepad__axis" data-rp-id={`axis:${name}`} data-rp-type="rightplace.hardware-playground.gamepad-axis" data-rp-label={name}>
              {`${name} ${value.toFixed(2)}`}
            </span>
          ))}
          {Object.entries(state.buttons).map(([name, value]) => (
            <span
              key={name}
              className="hardware-playground-gamepad__button"
              data-rp-id={`button:${name}`}
              data-rp-type="rightplace.hardware-playground.gamepad-button"
              data-rp-label={name}
              style={{ fontWeight: value > 0.5 ? 700 : 400 }}
            >
              {`${name} ${value.toFixed(2)}`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
