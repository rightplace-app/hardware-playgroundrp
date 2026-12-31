// What every kind of hardware shares in Hardware Playground: the three steps (turned on, approved,
// open), the session of one family, refusals in plain words and the activity log.
//
// A family's state lives here, outside React, so that a device stays open while another kind is on
// screen. Views read it with useFamily().

import { useSyncExternalStore } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";

export type Fam = "camera" | "gamepad" | "hid" | "serial" | "usb" | "drive" | "tcp" | "udp";
export type Kind = "overview" | "camera" | "gamepad" | "hid" | "serial" | "usb" | "drive" | "net";

export const FAMS: Fam[] = ["camera", "gamepad", "hid", "serial", "usb", "drive", "tcp", "udp"];
export const KINDS: Array<{ id: Exclude<Kind, "overview">; label: string; icon: string }> = [
  { id: "camera", label: "Camera", icon: "Camera" },
  { id: "gamepad", label: "Game controller", icon: "Gamepad2" },
  { id: "hid", label: "HID device", icon: "Keyboard" },
  { id: "serial", label: "Serial port", icon: "Cable" },
  { id: "usb", label: "USB device", icon: "Usb" },
  { id: "drive", label: "Removable drive", icon: "HardDrive" },
  { id: "net", label: "Local network", icon: "Network" },
];

export const FAM: Record<Fam, { kind: Exclude<Kind, "overview">; one: string; name: string; short: string; open: string }> = {
  camera: { kind: "camera", one: "camera", name: "Camera", short: "Camera", open: "Open camera" },
  gamepad: { kind: "gamepad", one: "game controller", name: "Game controller", short: "Game controller", open: "Open controller" },
  hid: { kind: "hid", one: "HID device", name: "HID device", short: "HID device", open: "Open device" },
  serial: { kind: "serial", one: "serial port", name: "Serial port", short: "Serial port", open: "Open port" },
  usb: { kind: "usb", one: "USB device", name: "USB device", short: "USB device", open: "Open device" },
  drive: { kind: "drive", one: "removable drive", name: "Removable drive", short: "Removable drive", open: "Open drive" },
  tcp: { kind: "net", one: "local network connection (TCP)", name: "Local network connection (TCP)", short: "TCP connection", open: "Connect" },
  udp: { kind: "net", one: "local network port (UDP)", name: "Local network port (UDP)", short: "UDP port", open: "Bind port" },
};
export const famsOf = (kind: Kind): Fam[] => (kind === "net" ? ["tcp", "udp"] : kind === "overview" ? FAMS : [kind]);
export const isNet = (fam: Fam) => fam === "tcp" || fam === "udp";

export interface Dev {
  deviceKey: string;
  connected: boolean;
  label: string | null;
  facts: Record<string, unknown> | null;
}

/** The name a device reports about itself, quoted; never a claim about what the device is. */
export function quote(fam: Fam, dev: Dev | null | undefined): string {
  if (isNet(fam)) return "This computer's local network";
  if (!dev) return `The ${FAM[fam].one}`;
  if (dev.label) return `“${dev.label}”`;
  const path = dev.facts?.path;
  if (typeof path === "string" && path) return path;
  return dev.connected ? "A device that reports no name" : `A ${FAM[fam].one} that is not connected`;
}

// ---- refusals in plain words: [sentence, what the button does] ----

export type Remedy = "settings" | "choose" | "open" | "overview";
const REFUSALS: Record<string, [string, Remedy]> = {
  device_off: ["This device was turned off in Settings.", "settings"],
  not_approved: ["This page is no longer allowed to use the device.", "choose"],
  device_in_use: ["The device is already in use. RightPlace doesn't say by what.", "open"],
  device_unavailable: ["The device is not connected.", "open"],
  too_many_sessions: ["Too many devices are open. Close one first.", "overview"],
  camera_permission_denied: ["The system does not let RightPlace use the camera. Allow it in the system's privacy settings for the camera.", "open"],
  camera_open_timed_out: ["The camera did not start within 20 seconds.", "open"],
  port_open_failed: ["The system could not open the port. Another program may be using it.", "open"],
  device_open_failed: ["The system could not open the device.", "open"],
  usb_permission_denied: ["This user may not open the USB device. On Linux a system rule must allow it.", "open"],
  not_local: ["That address is outside the local network. Only local addresses can be reached.", "open"],
  this_computer_refused: ["That address is this computer. Only other machines can be reached.", "open"],
  host_not_found: ["No machine with that name was found.", "open"],
  connection_refused: ["The machine answered, but nothing accepts connections on that port.", "open"],
  connect_timeout: ["The machine did not answer in time.", "open"],
  bind_failed: ["The port could not be opened. Another program may be using it.", "open"],
};
// The more exact codes first: "device_unavailable: camera_open_timed_out" is a timeout.
const CODE_ORDER = [
  "camera_open_timed_out", "camera_permission_denied", "port_open_failed", "device_open_failed", "usb_permission_denied",
  "not_local", "this_computer_refused", "host_not_found", "connection_refused", "connect_timeout", "bind_failed",
  "too_many_sessions", "device_in_use", "device_off", "not_approved", "device_unavailable",
];

export const rawOf = (error: unknown): string => String((error as { message?: unknown })?.message ?? error);
/** The first word of RightPlace's answer that looks like a code (`interface_busy`, `permission_denied`). */
export function codeOf(error: unknown): string {
  const raw = rawOf(error);
  const known = CODE_ORDER.find((code) => raw.includes(code));
  if (known) return known;
  return /[a-z][a-z0-9]*(?:_[a-z0-9]+)+/.exec(raw)?.[0] ?? "failed";
}
export const isEnded = (error: unknown) => /session_ended|no_session/.test(rawOf(error));
export function refusalWords(code: string): { text: string; remedy: Remedy } {
  const known = REFUSALS[code];
  return known ? { text: known[0], remedy: known[1] } : { text: "RightPlace did not open it.", remedy: "open" };
}

// ---- the activity log, one for the page ----

export interface LogRow { t: number; fam: Fam; text: string; err: boolean }
const logRows: LogRow[] = [];
const logListeners = new Set<() => void>();
let logVersion = 0;
export function log(fam: Fam, text: string, err = false): void {
  logRows.push({ t: Date.now(), fam, text, err });
  if (logRows.length > 400) logRows.shift();
  logVersion += 1;
  logListeners.forEach((listener) => listener());
}
export function clearLog(fams: Fam[]): void {
  for (let index = logRows.length - 1; index >= 0; index -= 1) if (fams.includes(logRows[index].fam)) logRows.splice(index, 1);
  logVersion += 1;
  logListeners.forEach((listener) => listener());
}
export function useLog(fams: Fam[]): LogRow[] {
  useSyncExternalStore(
    (listener) => { logListeners.add(listener); return () => logListeners.delete(listener); },
    () => logVersion,
  );
  return logRows.filter((row) => fams.includes(row.fam));
}
/** The rows of some families as they are now, for code that is no component. */
export const logOf = (fams: Fam[]): LogRow[] => logRows.filter((row) => fams.includes(row.fam));
export const clock = (t: number) => new Date(t).toTimeString().slice(0, 8);

// ---- one family ----

export type Phase = "loading" | "missing" | "none" | "approved" | "unplugged" | "opening" | "open" | "ended" | "refused";
export type Level = "todo" | "unknown" | "next" | "done" | "busy" | "live" | "broken";
export type EndWhy = "unplug" | "gone" | "other";

export interface FamilyState {
  loading: boolean;
  missing: boolean;
  devices: Dev[];
  /** The network families have no device: this says the approval is there and the network is on. */
  netApproved: boolean;
  key: string | null;
  opening: boolean;
  openedAt: number | null;
  ended: { why: EndWhy; ran: number } | null;
  refused: { code: string; raw: string } | null;
  err: { code: string; text: string; raw: string } | null;
}

/** What a kind gives the family: how to list, ask, and start a session of its devices. */
export interface Driver {
  /** False when this RightPlace has no such surface. */
  available(): boolean;
  list(): Promise<Dev[]>;
  approved?(): Promise<boolean>;
  /** Opens RightPlace's chooser; the device key that was picked, `true` for the network, or null. */
  request(): Promise<string | true | null>;
  /** Starts the session and returns how to close it. */
  start(dev: Dev | null): Promise<() => Promise<void>>;
  /** One line for the log when it opened. */
  opened(dev: Dev | null): string;
  /** A short fact for the Overview while it is open: the part that came from the device, then the rest. */
  signal?(): [string, string];
}

export class Family {
  readonly fam: Fam;
  state: FamilyState = { loading: true, missing: false, devices: [], netApproved: false, key: null, opening: false, openedAt: null, ended: null, refused: null, err: null };
  /** The kind's own values (frames, lines, the tree, ...); changed in place, then `bump()`. */
  data: Record<string, any> = {};
  /** What the person set before opening (picture size, baud rate, address, ...). */
  opts: Record<string, any> = {};
  driver!: Driver;
  private listeners = new Set<() => void>();
  private version = 0;
  private scheduled = false;
  private closer: (() => Promise<void>) | null = null;
  private attempt = 0;

  constructor(fam: Fam) { this.fam = fam; }

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  snapshot = () => this.version;
  private emit() { this.version += 1; this.listeners.forEach((listener) => listener()); }
  set(patch: Partial<FamilyState>) {
    this.state = { ...this.state, ...patch };
    this.stateVersion += 1;
    this.stateListeners.forEach((listener) => listener());
    this.emit();
  }
  /** Changes of the steps only (not of every frame or report): for the menu and the Overview. */
  private stateListeners = new Set<() => void>();
  private stateVersion = 0;
  subscribeState = (listener: () => void) => { this.stateListeners.add(listener); return () => this.stateListeners.delete(listener); };
  stateSnapshot = () => this.stateVersion;
  /** Tells the views that `data` or `opts` changed; many calls in one frame draw once. */
  bump() {
    if (this.scheduled) return;
    this.scheduled = true;
    const run = () => { this.scheduled = false; this.emit(); };
    if (typeof requestAnimationFrame === "function" && typeof document !== "undefined" && !document.hidden) requestAnimationFrame(run);
    else setTimeout(run, 50);
  }

  get isOpen() { return this.state.openedAt !== null; }
  get approved(): Dev[] { return this.state.devices; }
  get current(): Dev | null { return this.state.devices.find((dev) => dev.deviceKey === this.state.key) ?? this.state.devices[0] ?? null; }
  /** The device the last session was on, also when it is no longer in the list. */
  lastDev: Dev | null = null;
  get phase(): Phase {
    const s = this.state;
    if (s.missing) return "missing";
    if (s.openedAt !== null) return "open";
    if (s.opening) return "opening";
    if (s.loading) return "loading";
    if (s.ended) return "ended";
    if (s.refused) return "refused";
    if (isNet(this.fam)) return s.netApproved ? "approved" : "none";
    const dev = this.current;
    return dev ? (dev.connected ? "approved" : "unplugged") : "none";
  }
  /** How far the wire is lit. RightPlace does not tell a page what is turned on, so step 1 is unknown until a device is approved. */
  get levels(): [Level, Level, Level] {
    const code = this.state.refused?.code;
    switch (this.phase) {
      case "loading": case "missing": return ["todo", "todo", "todo"];
      case "none": return ["unknown", "next", "todo"];
      case "approved": return ["done", "done", "next"];
      case "unplugged": return ["done", "done", "todo"];
      case "opening": return ["done", "done", "busy"];
      case "open": return ["done", "done", "live"];
      case "ended": return ["done", "done", "broken"];
      case "refused": return code === "device_off" ? ["broken", "done", "todo"] : code === "not_approved" ? ["done", "broken", "todo"] : ["done", "done", "broken"];
    }
  }
  ranSeconds() { return this.state.openedAt === null ? 0 : Math.floor((Date.now() - this.state.openedAt) / 1000); }

  /** Reads the list of approved devices again. */
  async refresh(): Promise<void> {
    if (!this.driver.available()) { this.set({ missing: true, loading: false }); return; }
    try {
      if (isNet(this.fam)) {
        const netApproved = (await this.driver.approved?.()) ?? false;
        this.set({ netApproved, loading: false });
      } else {
        const devices = await this.driver.list();
        this.set({ devices, loading: false });
      }
    } catch (error) {
      this.set({ loading: false });
      this.fail(error, "The list of approved devices could not be read.");
    }
  }

  /** RightPlace's own approval card. */
  async choose(): Promise<void> {
    try {
      const picked = await this.driver.request();
      if (picked === null) { log(this.fam, "The approval was closed without a choice"); return; }
      if (this.isOpen && typeof picked === "string" && picked !== this.state.key) await this.close();
      await this.refresh();
      const patch: Partial<FamilyState> = { refused: null, ended: null, err: null };
      if (typeof picked === "string") patch.key = picked;
      this.set(patch);
      log(this.fam, `Approved: ${quote(this.fam, typeof picked === "string" ? this.state.devices.find((dev) => dev.deviceKey === picked) : null)}`);
    } catch (error) {
      this.fail(error, "RightPlace could not ask for the approval.");
    }
  }

  pick(deviceKey: string): void {
    if (deviceKey === this.current?.deviceKey) return;
    const wasOpen = this.isOpen;
    void (async () => {
      if (wasOpen) await this.close();
      this.set({ key: deviceKey, refused: null, ended: null, err: null });
      if (wasOpen) await this.open();
    })();
  }

  async open(): Promise<void> {
    if (this.isOpen || this.state.opening) return;
    const dev = isNet(this.fam) ? null : this.current;
    if (!isNet(this.fam) && !dev) { await this.choose(); return; }
    const attempt = (this.attempt += 1);
    this.lastDev = dev;
    this.set({ opening: true, refused: null, ended: null, err: null, key: dev?.deviceKey ?? this.state.key });
    try {
      const closer = await this.driver.start(dev);
      if (attempt !== this.attempt) { void closer().catch(() => undefined); return; }
      this.closer = closer;
      this.set({ opening: false, openedAt: Date.now() });
      log(this.fam, this.driver.opened(dev));
    } catch (error) {
      if (attempt !== this.attempt) return;
      const code = codeOf(error);
      this.set({ opening: false, refused: { code, raw: rawOf(error) } });
      log(this.fam, `${refusalWords(code).text} (${code})`, true);
      // The list may have changed (turned off, approval removed): the wire shows which step broke.
      if (code === "device_off" || code === "not_approved" || code === "device_unavailable") void this.refreshQuietly();
    }
  }
  private async refreshQuietly() {
    try {
      if (isNet(this.fam)) this.set({ netApproved: (await this.driver.approved?.()) ?? false });
      else this.set({ devices: await this.driver.list() });
    } catch { /* the refusal on screen already says what happened */ }
  }

  async close(): Promise<void> {
    if (!this.isOpen && !this.state.opening) return;
    this.attempt += 1;
    const closer = this.closer;
    this.closer = null;
    const ran = this.ranSeconds();
    const wasOpen = this.isOpen;
    this.set({ opening: false, openedAt: null });
    if (wasOpen) log(this.fam, `Closed ${quote(this.fam, this.lastDev)} after ${span(ran)}`);
    try { await closer?.(); } catch { /* closing twice is not an error */ }
  }

  /**
   * RightPlace ended the session (`session_ended`). It does not say why: the page reads its list
   * again to tell "not connected" from "turned off, or the approval was removed".
   */
  async sessionEnded(error: unknown): Promise<void> {
    if (!this.isOpen) return;
    this.attempt += 1;
    const closer = this.closer;
    this.closer = null;
    const ran = this.ranSeconds();
    const key = this.lastDev?.deviceKey ?? this.state.key;
    this.set({ openedAt: null });
    void closer?.().catch(() => undefined);
    let why: EndWhy = "other";
    try {
      if (isNet(this.fam)) {
        const netApproved = (await this.driver.approved?.()) ?? false;
        this.set({ netApproved });
        why = netApproved ? "unplug" : "gone";
      } else {
        const devices = await this.driver.list();
        this.set({ devices });
        const dev = devices.find((item) => item.deviceKey === key);
        why = !dev ? "gone" : dev.connected ? "other" : "unplug";
      }
    } catch { /* keeps "other" */ }
    this.set({ ended: { why, ran } });
    log(this.fam, `${endedWords(this, why)} (${isEnded(error) ? "session_ended" : codeOf(error)})`, true);
  }

  /** An error of one action while the session stays open: shown in the strip under the wire. */
  fail(error: unknown, text?: string): void {
    if (isEnded(error)) { void this.sessionEnded(error); return; }
    const code = codeOf(error);
    const words = text ?? actionWords(code);
    this.set({ err: { code, text: words, raw: rawOf(error) } });
    log(this.fam, `${words} (${code})`, true);
  }
  /** A mistake the page caught itself before asking RightPlace. */
  refuseHere(text: string): void {
    this.set({ err: { code: "not sent", text, raw: "The page did not send anything" } });
  }
  dismiss(): void { this.set({ err: null }); }
}

const ACTIONS: Record<string, string> = {
  permission_denied: "RightPlace refused this.",
  interface_busy: "The interface is held by another program or by the system's own driver.",
  not_found: "It was not found.",
  read_only: "The drive can only be read.",
  no_space: "The drive is full.",
  broadcast_off: "Broadcast is off for this port. Choose “Everyone, broadcast” first.",
  not_local: "That address is outside the local network. Only local addresses can be reached.",
  this_computer_refused: "That address is this computer. Only other machines can be reached.",
  timeout: "It ran out of time.",
};
const actionWords = (code: string) => ACTIONS[code] ?? REFUSALS[code]?.[0] ?? "It did not work.";

export function endedWords(family: Family, why: EndWhy): string {
  const name = quote(family.fam, family.lastDev);
  if (why === "unplug") {
    if (family.fam === "tcp") return "The other side closed the connection.";
    if (family.fam === "udp") return "RightPlace ended the session.";
    if (family.fam === "drive") return `${name} was taken out. A board does this by itself after new firmware is written.`;
    return `${name} was unplugged or switched off.`;
  }
  if (why === "gone") return isNet(family.fam) ? "The local network was turned off in Settings, or this page is no longer allowed to use it." : `${name} was turned off in Settings, or this page is no longer allowed to use it.`;
  return "RightPlace ended the session.";
}

export const span = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Follows the steps of every family, without drawing again for each frame a device sends. */
export function useSteps(families: Record<Fam, Family>): void {
  useSyncExternalStore(
    (listener) => { const undo = FAMS.map((fam) => families[fam].subscribeState(listener)); return () => undo.forEach((stop) => stop()); },
    () => FAMS.reduce((sum, fam) => sum + families[fam].stateSnapshot(), 0),
  );
}

export function useFamily(family: Family): Family {
  useSyncExternalStore(family.subscribe, family.snapshot);
  return family;
}

// ---- small helpers the kinds share ----

export const hex2 = (byte: number) => byte.toString(16).padStart(2, "0");
export const hx = (value: number, width = 4) => `0x${value.toString(16).padStart(width, "0")}`;
/** "00 01 ff", "0x00,0x01" or "0001ff" as bytes; null when it is not hex. */
export function parseHex(text: string): Uint8Array | null {
  const clean = text.replace(/0x/gi, "").replace(/[\s,]/g, "");
  if (!clean || clean.length % 2 || /[^0-9a-f]/i.test(clean)) return null;
  return Uint8Array.from(clean.match(/../g)!.map((pair) => parseInt(pair, 16)));
}
/** A number written as 18, 0x12 or 12h; null when it is none. */
export function parseNumber(text: string): number | null {
  const clean = text.trim();
  if (/^0x[0-9a-f]+$/i.test(clean)) return parseInt(clean.slice(2), 16);
  if (/^\d+$/.test(clean)) return parseInt(clean, 10);
  return null;
}
export function size(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  if (bytes >= 1000) return `${(bytes / 1e3).toFixed(1)} KB`;
  return `${bytes} bytes`;
}
export const sdkOf = (ctx: AppletCtx) => ctx.sdk as unknown as Record<string, any>;
