#!/usr/bin/env bash
# Makes the Ubuntu package of Kural 2.0 from a finished app (scripts/app/build.sh). The app folder is only read.
#   scripts/app/make-deb.sh [app folder]        default: build/kural-2/linux-x64
# -> build/packages/kural_2.0.0-alpha.6+1.140.06880_amd64.deb and its list of parts. The version is app/package.json's, as
# package.py wrote it into the app. It is the package "kural", so installing it REPLACES Kural 1.3
# in /usr/share/kural. Before that, keep a way back: scripts/app/save-installed.sh. No data of anybody is touched: Kural 2
# keeps its own (~/.config/Kural 2, ~/.kural-2) and only reads 1.x's.
# KURAL_PACKAGES: another folder for the result.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; case "${1:-}" in -h|--help) sed -n '2,9s/^# \{0,1\}//p' "$0"; exit 0;; esac
APP="$(cd "${1:-$ROOT/build/kural-2/linux-x64}" 2>/dev/null && pwd -P)" || { echo "There is no built app: scripts/app/build.sh, or name its folder." >&2; exit 1; }
[ -x "$APP/kural-2" ] && [ -f "$APP/resources/app/product.json" ] || { echo "$APP is not a built Kural 2 (no kural-2 in it)." >&2; exit 1; }
read -r VERSION CODE < <(python3 -I -c 'import json,sys; p=json.load(open(sys.argv[1])); print(p["kural"]["version"], p["version"])' "$APP/resources/app/product.json")
VER="$(echo "$VERSION" | sed 's/-/~/')+$CODE"          # "~" sorts before the final version, so apt later upgrades the alpha to it
OUT="${KURAL_PACKAGES:-$ROOT/build/packages}"; mkdir -p "$OUT"; R="$(mktemp -d "$OUT/.stage.XXXXXX")"; trap 'rm -rf "$R"' EXIT; chmod 755 "$R"
A="$R/usr/share/kural"; mkdir -p "$A" "$R/DEBIAN" "$R/usr/share/applications" "$R/usr/share/pixmaps" "$R/usr/share/mime/packages" "$R/usr/share/bash-completion/completions" "$R/usr/share/zsh/vendor-completions"
cp -a "$APP/." "$A/"
ln -s kural-2 "$A/kural"      # 1.x's updater starts /usr/share/kural/kural after the installation
# The window is named after these: with "kural" the dock shows one icon, and the one pinned for 1.3 stays
python3 -I - "$A/resources/app" <<'PY'
import json, sys
for name, keys in (("product.json", {"linuxDesktopName": "kural", "linuxIconName": "kural"}), ("package.json", {"desktopName": "kural.desktop"})):
    p = f"{sys.argv[1]}/{name}"; d = json.load(open(p, encoding="utf-8")); d.update(keys)
    json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
PY
sed -i 's#/usr/share/kural-2#/usr/share/kural#g' "$A/bin/kural-2"

cat > "$R/usr/share/applications/kural.desktop" <<'EOT'
[Desktop Entry]
Name=Kural
Comment=Code editor where you say what should change
GenericName=Text Editor
Exec=/usr/share/kural/kural-2 %F
Icon=kural
Type=Application
StartupNotify=false
StartupWMClass=kural
Categories=TextEditor;Development;IDE;
MimeType=text/plain;inode/directory;application/x-kural-workspace;
Keywords=claude;kural;vscode;editor;ai;
EOT
# (no URL handler: Kural 2 opens no kural:// addresses)
python3 - "$A/resources/app/resources/linux/code.png" "$R/usr/share" <<'PY'
import os, sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA"); share = sys.argv[2]
for s in (16, 24, 32, 48, 64, 128, 256, 512):
    d = f"{share}/icons/hicolor/{s}x{s}/apps"; os.makedirs(d, exist_ok=True); im.resize((s, s), Image.LANCZOS).save(f"{d}/kural.png")
im.save(f"{share}/pixmaps/kural.png")
PY
SRC="$ROOT/build/${KURAL_VSCODE:-vscode-src}/resources"
if [ -f "$SRC/completions/bash/code" ]; then
  sed "s/@@APPNAME@@/kural/g" "$SRC/completions/bash/code" > "$R/usr/share/bash-completion/completions/kural"
  sed "s/@@APPNAME@@/kural/g" "$SRC/completions/zsh/_code" > "$R/usr/share/zsh/vendor-completions/_kural"
  sed -e "s/@@NAME@@/kural/g" -e "s/@@NAME_LONG@@/Kural/g" "$SRC/linux/code-workspace.xml" > "$R/usr/share/mime/packages/kural-workspace.xml"
else
  echo "Note: no VS Code source in build/vscode-src, so no shell completions and no file type for .code-workspace." >&2
  rmdir "$R/usr/share/bash-completion/completions" "$R/usr/share/bash-completion" "$R/usr/share/zsh/vendor-completions" "$R/usr/share/zsh" "$R/usr/share/mime/packages" "$R/usr/share/mime"
fi

# The new files would be swapped under a Kural 2 that runs, and it would fall apart while he works in it. Only under a Kural 2:
# the updater of 1.x runs dpkg while 1.x (/usr/share/kural/kural) is still open, and closes it right afterwards.
cat > "$R/DEBIAN/preinst" <<'EOT'
#!/bin/sh
set -e
if [ "$1" = "install" ] || [ "$1" = "upgrade" ]; then
  for p in /proc/[0-9]*; do
    case "$(readlink "$p/exe" 2>/dev/null || true)" in
      /usr/share/kural/kural-2*) echo "Close Kural first, then install again. (It still runs: process ${p#/proc/}.)" >&2; exit 1;;
    esac
  done
fi
exit 0
EOT
# The sandbox: chrome-sandbox as root, and on Ubuntu 24.04 an AppArmor profile that allows user namespaces (as Chrome and VS Code do)
cat > "$R/DEBIAN/postinst" <<'EOT'
#!/bin/sh
set -e
ln -sfn /usr/share/kural/bin/kural-2 /usr/bin/kural
ln -sfn /usr/share/kural/bin/kural-2 /usr/bin/kural-2
chown root:root /usr/share/kural/chrome-sandbox
chmod 4755 /usr/share/kural/chrome-sandbox
if command -v apparmor_status >/dev/null 2>&1 && apparmor_status --enabled 2>/dev/null; then
  P=/etc/apparmor.d/kural
  printf '# Kural: allows everything, and gives the program the user namespaces its sandbox needs\nabi <abi/4.0>,\ninclude <tunables/global>\n\nprofile kural "/usr/share/kural/kural-2" flags=(unconfined) {\n  userns,\n\n  include if exists <local/kural>\n}\n' > "$P.new"
  # an older AppArmor knows no "abi/4.0": then there is nothing to allow either
  if apparmor_parser --skip-kernel-load "$P.new" >/dev/null 2>&1; then mv "$P.new" "$P"; apparmor_parser --replace --write-cache --skip-read-cache "$P" || true; else rm -f "$P.new"; fi
fi
command -v update-desktop-database >/dev/null && update-desktop-database -q || true
command -v update-mime-database >/dev/null && update-mime-database /usr/share/mime || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t /usr/share/icons/hicolor || true
exit 0
EOT
# (also when going back to an older Kural: its own postinst sets /usr/bin/kural again)
cat > "$R/DEBIAN/prerm" <<'EOT'
#!/bin/sh
set -e
rm -f /usr/bin/kural-2
exit 0
EOT
cat > "$R/DEBIAN/postrm" <<'EOT'
#!/bin/sh
set -e
if [ "$1" = "remove" ] || [ "$1" = "purge" ]; then
  rm -f /usr/bin/kural
  if [ -f /etc/apparmor.d/kural ]; then command -v apparmor_parser >/dev/null && apparmor_parser --remove /etc/apparmor.d/kural || true; rm -f /etc/apparmor.d/kural; fi
fi
command -v update-desktop-database >/dev/null && update-desktop-database -q || true
exit 0
EOT
chmod 755 "$R"/DEBIAN/preinst "$R"/DEBIAN/postinst "$R"/DEBIAN/prerm "$R"/DEBIAN/postrm
chmod -R go-w "$R"; chmod 4755 "$A/chrome-sandbox"

LIBC="$(python3 -I "$ROOT/scripts/app/needs.py" "$A")"      # a package built on a new Ubuntu says that it doesn't run on an old one
# The rest is what 1.3 needed (VS Code's own list for x64): a new package would stop an update half way
DEPENDS="ca-certificates, libasound2t64 (>= 1.2.12) | libasound2 (>= 1.0.17) | liboss4-salsa-asound2, libatk-bridge2.0-0 (>= 2.5.3), libatk1.0-0 (>= 2.11.90), libatspi2.0-0 (>= 2.9.90), $LIBC, libcairo2 (>= 1.6.0), libcups2 (>= 1.6.0), libcurl3-gnutls | libcurl3-nss | libcurl4 | libcurl3, libdbus-1-3 (>= 1.9.14), libexpat1 (>= 2.1~beta3), libgbm1 (>= 17.1.0~rc2), libglib2.0-0 (>= 2.39.4), libgtk-3-0 (>= 3.9.10) | libgtk-4-1, libnspr4 (>= 2:4.9-2~), libnss3 (>= 2:3.30), libpango-1.0-0 (>= 1.14.0), libudev1 (>= 183), libx11-6 (>= 2:1.4.99.1), libxcb1 (>= 1.9.2), libxcomposite1 (>= 1:0.4.4-1), libxdamage1 (>= 1:1.1), libxext6, libxfixes3, libxkbcommon0 (>= 0.5.0), libxkbfile1 (>= 1:1.1.0), libxrandr2, xdg-utils (>= 1.0.2)"
(cd "$R" && find usr -type f -print0 | sort -z | xargs -0 md5sum > DEBIAN/md5sums)
cat > "$R/DEBIAN/control" <<EOT
Package: kural
Version: 1:$VER
Section: devel
Priority: optional
Architecture: amd64
Depends: $DEPENDS
Recommends: libvulkan1, curl
Conflicts: claude-vs, claudex
Replaces: claude-vs, claudex
Installed-Size: $(du -sk "$R/usr" | cut -f1)
Maintainer: Adithya Chinnakkonda <50017783+adithyakumarcr@users.noreply.github.com>
Description: Kural - say what should change
 Kural 2: projects with their chats and code in one window, with Claude
 through your own Claude Code. A test version.
EOT
DEB="$OUT/kural_$VERSION+${CODE}_amd64.deb"      # with "-": 1.x's updater refuses "~" in a file name, and GitHub changes it
echo "Packing, about a minute ..."
dpkg-deb --root-owner-group -Zzstd -b "$R" "$DEB.part" >/dev/null && mv "$DEB.part" "$DEB"
python3 -I "$ROOT/scripts/sbom.py" "$OUT/kural-$VERSION-linux-x64.cdx.json" --app-root "$APP/resources/app" --platform linux-x64
echo "Built: $DEB"
echo "Install, with every Kural closed:  sudo apt install \"$DEB\""
