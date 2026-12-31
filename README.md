# Hardware Playground (`@rightplace/hardware-playground`)

One page to try each kind of hardware RightPlace opens to Applets, through `ctx.sdk.hardware` and
`ctx.sdk.net` alone: cameras, game controllers, HID devices, serial ports, USB devices, removable
drives and the local network (TCP, UDP).

## Use

1. Connect a device. Turn it on in Settings > For developers > Hardware (every device starts off).
2. Add a "Hardware Playground" to a project and open it.
3. Pick the kind on the left, press "Choose ...", pick the device in RightPlace's window and allow it.
4. Open or start it: the panel shows what arrives (picture and frame rate, buttons and sticks,
   reports, bytes, transfers, files, datagrams) and every refusal as text.

Leaving a kind closes what that panel had open.

## Source

`page/index.tsx` is the frame; `page/panels/<kind>.tsx` is one panel per kind. No backend.
Design: `rightplace-project/docs/proposals/2026-12-18-device-and-hardware-access-sdk.md`.
