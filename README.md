# Hardware Playground (`@rightplace/hardware-playground`)

One page to try each kind of hardware RightPlace opens to Applets, through `ctx.sdk.hardware` and
`ctx.sdk.net` alone: cameras, game controllers, HID devices, serial ports, USB devices, removable
drives and the local network (TCP, UDP).

## Use

1. Connect a device. Turn it on in Settings > For developers > Hardware (every device starts off).
2. Add a "Hardware Playground" to a project and open it.
3. "Add a device": choose a kind, then one device of that kind. Devices this page is already approved
   for are listed at once; "Another camera…" opens RightPlace's own card, which lists the connected
   ones that are turned on and asks for approval.
4. The Overview and RightPlace's left sidebar show the devices you added, and nothing else. Open one:
   the wire at the top shows the three steps (turned on, approved, open), and the open device is the
   page: a live picture, a drawn controller, the stream of reports, a terminal, the device's tree, a
   file list, the messages of a socket.

Several devices of one kind can be added and be open together. A TCP connection and a UDP port are
added the same way; the address is kept with them. A device stays open while another one is on
screen. "Remove from the Overview" (in the "…" menu) closes it and takes it off the list; its approval
stays in Settings.

The list is kept with this Playground on this computer (`ctx.sdk.viewState`), so it is there after a
restart. Nothing opens by itself. It holds the device key and the name the device last reported.

Refusals and errors stand in one strip under the wire, in a plain sentence, with RightPlace's own
answer behind "Details". Each device has an activity log at the bottom, and the Overview has all of
them; it can be copied or handed to an agent (Copy context).

## Source

No backend. `page/index.tsx` is the frame and the sidebar menu.

- `page/lib/roster.ts`: the list of added devices and how it is kept.
- `page/lib/core.ts`: one added device's steps and session, refusals in words, the activity log.
- `page/lib/parts.tsx`: the wire, the strip, the stage before a device is open, the log, menus.
- `page/lib/styles.ts`, `page/lib/icons.tsx`: the stylesheet (theme colours) and the drawings.
- `page/kinds/overview.tsx`, `page/kinds/add.tsx`: the list and the window that adds to it.
- `page/kinds/<kind>.tsx`: what one kind does with the SDK and how its open device is drawn.

Design: `rightplace-project/docs/proposals/2026-12-18-device-and-hardware-access-sdk.md`; the
drawing its device pages follow: `rightplace-project/docs/proposals/mockups/hardware-playground/` (its fixed
list of kinds was replaced by added devices on 2026-12-31, owner's order).
