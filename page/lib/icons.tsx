// The page's icons, drawn here so the page needs no icon package.

import type { ReactNode } from "react";

const PATHS: Record<string, ReactNode> = {
  camera: <><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z" /><circle cx="12" cy="13" r="3" /></>,
  gamepad: <><path d="M6 11h4M8 9v4M15 12h.01M18 10h.01" /><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6C2.6 9.4 2 14.5 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.4-1.4A2 2 0 0 1 9.8 16h4.4a2 2 0 0 1 1.4.6L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.5-.6-6.6-.7-7.4a4 4 0 0 0-4-3.6z" /></>,
  hid: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 13h.01M12 13h.01M16 13h.01M7 16h10" /></>,
  serial: <><path d="M17 21v-2a1 1 0 0 1-1-1v-1a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1v2M19 15V6.5a3.5 3.5 0 0 0-7 0v11a3.5 3.5 0 0 1-7 0V9" /><path d="M3 5V3M7 5V3M2 5h6v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" /></>,
  usb: <><circle cx="10" cy="7" r="1" /><circle cx="4" cy="20" r="1" /><path d="M4.7 19.3 19 5M21 3l-3 1 2 2zM9.3 7.7 5 12l2 5M10 14l5 2 3.5-3.5" /><path d="m18 12 1-1 1 1-1 1z" /></>,
  drive: <path d="M22 12H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1zM6 16h.01M10 16h.01" />,
  net: <><rect x="16" y="16" width="6" height="6" rx="1" /><rect x="2" y="16" width="6" height="6" rx="1" /><rect x="9" y="2" width="6" height="6" rx="1" /><path d="M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3M12 12V8" /></>,
  down: <path d="m6 9 6 6 6-6" />,
  left: <path d="m15 6-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  right: <path d="m9 6 6 6-6 6" />,
  up: <path d="m6 15 6-6 6 6" />,
  more: <g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></g>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
  warn: <path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3M12 9v4M12 17h.01" />,
  copy: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" /></>,
  trash: <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />,
  folder: <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.6 3.9A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z" />,
  file: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z" /><path d="M14 2v6h6" /></>,
  link: <path d="M9 17H7A5 5 0 0 1 7 7h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8" />,
  pause: <path d="M8 5v14M16 5v14" />,
  play: <path d="M7 4v16l13-8z" />,
  inn: <path d="M12 4v14M6 12l6 6 6-6" />,
  out: <path d="M12 20V6M6 12l6-6 6 6" />,
};

export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

/** The "Copy context" icon: brackets around a target dot. Used for Copy context and nothing else. */
export function CopyContextIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3" />
      <path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3" />
      <circle cx="12" cy="12" r="4" fill="#16a34a" stroke="none" />
    </svg>
  );
}

/** The instrument unlit: what stands in the middle before a device is open. */
export function Art({ kind }: { kind: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 2 } as const;
  switch (kind) {
    case "camera":
      return <svg width="220" height="140" viewBox="0 0 220 140" {...common}><path d="M10 34V14a4 4 0 0 1 4-4h22M184 10h22a4 4 0 0 1 4 4v20M210 106v20a4 4 0 0 1-4 4h-22M36 130H14a4 4 0 0 1-4-4v-20" /><circle cx="110" cy="70" r="30" /><circle cx="110" cy="70" r="13" /></svg>;
    case "gamepad":
      return <svg width="230" height="140" viewBox="30 40 580 340" {...common} strokeWidth={5}><path d="M170 90C120 90 90 120 72 190 52 270 40 340 78 362c40 22 72-32 112-72h260c40 40 74 94 112 72 38-22 26-92 6-172C550 120 520 90 470 90z" /><circle cx="165" cy="165" r="36" /><circle cx="395" cy="235" r="36" /><path d="M233 205h24v18h18v24h-18v18h-24v-18h-18v-24h18z" /><circle cx="475" cy="133" r="13" /><circle cx="475" cy="197" r="13" /><circle cx="443" cy="165" r="13" /><circle cx="507" cy="165" r="13" /></svg>;
    case "hid":
      return (
        <svg width="220" height="120" viewBox="0 0 220 120" {...common}>
          {[0, 1, 2, 3].flatMap((row) => [0, 1, 2, 3, 4, 5].map((col) => <rect key={`${row}-${col}`} x={6 + col * 35} y={6 + row * 28} width="26" height="18" rx="4" opacity={1 - row * 0.1} />))}
        </svg>
      );
    case "serial":
      return <svg width="220" height="120" viewBox="0 0 220 120" {...common}><rect x="2" y="2" width="216" height="116" rx="8" /><path d="m22 26 12 10-12 10M44 48h22" /></svg>;
    case "usb":
      return <svg width="220" height="130" viewBox="0 0 220 130" {...common}><rect x="4" y="4" width="78" height="24" rx="5" /><rect x="52" y="52" width="78" height="24" rx="5" /><rect x="100" y="100" width="54" height="24" rx="5" /><rect x="162" y="100" width="54" height="24" rx="5" /><path d="M24 28v36h28M76 76v36h24M154 112h8" /></svg>;
    case "drive":
      return <svg width="220" height="110" viewBox="0 0 220 110" {...common}><rect x="2" y="20" width="150" height="70" rx="10" /><path d="M152 34h52v42h-52M170 48h12v6h-12zM170 60h12v6h-12z" /></svg>;
    default:
      return null;
  }
}
