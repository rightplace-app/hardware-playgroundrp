// Camera panel of Hardware Playground: tries ctx.sdk.hardware.camera against a real device.
// Every step and every refusal is shown as text, so a run can be read from a screenshot.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";


// The surface as Core's SDK declares it (apps/rightplace-applet-sdk/src/v2/hardware.ts). Kept here
// so the page also builds against a kit that predates it; the page then says the surface is missing.
interface CameraDevice { deviceKey: string; connected: boolean; label: string | null }
interface CameraFrame { seq: number; tNs: number; width: number; height: number; dataBase64: string }
interface CameraSession {
  sessionId: string;
  device: { width: number; height: number; fps: number };
  onFrame(listener: (frame: CameraFrame, dropped: number) => void, onEnd?: (error: unknown) => void): () => void;
  close(): Promise<void>;
}
interface CameraClient {
  request(): Promise<{ deviceKey: string } | null>;
  list(): Promise<CameraDevice[]>;
  open(deviceKey: string, options?: { width?: number; height?: number; maxFps?: number }): Promise<CameraSession>;
}

function cameraOf(ctx: AppletCtx): CameraClient | null {
  return (ctx.sdk as unknown as { hardware?: { camera?: CameraClient } }).hardware?.camera ?? null;
}

export function CameraPanel({ ctx }: { ctx: AppletCtx }) {
  const camera = cameraOf(ctx);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [session, setSession] = useState<CameraSession | null>(null);
  const [status, setStatus] = useState("Not started");
  const [stats, setStats] = useState({ frames: 0, dropped: 0, fps: 0, width: 0, height: 0 });
  const imgRef = useRef<HTMLImageElement | null>(null);
  const sessionRef = useRef<CameraSession | null>(null);

  const refresh = useCallback(async () => {
    if (!camera) return;
    try {
      setDevices(await camera.list());
    } catch (e) {
      setStatus(`list failed: ${String(e)}`);
    }
  }, [camera]);
  useEffect(() => { void refresh(); }, [refresh]);
  // The camera stops when the page goes away.
  useEffect(() => () => { void sessionRef.current?.close(); }, []);

  const choose = async () => {
    if (!camera) return;
    try {
      const picked = await camera.request();
      setStatus(picked ? "Approved in the chooser" : "The chooser was closed without a choice");
      await refresh();
    } catch (e) {
      setStatus(`request failed: ${String(e)}`);
    }
  };

  const stop = async () => {
    const open = sessionRef.current;
    sessionRef.current = null;
    setSession(null);
    if (open) await open.close().catch(() => undefined);
    setStatus("Stopped");
  };

  const start = async (deviceKey: string) => {
    if (!camera) return;
    await stop();
    setStatus("Opening");
    try {
      const opened = await camera.open(deviceKey, { width: 1280, height: 720, maxFps: 30 });
      sessionRef.current = opened;
      setSession(opened);
      setStatus(`Open: the camera accepted ${opened.device.width} x ${opened.device.height} at ${opened.device.fps}`);
      let frames = 0;
      let dropped = 0;
      let windowStart = performance.now();
      let windowFrames = 0;
      opened.onFrame(
        (frame, missed) => {
          if (sessionRef.current !== opened) return;
          if (imgRef.current) imgRef.current.src = `data:image/jpeg;base64,${frame.dataBase64}`;
          frames += 1;
          dropped += missed;
          windowFrames += 1;
          const now = performance.now();
          if (now - windowStart >= 1000) {
            setStats({ frames, dropped, fps: Math.round((windowFrames * 1000) / (now - windowStart)), width: frame.width, height: frame.height });
            windowStart = now;
            windowFrames = 0;
          }
        },
        (error) => {
          if (sessionRef.current !== opened) return;
          sessionRef.current = null;
          setSession(null);
          setStatus(`Ended: ${String(error)}`);
        },
      );
    } catch (e) {
      setStatus(`open failed: ${String(e)}`);
    }
  };

  if (!camera) {
    return (
      <div className="hardware-playground-camera hardware-playground-camera--missing" style={{ padding: 16 }}>
        <h2>Camera</h2>
        <p className="hardware-playground-camera__missing" style={{ color: "red" }}>ctx.sdk.hardware.camera is missing: this RightPlace predates the hardware SDK.</p>
      </div>
    );
  }

  return (
    <div className="hardware-playground-camera" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <h2>Camera</h2>
      <p className="hardware-playground-camera__status" data-rp-id="status" data-rp-type="rightplace.hardware-playground.camera-status" data-rp-label={status}>
        {status}
      </p>
      <div className="hardware-playground-camera__actions" style={{ display: "flex", gap: 8 }}>
        <button className="hardware-playground-camera__choose" onClick={() => void choose()}>Choose a camera</button>
        <button className="hardware-playground-camera__refresh" onClick={() => void refresh()}>Refresh list</button>
        {session && <button className="hardware-playground-camera__stop" onClick={() => void stop()}>Stop</button>}
      </div>
      <ul className="hardware-playground-camera__devices" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {devices.length === 0 && <li className="hardware-playground-camera__none" style={{ opacity: 0.7 }}>No approved camera yet.</li>}
        {devices.map((device) => (
          <li
            key={device.deviceKey}
            className="hardware-playground-camera__device"
            data-rp-id={device.deviceKey}
            data-rp-type="rightplace.hardware-playground.camera-camera"
            data-rp-label={device.label ?? device.deviceKey}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0" }}
          >
            <span>{device.label ? `Reports itself as “${device.label}”` : "Not connected"}</span>
            <button className="hardware-playground-camera__start" disabled={!device.connected} onClick={() => void start(device.deviceKey)}>Start</button>
          </li>
        ))}
      </ul>
      <p className="hardware-playground-camera__stats" style={{ opacity: 0.7 }}>
        {`frames ${stats.frames} · dropped ${stats.dropped} · ${stats.fps} per second · ${stats.width} x ${stats.height}`}
      </p>
      <img ref={imgRef} className="hardware-playground-camera__picture" alt="Camera picture" style={{ maxWidth: "100%", background: "#000", minHeight: 180, borderRadius: 6 }} />
    </div>
  );
}
