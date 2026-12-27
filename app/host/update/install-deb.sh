# Installs a new Kural on Ubuntu. Runs as root, Kural starts it with pkexec: /bin/sh install-deb.sh FILE SHA256
# (from 1.x: extension/lib/install-deb.sh)
#
# Kural checks the download against its signed list, but it does that as you, and any other program running as you could
# swap the file before dpkg reads it. Here root makes a copy of its own in a folder only root can change, checks THAT copy,
# and installs it. This file is root's too (the package puts it under /usr/share/kural).
#
# Unlike 1.x it doesn't install under a Kural that runs (the package refuses that): it says "ready" after the password,
# waits for the line "go", which Kural says when everything is saved and it closes, and then until Kural has gone. When
# Kural says anything else, or ends without a word, nothing is installed.
set -eu
export LC_ALL=C      # pkexec keeps his language, and dpkg would say "lock" in it
say() { echo "$*" >&2; }
[ "$(id -u)" = 0 ] || { say "it must run as root"; exit 3; }
[ $# -eq 2 ] || { say "usage: install-deb.sh FILE SHA256"; exit 4; }
case "$2" in *[!0-9a-f]*) say "bad checksum"; exit 4 ;; esac
[ ${#2} -eq 64 ] || { say "bad checksum"; exit 4; }

d=$(mktemp -d /var/tmp/kural-install.XXXXXX)   # (root's, 0700)
trap 'rm -rf "$d"' EXIT
cp -- "$1" "$d/kural.deb"
got=$(sha256sum "$d/kural.deb" | cut -d' ' -f1)
[ "$got" = "$2" ] || { say "the file doesn't match Kural's signed list"; exit 5; }
pkg=$(dpkg-deb -f "$d/kural.deb" Package 2>/dev/null || true)
[ "$pkg" = kural ] || { say "it is not Kural's package"; exit 6; }

echo ready
go=; read -r go || true
[ "$go" = go ] || { say "Kural didn't close"; exit 7; }
echo going

runs() {   # a Kural of anybody on this computer
  for p in /proc/[0-9]*; do
    case "$(readlink "$p/exe" 2>/dev/null || true)" in /usr/share/kural/kural*) who=${p#/proc/}; return 0 ;; esac
  done
  return 1
}
i=0
while runs; do
  [ $i -lt 120 ] || { say "a Kural was still running (process $who)"; exit 8; }
  sleep 0.5; i=$((i + 1))
done
# Ubuntu may be installing something itself just now: then it waits, two minutes at most
i=0
until /usr/bin/dpkg -i "$d/kural.deb" </dev/null 2>"$d/err"; do
  if [ $i -lt 24 ] && grep -qi 'lock' "$d/err"; then i=$((i + 1)); sleep 5; continue; fi
  say "$(grep -v '^$' "$d/err" | head -n 3 | tr '\n' ' ' | cut -c1-300)"; exit 9
done
