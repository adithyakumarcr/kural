# Stands for Anthropic's installer: claude-install.sh <where> <the stand-in>. FAKE_DIR/noinstall: what it says when it fails. FAKE_DIR/waitlogin: so many seconds the browser is open
echo "Downloading Claude Code"; sleep 5; [ -e "$FAKE_DIR/noinstall" ] && { cat "$FAKE_DIR/noinstall" >&2; exit 1; }
printf '#!/bin/sh\n[ "$1 $2" = "auth login" ] && [ -e "$FAKE_DIR/waitlogin" ] && sleep $(cat "$FAKE_DIR/waitlogin")\nexec node "%s" "$@"\n' "$2" > "$1.new"; chmod +x "$1.new"; mv "$1.new" "$1"; echo "Installed"
