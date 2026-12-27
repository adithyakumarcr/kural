#!/usr/bin/env bash
# Runs a command that can neither play on this computer's sound card nor open its microphone: the card isn't there for it (/dev/snd is
# empty), it has no message bus of the desktop nor the system's one (Bluetooth headsets; and no DISPLAY, through which it would be found: a test display goes in the command), and the only sound server it finds is one of its own, whose loudspeaker leads nowhere.
# What it plays can be recorded there:   XDG_RUNTIME_DIR=<folder> pw-record --target nowhere -P stream.capture.sink=true out.wav
#   scripts/app/silent.sh <folder for the sockets, a short path> <command ...>
set -euo pipefail
X="${1:?folder}"; shift; mkdir -p "$X/conf"; chmod 700 "$X"; X="$(cd "$X" && pwd)"; rm -rf "$X"/pipewire-0* "$X"/pulse
cat > "$X/conf/room.conf" <<'C'
context.properties = { link.max-buffers = 16 core.daemon = true core.name = pipewire-0 default.clock.rate = 48000 support.dbus = false }
context.spa-libs = { audio.convert.* = audioconvert/libspa-audioconvert audio.adapt = audioconvert/libspa-audioconvert support.* = support/libspa-support }
context.modules = [ { name = libpipewire-module-protocol-native } { name = libpipewire-module-metadata } { name = libpipewire-module-spa-node-factory } { name = libpipewire-module-client-node } { name = libpipewire-module-client-device } { name = libpipewire-module-access } { name = libpipewire-module-adapter } { name = libpipewire-module-link-factory } { name = libpipewire-module-session-manager } ]
context.objects = [ { factory = spa-node-factory args = { factory.name = support.node.driver node.name = Dummy-Driver node.group = pipewire.dummy priority.driver = 20000 } }
  { factory = adapter args = { factory.name = support.null-audio-sink node.name = nowhere node.description = Nowhere media.class = Audio/Sink audio.position = [ FL FR ] monitor.channel-volumes = false adapter.auto-port-config = { mode = dsp monitor = true position = preserve } } } ]
C
ENV=(env -u DISPLAY -u WAYLAND_DISPLAY -u PULSE_SERVER -u PIPEWIRE_REMOTE DBUS_SESSION_BUS_ADDRESS="unix:path=$X/no-bus" DBUS_SYSTEM_BUS_ADDRESS="unix:path=$X/no-bus" XDG_RUNTIME_DIR="$X" XDG_STATE_HOME="$X/state" KURAL_XDG="$X")
STAY=--die-with-parent; [ -z "${KURAL_STAY:-}" ] || STAY=--new-session      # KURAL_STAY=1: it goes on when its parent ends
exec bwrap --dev-bind / / --tmpfs /dev/snd $STAY -- "${ENV[@]}" sh -c '
  X="$1"; shift; one() { n="$1"; shift; setpriv --pdeathsig TERM "$@" >"$X/$n.log" 2>&1 & }      # they end with this shell
  mkdir -p "$X/bus"; one bus dbus-daemon --session --nofork --address="unix:path=$X/bus/s"; sleep 0.3; B="DBUS_SESSION_BUS_ADDRESS=unix:path=$X/bus/s"
  one pw env "$B" pipewire -c "$X/conf/room.conf"; sleep 0.4; one wp env "$B" wireplumber; one pulse env "$B" pipewire-pulse; sleep 0.8; "$@"; r=$?; kill $(jobs -p) 2>/dev/null; exit $r' sh "$X" "$@"
