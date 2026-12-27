#!/usr/bin/env bash
# sign-mac.sh <Kural.app>: an ad-hoc signature (no Apple account) in the hardened mode: macOS gives Kural the microphone after a
# question and refuses it the camera at once. The same permissions as the 1.x releases that were signed on Linux (build-mac.sh).
# From the inside to the outside, because a change inside breaks the seal around it.
set -euo pipefail
APP="$1"; N="$(basename "$APP" .app)"; E="$(mktemp -d)"; trap 'rm -rf "$E"' EXIT
ent() { # name permission...
  local f="$E/$1.plist" k; shift
  { echo '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict>'
    for k in "$@"; do echo "<key>com.apple.security.$k</key><true/>"; done; echo '</dict></plist>'; } > "$f"
}
L=cs.disable-library-validation      # an ad-hoc signature has no team, and the hardened mode only loads libraries of one's own team
ent main cs.allow-jit automation.apple-events device.audio-input $L; ent render cs.allow-jit $L
ent plugin cs.allow-jit cs.allow-unsigned-executable-memory $L; ent plain cs.allow-jit $L
s() { codesign --force --sign - --options runtime --entitlements "$E/$1.plist" "$2"; }
codesign --force --deep --sign - "$APP"
H="$APP/Contents/Frameworks/$N Helper"; s plain "$H.app"; s plain "$H (GPU).app"; s render "$H (Renderer).app"; s plugin "$H (Plugin).app"; s main "$APP"
codesign --verify --deep --strict "$APP"
HAS="$(codesign -d --entitlements - "$APP" 2>/dev/null)"
case "$HAS" in
  *device.camera*) echo "the camera is in the signature" >&2; exit 1 ;;
  *device.audio-input*) echo "signed: $APP" ;;
  *) echo "the microphone isn't in the signature" >&2; exit 1 ;;
esac
