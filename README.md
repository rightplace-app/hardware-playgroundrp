# Hardware Playground (`@rightplace/hardware-playground`)

One page to try each kind of hardware RightPlace opens to Applets, through `ctx.sdk.hardware` and
`ctx.sdk.net` alone: cameras, game controllers, HID devices, serial ports, USB devices, removable
drives and the local network (TCP, UDP).

## Use

1. Connect a device. Turn it on in Settings > For developers > Hardware (every device starts off).
2. Add a "Hardware Playground" to a project and open it.
3. Pick the kind in RightPlace's left sidebar. The wire at the top shows the three steps: turned on,
   approved, open. The middle of the page offers the one next step.
4. Once it is open, the device is the page: a live picture, a drawn controller, the stream of
   reports, a terminal, the device's tree, a file list, the messages of a socket.

A device stays open while another kind is on screen; the sidebar says "Open" beside its kind and the
Overview lists everything. Refusals and errors stand in one strip under the wire, in a plain
sentence, with RightPlace's own answer behind "Details". Each kind has one activity log at the
bottom, which can be copied or handed to an agent (Copy context).

## Source

No backend. `page/index.tsx` is the frame and the sidebar menu.

- `page/lib/core.ts`: one family's steps and session, refusals in words, the activity log.
- `page/lib/parts.tsx`: the wire, the strip, the stage before a device is open, the log, menus.
- `page/lib/styles.ts`, `page/lib/icons.tsx`: the stylesheet (theme colours) and the drawings.
- `page/kinds/<kind>.tsx`: what one kind does with the SDK and how its open device is drawn.

Design: `rightplace-project/docs/proposals/2026-12-18-device-and-hardware-access-sdk.md`; the
drawing this page follows: `rightplace-project/docs/proposals/mockups/hardware-playground/`.
