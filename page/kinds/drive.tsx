// Removable drive: a file list fills the page; the space and the picked file stand at the side.

import { useRef } from "react";
import type { AppletCtx } from "@rightplace/applet-sdk/v2";
import { codeOf, log, quote, sdkOf, size, useFamily, type Dev, type Family } from "../lib/core";
import { Icon } from "../lib/icons";
import { HexDump, useUi, type MenuItem, type Ui } from "../lib/parts";

interface Entry { name: string; kind: "file" | "folder" | "link"; size: number; modifiedMs: number | null }
interface Info { fileSystem: string; totalBytes: number; availableBytes: number; readOnly: boolean }
interface Session {
  info(): Promise<Info>;
  entries(path?: string): Promise<{ entries: Entry[]; more: boolean }>;
  readFile(path: string, options?: { offset?: number; maxBytes?: number }): Promise<{ data: Uint8Array; offset: number; size: number; end: boolean }>;
  writeFile(path: string, data: Uint8Array, options?: { append?: boolean }): Promise<number>;
  makeFolder(path: string): Promise<void>;
  remove(path: string): Promise<void>;
  close(): Promise<void>;
}
interface Client { request(): Promise<{ deviceKey: string } | null>; list(): Promise<Dev[]>; open(deviceKey: string): Promise<Session> }

interface Shown { name: string; data: Uint8Array; size: number; end: boolean }
const fresh = () => ({ info: null as Info | null, path: [] as string[], entries: [] as Entry[], more: false, file: null as Shown | null, copy: null as { name: string; done: number; of: number } | null, session: null as Session | null });
/** One call carries about 3 MiB at most: a larger file goes in parts. */
const PART = 2 * 1024 * 1024;
const pathOf = (parts: string[], name?: string) => [...parts, ...(name ? [name] : [])].join("/");

async function reload(family: Family) {
  const d = family.data;
  const session = d.session as Session | null;
  if (!session) return;
  try {
    const [listing, info] = await Promise.all([session.entries(pathOf(d.path) || undefined), session.info()]);
    d.entries = [...listing.entries].sort((a, b) => Number(b.kind === "folder") - Number(a.kind === "folder") || a.name.localeCompare(b.name));
    d.more = listing.more;
    d.info = info;
    family.bump();
  } catch (error) {
    family.fail(error, "The folder could not be listed.");
  }
}

export function setupDrive(ctx: AppletCtx, family: Family): void {
  const client = (): Client | undefined => sdkOf(ctx).hardware?.drive;
  family.data = fresh();
  family.driver = {
    available: () => !!client(),
    list: () => client()!.list(),
    request: async () => (await client()!.request())?.deviceKey ?? null,
    async start(dev) {
      const session = await client()!.open(dev!.deviceKey);
      const data = fresh();
      data.session = session;
      family.data = data;
      try {
        const [listing, info] = await Promise.all([session.entries(), session.info()]);
        data.entries = [...listing.entries].sort((a, b) => Number(b.kind === "folder") - Number(a.kind === "folder") || a.name.localeCompare(b.name));
        data.more = listing.more;
        data.info = info;
      } catch (error) { await session.close().catch(() => undefined); throw error; }
      return async () => { data.session = null; await session.close(); };
    },
    opened: (dev) => `Opened ${quote("drive", dev)}`,
    signal: () => ["", family.data.info ? `${size(family.data.info.availableBytes)} free` : ""],
  };
}

/** What the "…" menu adds while a drive is open. */
export function driveMenu(family: Family, ui: Ui): MenuItem[] {
  const session = family.data.session as Session | null;
  if (!family.isOpen || !session) return [];
  return [
    null,
    {
      label: "Check: read a file outside the drive",
      run: () => {
        session.readFile("../outside.txt", { maxBytes: 16 }).then(
          () => { log("drive", "Was not refused: ../outside.txt was read", true); ui.toast("It was not refused"); },
          (error) => { log("drive", `Refused, as it should be: ../outside.txt answered ${codeOf(error)}`); ui.toast("Refused, as it should be"); },
        );
      },
    },
  ];
}

const looksLikeText = (data: Uint8Array) => !data.subarray(0, 4096).some((byte) => byte === 0);

export function DriveView({ family }: { family: Family }) {
  useFamily(family);
  const ui = useUi();
  const input = useRef<HTMLInputElement>(null);
  const d = family.data;
  const session = d.session as Session | null;
  const open = family.isOpen && !!session;
  const info = d.info as Info | null;
  const file = d.file as Shown | null;
  const canWrite = open && !info?.readOnly && !d.copy;
  const used = info && info.totalBytes > 0 ? Math.round((1 - info.availableBytes / info.totalBytes) * 30) : 0;

  const cd = (parts: string[]) => { d.path = parts; d.file = null; family.bump(); void reload(family).then(() => log("drive", `Listed /${pathOf(parts)}`)); };
  const read = (entry: Entry) => {
    if (!session) return;
    if (entry.kind === "link") { family.refuseHere("A link is listed but never followed."); return; }
    session.readFile(pathOf(d.path, entry.name), { maxBytes: 1048576 }).then(
      (answer) => { d.file = { name: entry.name, data: answer.data, size: answer.size, end: answer.end }; log("drive", `Read ${entry.name}, ${answer.data.length} bytes`); family.bump(); },
      (error) => family.fail(error, `${entry.name} could not be read.`),
    );
  };
  const writeWhole = async (name: string, bytes: Uint8Array) => {
    if (!session) return;
    const path = pathOf(d.path, name);
    try {
      if (bytes.length > PART) log("drive", `Writing ${name}, ${size(bytes.length)}, in parts of ${size(PART)}`);
      d.copy = { name, done: 0, of: bytes.length };
      family.bump();
      for (let at = 0; at === 0 || at < bytes.length; at += PART) {
        await session.writeFile(path, bytes.subarray(at, at + PART), { append: at > 0 });
        d.copy = { name, done: Math.min(bytes.length, at + PART), of: bytes.length };
        family.bump();
      }
      d.copy = null;
      log("drive", `Wrote ${name}, ${size(bytes.length)}`);
      await reload(family);
    } catch (error) {
      d.copy = null;
      family.fail(error, `${name} was not written completely.`);
    }
  };

  return (
    <div className="hp-split hardware-playground-drive" style={{ gridTemplateColumns: "minmax(0,1fr) 312px" }}>
      <div className="hp-col">
        <div className="hp-bar">
          <button type="button" className="hp-link" onClick={() => cd([])}>{quote("drive", family.lastDev)}</button>
          {(d.path as string[]).map((name, index) => (
            <span key={index} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Icon name="right" size={13} /><button type="button" className="hp-link" onClick={() => cd(d.path.slice(0, index + 1))}>{name}</button>
            </span>
          ))}
          <span className="hp-grow" />
          <button
            type="button"
            className="hp-btn"
            disabled={!canWrite}
            onClick={() => ui.ask({
              title: "New folder", value: "untitled", button: "Create",
              run: (name) => { session?.makeFolder(pathOf(d.path, name)).then(() => { log("drive", `Made the folder ${name}`); void reload(family); }, (error) => family.fail(error, `The folder ${name} was not made.`)); },
            })}
          >
            New folder
          </button>
          <button
            type="button"
            className="hp-btn"
            disabled={!canWrite}
            onClick={(event) => ui.menu(event.currentTarget, [
              { label: "New text file…", run: () => ui.ask({ title: "New text file", value: "note.txt", button: "Create", run: (name) => void writeWhole(name, new TextEncoder().encode("written by Hardware Playground\n")) }) },
              { label: "File from this computer…", run: () => input.current?.click() },
            ])}
          >
            Write a file…
          </button>
          <input
            ref={input}
            type="file"
            hidden
            onChange={(event) => {
              const picked = event.target.files?.[0];
              event.target.value = "";
              if (picked) void picked.arrayBuffer().then((buffer) => writeWhole(picked.name, new Uint8Array(buffer)));
            }}
          />
        </div>
        {d.copy && <div className="hp-bar" role="status"><span className="hp-num">Writing {d.copy.name}, {size(d.copy.done)} of {size(d.copy.of)}</span></div>}
        <div className="hp-grow hp-scroll" style={{ overflow: "auto" }}>
          <table className="hp-tbl hp-num">
            <thead><tr><th>Name</th><th>Size</th><th>Changed</th></tr></thead>
            <tbody>
              {(d.entries as Entry[]).map((entry) => (
                <tr
                  key={entry.name}
                  tabIndex={0}
                  aria-selected={file?.name === entry.name}
                  data-rp-id={pathOf(d.path, entry.name)}
                  data-rp-type="rightplace.hardware-playground.drive-entry"
                  data-rp-label={entry.name}
                  onClick={() => (entry.kind === "folder" ? cd([...d.path, entry.name]) : read(entry))}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); entry.kind === "folder" ? cd([...d.path, entry.name]) : read(entry); } }}
                >
                  <td><span style={{ display: "flex", alignItems: "center", gap: 8 }}><Icon name={entry.kind === "folder" ? "folder" : entry.kind === "link" ? "link" : "file"} size={15} />{entry.name}</span></td>
                  <td className="hp-soft">{entry.kind === "folder" ? "" : entry.kind === "link" ? "Link, not followed" : size(entry.size)}</td>
                  <td className="hp-soft">{entry.modifiedMs ? new Date(entry.modifiedMs).toISOString().slice(0, 16).replace("T", " ") : ""}</td>
                </tr>
              ))}
              {d.entries.length === 0 && <tr><td className="hp-soft" colSpan={3} style={{ paddingTop: 16 }}>This folder is empty.</td></tr>}
              {d.more && <tr><td className="hp-soft" colSpan={3}>The first 2000 entries are listed.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <aside className="hp-side">
        {info && (
          <div style={{ display: "grid", gap: 9 }}>
            <div className="hp-dots" role="img" aria-label={`${size(info.availableBytes)} free of ${size(info.totalBytes)}`}>
              {Array.from({ length: 60 }, (_, index) => <i key={index} className={index % 30 < used ? "hp-used" : ""} />)}
            </div>
            <p className="hp-num"><b style={{ fontWeight: 500 }}>{size(info.availableBytes)} free</b> <span className="hp-soft">of {size(info.totalBytes)}, {info.fileSystem}{info.readOnly ? ", can only be read" : ""}</span></p>
          </div>
        )}
        {file ? (
          <div className="hp-send">
            <p style={{ overflowWrap: "anywhere" }}>{file.name}</p>
            {looksLikeText(file.data) ? <div className="hp-filetext">{new TextDecoder().decode(file.data.subarray(0, 65536))}</div> : <HexDump bytes={file.data.subarray(0, 256)} />}
            {!file.end && <p className="hp-soft">The first 1 MB of {size(file.size)} was read.</p>}
            {!looksLikeText(file.data) && <p className="hp-soft">It is not text: its first 256 bytes are shown.</p>}
            <div className="hp-send__row">
              <button
                type="button"
                className="hp-btn"
                disabled={!canWrite}
                onClick={() => {
                  const line = new TextEncoder().encode("line added by Hardware Playground\n");
                  session?.writeFile(pathOf(d.path, file.name), line, { append: true }).then(
                    () => { log("drive", `Added ${line.length} bytes to ${file.name}`); void reload(family); const entry = (d.entries as Entry[]).find((item) => item.name === file.name); if (entry) read(entry); },
                    (error) => family.fail(error, `Nothing was added to ${file.name}.`),
                  );
                }}
              >
                Add a line
              </button>
              <button
                type="button"
                className="hp-btn"
                disabled={!canWrite}
                onClick={() => ui.confirm({
                  title: `Remove ${file.name}?`,
                  text: "It is deleted from the drive at once. There is no Trash.",
                  button: "Remove",
                  run: () => { session?.remove(pathOf(d.path, file.name)).then(() => { d.file = null; log("drive", `Removed ${file.name}`); void reload(family); }, (error) => family.fail(error, `${file.name} was not removed.`)); },
                })}
              >
                Remove…
              </button>
            </div>
          </div>
        ) : <p className="hp-soft">Choose a file to read it. Only the first 1 MB is read at once.</p>}
      </aside>
    </div>
  );
}
