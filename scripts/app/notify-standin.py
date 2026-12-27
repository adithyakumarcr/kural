#!/usr/bin/env python3
# A stand-in for the desktop's notification service, for test copies: Xvfb has none, so nobody could see what Kural tells.
#   notify-standin.py <file>      only inside a message bus of its own (dev.sh --notify)
# Every Notify and CloseNotification goes to <file> as one JSON line {what, id, title, text, actions}.
# A click: write the id into <file>.click; the service then sends ActionInvoked "default" and closes the notice.
import json, os, sys

import dbus
import dbus.mainloop.glib
import dbus.service
from gi.repository import GLib

NAME, PATH = "org.freedesktop.Notifications", "/org/freedesktop/Notifications"
if len(sys.argv) != 2:
    sys.exit("which file?")
FILE = sys.argv[1]
# the user's own bus is /run/user/<uid>/bus: taking the name there would swallow his real notifications
if "/run/user/" in os.environ.get("DBUS_SESSION_BUS_ADDRESS", "/run/user/"):
    sys.exit("notify-standin: only inside a message bus of its own")


def write(what, **more):
    with open(FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps({"what": what, **more}, ensure_ascii=False) + "\n")


class Service(dbus.service.Object):
    last = 0
    up = set()

    @dbus.service.method(NAME, out_signature="as")
    def GetCapabilities(self):
        return ["actions", "body"]

    @dbus.service.method(NAME, out_signature="ssss")
    def GetServerInformation(self):
        return ("kural-standin", "Kural", "1", "1.2")

    @dbus.service.method(NAME, in_signature="susssasa{sv}i", out_signature="u")
    def Notify(self, app, replaces, icon, summary, body, actions, hints, timeout):
        nid = int(replaces) if replaces else 0
        if not nid:
            self.last += 1
            nid = self.last
        self.up.add(nid)
        write("notify", id=nid, title=str(summary), text=str(body), actions=[str(a) for a in actions])
        return nid

    @dbus.service.method(NAME, in_signature="u")
    def CloseNotification(self, nid):
        write("close", id=int(nid))
        if int(nid) in self.up:
            self.up.discard(int(nid))
            self.NotificationClosed(nid, 3)

    @dbus.service.signal(NAME, signature="uu")
    def NotificationClosed(self, nid, reason):
        pass

    @dbus.service.signal(NAME, signature="us")
    def ActionInvoked(self, nid, key):
        pass


PARENT = os.getppid()   # the app (sh gives way to it)


def clicks(service):
    # a stand-in left behind would take the clicks meant for the next copy's one
    if os.getppid() != PARENT or not bus.get_is_connected():
        loop.quit()
        return False
    try:
        with open(FILE + ".click", encoding="utf-8") as f:
            nid = int(f.read().strip())
        os.remove(FILE + ".click")
    except (OSError, ValueError):
        return True
    write("click", id=nid)
    service.ActionInvoked(dbus.UInt32(nid), "default")
    service.up.discard(nid)
    service.NotificationClosed(dbus.UInt32(nid), 2)
    return True


dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
bus = dbus.SessionBus()
name = dbus.service.BusName(NAME, bus, do_not_queue=True)
service = Service(bus, PATH)
GLib.timeout_add(200, clicks, service)
write("ready")
loop = GLib.MainLoop()
loop.run()
