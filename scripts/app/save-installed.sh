#!/usr/bin/env bash
# Packs the Kural 1.x that is installed on this computer back into a .deb, so that one command brings it back after Kural 2:
#   scripts/app/save-installed.sh
# -> build/packages/kural_<version>_amd64.deb. It only reads: the files of the package (dpkg's own list), what was added in
# /usr/share/kural since, and the package's scripts. No root needed; a file you may not read is named and ends it.
# KURAL_DPKG: another dpkg database folder, KURAL_ROOT: another "/" (both for tests).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; case "${1:-}" in -h|--help) sed -n '2,6s/^# \{0,1\}//p' "$0"; exit 0;; esac
export LC_ALL=C.UTF-8
DB="${KURAL_DPKG:-/var/lib/dpkg}"; FROM="${KURAL_ROOT:-}"; Q=(dpkg-query --admindir="$DB")
VER="$("${Q[@]}" -W -f='${Version}' kural 2>/dev/null)" || { echo "The package kural isn't installed here." >&2; exit 1; }
case "${VER#*:}" in 1.*) ;; *) echo "The installed Kural is ${VER#*:}, not a 1.x: nothing to keep a way back to." >&2; exit 1;; esac
OUT="$ROOT/build/packages"; mkdir -p "$OUT"; R="$(mktemp -d "$OUT/.stage.XXXXXX")"; L="$R.list"; trap 'rm -rf "$R" "$L"' EXIT; chmod 755 "$R"; mkdir "$R/DEBIAN"

"${Q[@]}" -L kural | grep -v '^/\.$' > "$L"
MISSING=0; while IFS= read -r f; do p="$FROM$f"
  if [ ! -e "$p" ] && [ ! -L "$p" ]; then echo "Gone since it was installed: $f" >&2; MISSING=1
  elif [ ! -L "$p" ] && [ ! -r "$p" ]; then echo "You may not read $f" >&2; MISSING=2; fi
done < "$L"
[ "$MISSING" = 2 ] && { echo "Nothing was packed." >&2; exit 1; }
# added later, for example by ./install.sh --ext: it is part of the Kural you run
EXTRA="$(comm -13 <(sort "$L") <(find "$FROM/usr/share/kural" \( -type f -o -type l \) -readable | sed "s#^$FROM##" | sort))"
[ -n "$EXTRA" ] && { echo "$EXTRA" >> "$L"; echo "Also packed, $(echo "$EXTRA" | wc -l) files that were added after the installation."; }
while IFS= read -r f; do if [ -e "$FROM$f" ] || [ -L "$FROM$f" ]; then printf '%s\n' "${f#/}"; fi; done < "$L" | tar -C "${FROM:-/}" --no-recursion --verbatim-files-from -cf - -T - | tar -C "$R" -xpf -
if [ -u "$FROM/usr/share/kural/chrome-sandbox" ]; then chmod 4755 "$R/usr/share/kural/chrome-sandbox"; fi

"${Q[@]}" -s kural | awk '/^Status:/{next} /^Conffiles:/{skip=1; next} skip && /^ /{next} {skip=0; print} ' | sed '/^$/d' > "$R/DEBIAN/control"
for s in preinst postinst prerm postrm; do if [ -f "$DB/info/kural.$s" ]; then cp "$DB/info/kural.$s" "$R/DEBIAN/$s"; chmod 755 "$R/DEBIAN/$s"; fi; done
(cd "$R" && find . -path ./DEBIAN -prune -o -type f -printf '%P\0' | sort -z | xargs -0 md5sum > DEBIAN/md5sums)
# what differs from what was installed
if [ -f "$DB/info/kural.md5sums" ]; then
  CHANGED="$(join -t $'\t' <(sed 's/^\([0-9a-f]*\)  \(.*\)$/\2\t\1/' "$DB/info/kural.md5sums" | sort -t $'\t' -k1,1) <(sed 's/^\([0-9a-f]*\)  \(.*\)$/\2\t\1/' "$R/DEBIAN/md5sums" | sort -t $'\t' -k1,1) | awk -F'\t' '$2 != $3 {print $1}')"
  if [ -n "$CHANGED" ]; then echo "Changed since the installation, packed as they are now:"; echo "$CHANGED" | sed 's/^/  /' | head -20; else echo "Every file is as it was installed."; fi
fi
DEB="$OUT/kural_${VER#*:}_amd64.deb"
echo "Packing, about a minute ..."
dpkg-deb --root-owner-group -Zzstd -b "$R" "$DEB.part" >/dev/null && mv "$DEB.part" "$DEB"
echo "Kept: $DEB"
echo "Back to it, with every Kural closed:  sudo apt install --allow-downgrades \"$DEB\""
