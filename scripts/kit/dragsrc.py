# A small square at the left edge of the test screen that files are dragged out of: python3 -I dragsrc.py <seconds> <file> ...
import sys, gi, pathlib; gi.require_version("Gtk", "3.0"); from gi.repository import Gtk, Gdk, GLib
w = Gtk.Window(type=Gtk.WindowType.POPUP); w.move(0, 0); w.resize(70, 40); b = Gtk.EventBox(); b.add(Gtk.Label(label="files")); w.add(b)
b.drag_source_set(Gdk.ModifierType.BUTTON1_MASK, [Gtk.TargetEntry.new("text/uri-list", 0, 0)], Gdk.DragAction.COPY)
b.connect("drag-data-get", lambda _w, _c, d, _i, _t: d.set_uris([pathlib.Path(x).resolve().as_uri() for x in sys.argv[2:]]))
GLib.timeout_add_seconds(int(sys.argv[1]), Gtk.main_quit); w.show_all(); Gtk.main()
