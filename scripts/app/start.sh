#!/usr/bin/env bash
# Starts the finished Kural 2 of scripts/app/build.sh with its own data (~/.config/Kural 2 and ~/.kural-2), beside the installed Kural.
#   scripts/app/start.sh [folder]
#   sudo scripts/app/start.sh --allow-sandbox      once: lets Ubuntu give Kural 2 its sandbox (an AppArmor profile, like the ones of Chrome and VS Code)
# Ubuntu refuses the sandbox to programs that aren't installed. Without the profile Kural 2 starts without it, and this script says so.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; EXE="$(readlink -f "$ROOT/build")/kural-2/linux-x64/kural-2"; PROFILE="${KURAL_PROFILE:-/etc/apparmor.d/kural-2}"
case "${1:-}" in
  -h|--help) sed -n '2,5s/^# \{0,1\}//p' "$0"; exit 0;;
  --allow-sandbox)
    printf 'abi <abi/4.0>,\ninclude <tunables/global>\n\nprofile kural-2 "%s" flags=(unconfined) {\n  userns,\n\n  include if exists <local/kural-2>\n}\n' "$EXE" > "$PROFILE"
    [ -n "${KURAL_PROFILE:-}" ] || apparmor_parser -r "$PROFILE"; echo "Kural 2 has its sandbox from the next start. To take it back: sudo apparmor_parser -R $PROFILE && sudo rm $PROFILE"; exit 0;;
esac
[ -x "$EXE" ] || { echo "Kural 2 isn't built yet: scripts/app/build.sh"; exit 1; }
ARGS=(); H="$(dirname "$EXE")/chrome-sandbox"
if [ "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)" = 1 ] && ! grep -qsF "\"$EXE\"" "$PROFILE" && [ "$(stat -c '%u %a' "$H")" != "0 4755" ]; then
  ARGS+=(--no-sandbox); echo "Kural 2 starts without its sandbox. To switch it on, once: sudo $ROOT/scripts/app/start.sh --allow-sandbox"
fi
exec "$EXE" "${ARGS[@]}" "$@"
