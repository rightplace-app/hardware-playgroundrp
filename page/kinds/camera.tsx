// Camera: the live picture fills the page; the numbers stand at the side.

import { useEffect, useRef } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";
import { quote, sdkOf, useFamily, type Dev, type Family } from "../lib/core";
import { Icon } from "../lib/icons";
import { Facts, Pick, useUi } from "../lib/parts";

interface Frame { seq: number; tNs: number; width: number; height: number; dataBase64: string }
interface Session {
  device: { width: number; height: number; fps: number };
  onFrame(listener: (frame: Frame, dropped: number) => void, onEnd?: (error: unknown) => void): () => void;
  close(): Promise<void>;
}
interface Client {
  request(): Promise<{ deviceKey: string } | null>;
  list(): Promise<Dev[]>;
  open(deviceKey: string, options?: { width?: number; height?: number; maxFps?: number; quality?: number }): Promise<Session>;
}

const fresh = () => ({ url: null as string | null, n: 0, drop: 0, gaps: [] as number[], lastT: null as number | null, stamps: [] as number[], kb: 0, gave: null as Session["device"] | null, asked: "", pic: "" });
const fps = (family: Family) => {
  const stamps = family.data.stamps as number[];
  const now = performance.now();
  return stamps.filter((t) => now - t <= 1000).length;
};

export function setupCamera(ctx: AppletCtx, family: Family): void {
  const client = (): Client | undefined => sdkOf(ctx).hardware?.camera;
  family.opts = { size: "1280 x 720", fps: "30", quality: "75" };
  family.data = fresh();
  family.driver = {
    available: () => !!client(),
    list: () => client()!.list(),
    request: async () => (await client()!.request())?.deviceKey ?? null,
    async start(dev) {
      const [width, height] = String(family.opts.size).split(" x ").map(Number);
      const session = await client()!.open(dev!.deviceKey, { width, height, maxFps: Number(family.opts.fps), quality: Number(family.opts.quality) });
      const data = fresh();
      data.gave = session.device;
      data.asked = `${family.opts.size} at ${family.opts.fps}`;
      family.data = data;
      const stop = session.onFrame(
        (frame, dropped) => {
          data.n = frame.seq;
          data.drop += dropped;
          const gap = data.lastT === null ? 0 : (frame.tNs - data.lastT) / 1e6;
          data.lastT = frame.tNs;
          for (let i = 0; i < Math.min(dropped, 20); i += 1) data.gaps.push(-1);
          data.gaps.push(gap);
          while (data.gaps.length > 160) data.gaps.shift();
          const now = performance.now();
          data.stamps.push(now);
          while (data.stamps.length && now - data.stamps[0] > 1000) data.stamps.shift();
          data.kb = Math.round((frame.dataBase64.length * 0.75) / 1024);
          data.pic = `${frame.width} x ${frame.height}`;
          data.url = `data:image/jpeg;base64,${frame.dataBase64}`;
          family.bump();
        },
        (error) => void family.sessionEnded(error),
      );
      return async () => { stop(); await session.close(); };
    },
    opened: (dev) => {
      const gave = family.data.gave as Session["device"] | null;
      return `Opened ${quote("camera", dev)}: asked for ${family.data.asked}, the camera gave ${gave ? `${gave.width} x ${gave.height} at ${gave.fps}` : "no answer"}`;
    },
    signal: () => [String(fps(family)), " frames/s"],
  };
}

export function CameraOptions({ family }: { family: Family }) {
  useFamily(family);
  const set = (key: string) => (value: string) => { family.opts[key] = value; family.bump(); };
  return (
    <>
      <Pick label="Picture size to ask for" value={family.opts.size} options={["640 x 480", "1280 x 720", "1920 x 1080"]} onPick={set("size")} />
      <Pick label="Frames per second at most" value={family.opts.fps} options={["5", "15", "30", "60"]} onPick={set("fps")} />
      <Pick label="JPEG quality" value={family.opts.quality} options={["40", "60", "75", "95"]} onPick={set("quality")} />
    </>
  );
}

function facts(family: Family): Array<[string, string]> {
  const d = family.data;
  const gave = d.gave as Session["device"] | null;
  return [
    ["Asked for", d.asked],
    ["The camera gave", gave ? `${gave.width} x ${gave.height} at ${gave.fps}` : ""],
    ["Frames", Number(d.n).toLocaleString("en")],
    ["Dropped", `${d.drop} (${((d.drop / Math.max(1, d.n)) * 100).toFixed(1)}%)`],
    ["Last frame", d.url ? `${d.pic}, ${d.kb} KB, JPEG ${family.opts.quality}` : "None yet"],
  ];
}

export function CameraView({ family }: { family: Family }) {
  useFamily(family);
  const ui = useUi();
  const strip = useRef<HTMLCanvasElement>(null);
  const d = family.data;
  const rate = family.isOpen ? fps(family) : 0;

  useEffect(() => {
    const canvas = strip.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.round(width * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
    const g = canvas.getContext("2d");
    if (!g) return;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    const gaps = d.gaps as number[];
    const step = width / 160;
    g.strokeStyle = "rgba(127,127,127,.4)";
    g.beginPath(); g.moveTo(0, height - 33 * 0.6); g.lineTo(width, height - 33 * 0.6); g.stroke();
    gaps.forEach((gap, index) => {
      const x = width - (gaps.length - index) * step;
      if (gap < 0) { g.strokeStyle = "rgba(127,127,127,.8)"; g.strokeRect(x + 0.5, height - 20, Math.max(1.5, step - 2), 19); }
      else { g.fillStyle = "#f08a24"; const y = Math.min(height, gap * 0.6); g.fillRect(x, height - y, Math.max(1.5, step - 1.5), y); }
    });
  });

  // The rate falls to zero when frames stop: draw again once a second while it is open.
  useEffect(() => {
    if (!family.isOpen) return;
    const timer = setInterval(() => family.bump(), 1000);
    return () => clearInterval(timer);
  }, [family, family.isOpen]);

  const set = (key: string) => (value: string) => { family.opts[key] = value; family.bump(); };
  return (
    <div className="hp-split hardware-playground-camera">
      <div className="hp-cam">
        <div className="hp-cam__pic">
          {d.url ? <img src={d.url} alt="Live picture" /> : <p style={{ color: "#a9a9b2" }}>Waiting for the first frame</p>}
        </div>
        <div className="hp-cam__strip" title="One bar per frame: its height is the time since the frame before. An outline is a dropped frame.">
          <canvas ref={strip} aria-label="Time between frames" />
        </div>
      </div>
      <aside className="hp-side">
        <div><div className="hp-big hp-num">{rate}</div><p className="hp-soft">frames per second</p></div>
        <Facts rows={facts(family)} />
        <button
          type="button"
          className="hp-btn"
          onClick={() => ui.copy([quote("camera", family.lastDev), ...facts(family).map((row) => row.join(": ")), `Frames per second: ${rate}`].join("\n"), "Numbers copied")}
        >
          <Icon name="copy" size={15} />Copy these numbers
        </button>
        <div className="hp-send">
          <p>Ask for another mode</p>
          <Pick label="Picture size to ask for" value={family.opts.size} options={["640 x 480", "1280 x 720", "1920 x 1080"]} onPick={set("size")} />
          <Pick label="Frames per second at most" value={family.opts.fps} options={["5", "15", "30", "60"]} onPick={set("fps")} />
          <Pick label="JPEG quality" value={family.opts.quality} options={["40", "60", "75", "95"]} onPick={set("quality")} />
          <p className="hp-soft">The camera picks its nearest mode when it opens.</p>
          <button type="button" className="hp-btn" disabled={!family.isOpen} onClick={() => void family.close().then(() => family.open())}>Reopen with this mode</button>
        </div>
      </aside>
    </div>
  );
}
