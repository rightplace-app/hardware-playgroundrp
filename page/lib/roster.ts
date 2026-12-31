// The devices the person added: the list the Overview shows. RightPlace keeps it with this
// Playground on this computer (ctx.sdk.viewState), so it is there again after a restart. It holds
// no approval: what this page may use is still RightPlace's answer each time.

import { useSyncExternalStore } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";
import { FAMS, Family, isNet, log, rawOf, type Dev, type Fam } from "./core";

const KEY = "devices";
interface Saved { id: string; fam: Fam; deviceKey?: string; label?: string | null; path?: string; opts?: Record<string, string> }
const KEPT: Partial<Record<Fam, string[]>> = { tcp: ["host", "port"], udp: ["bind"] };

export class Roster {
  items: Family[] = [];
  loading = true;
  /** The saved list could not be read. Nothing is saved then, so that it is not overwritten. */
  failed: string | null = null;
  onSaveError?: () => void;
  onOther?: (family: Family, added: boolean) => void;
  private listeners = new Set<() => void>();
  private version = 0;
  private undo = new Map<string, () => void>();
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly ctx: AppletCtx, private readonly make: (id: string, fam: Fam) => Family) {}

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener); };
  snapshot = () => this.version;
  private emit = () => { this.version += 1; this.listeners.forEach((listener) => listener()); };

  /** False when this RightPlace has no place to keep the list. */
  get keeps() { return !!this.ctx.sdk.viewState; }
  get(id: string) { return this.items.find((item) => item.id === id) ?? null; }
  find(fam: Fam, deviceKey: string) { return this.items.find((item) => item.fam === fam && item.state.key === deviceKey) ?? null; }
  /** A device object that is not in the list: the Add window lists and asks through it. */
  probe(fam: Fam) { return this.make(`probe-${fam}`, fam); }

  async load(): Promise<void> {
    this.loading = true; this.failed = null; this.emit();
    try {
      const rows = await this.read();
      this.items.forEach((item) => this.letGo(item));
      this.items = rows.map((row) => this.take(row));
    } catch (error) {
      this.failed = rawOf(error);
    }
    this.loading = false;
    this.changed();
    this.items.forEach((item) => void item.refresh());
  }

  /** Adds a device, or answers the one that is already there. */
  add(fam: Fam, dev: Dev | null): { family: Family; added: boolean } {
    const known = dev && this.find(fam, dev.deviceKey);
    if (known) { void known.refresh(); return { family: known, added: false }; }
    const path = dev?.facts?.path;
    const family = this.take({ id: crypto.randomUUID(), fam, deviceKey: dev?.deviceKey, label: dev?.label, ...(typeof path === "string" ? { path } : {}) });
    this.items = [...this.items, family];
    this.changed();
    void this.save((rows) => [...rows, this.row(family)]);
    log(family, "Added to the Overview");
    void family.refresh();
    return { family, added: true };
  }

  async remove(family: Family): Promise<void> {
    if (!this.items.includes(family)) return;
    this.items = this.items.filter((item) => item !== family);
    this.letGo(family);
    this.changed();
    void this.save((rows) => rows.filter((row) => row.id !== family.id));
    await family.close();
    log(family, "Removed from the Overview");
  }

  closeAll() { this.items.forEach((item) => void item.close()); }

  private take(row: Saved): Family {
    const family = this.make(row.id, row.fam);
    Object.assign(family.opts, row.opts ?? {});
    if (row.deviceKey) {
      family.state.key = row.deviceKey;
      family.lastDev = { deviceKey: row.deviceKey, connected: false, label: row.label ?? null, facts: row.path ? { path: row.path } : null };
    }
    family.onKeep = () => { this.changed(); void this.save((rows) => rows.map((saved) => (saved.id === family.id ? this.row(family) : saved))); };
    family.onOther = (deviceKey) => void this.other(family, deviceKey);
    this.undo.set(row.id, family.subscribeState(this.emit));
    return family;
  }
  private letGo(family: Family) { this.undo.get(family.id)?.(); this.undo.delete(family.id); }

  /** The person was asked about one device and allowed another: that one joins the list. */
  private async other(from: Family, deviceKey: string) {
    let dev: Dev | undefined;
    try { dev = (await from.driver.list()).find((item) => item.deviceKey === deviceKey); } catch { /* added by its key alone */ }
    const { family, added } = this.add(from.fam, dev ?? { deviceKey, connected: true, label: null, facts: null });
    this.onOther?.(family, added);
  }

  /** Devices that report the same name are told apart by a number. */
  private changed() {
    const seen = new Map<string, number>();
    for (const item of this.items) {
      item.num = 1;
      const count = (seen.get(item.name) ?? 0) + 1;
      seen.set(item.name, count);
      item.num = count;
    }
    this.emit();
  }

  private row(item: Family): Saved {
    const path = item.lastDev?.facts?.path;
    const kept = KEPT[item.fam];
    return {
      id: item.id, fam: item.fam,
      ...(item.state.key ? { deviceKey: item.state.key, label: item.lastDev?.label ?? null } : {}),
      ...(typeof path === "string" ? { path } : {}),
      ...(kept ? { opts: Object.fromEntries(kept.map((key) => [key, String(item.opts[key] ?? "")])) } : {}),
    };
  }

  private async read(): Promise<Saved[]> {
    const saved = await this.ctx.sdk.viewState?.get<Saved[]>(KEY);
    return (Array.isArray(saved) ? saved : []).filter((row) => row && FAMS.includes(row.fam) && (isNet(row.fam) || !!row.deviceKey));
  }

  /**
   * Changes one entry of the saved list. The list is read again first, because the same Playground
   * can be open in another window; one change after the other, so that none is lost.
   */
  private save(change: (rows: Saved[]) => Saved[]): Promise<void> {
    const store = this.ctx.sdk.viewState;
    if (!store || this.failed) return this.writing;
    this.writing = this.writing.then(async () => store.set(KEY, change(await this.read()))).catch(() => this.onSaveError?.());
    return this.writing;
  }

  /** Takes over what another window added or removed. A device that is open here stays. */
  async follow(): Promise<void> {
    if (!this.keeps || this.loading || this.failed) return;
    await this.writing;
    const before = this.items;
    let rows: Saved[];
    try { rows = await this.read(); } catch { return; }
    if (this.items !== before) return;
    const kept = before.filter((item) => item.isOpen || item.state.opening || rows.some((row) => row.id === item.id));
    const added = rows.filter((row) => !before.some((item) => item.id === row.id)).map((row) => this.take(row));
    if (kept.length === before.length && !added.length) return;
    before.filter((item) => !kept.includes(item)).forEach((item) => this.letGo(item));
    this.items = [...kept, ...added];
    this.changed();
    added.forEach((item) => void item.refresh());
  }
}

/** Follows the list and the steps of every device in it, not each frame a device sends. */
export function useRoster(roster: Roster): Roster {
  useSyncExternalStore(roster.subscribe, roster.snapshot);
  return roster;
}
