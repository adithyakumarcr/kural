# Stands for OpenAI's and Google's installers: ai-install.sh <codex|agy> <where> <the stand-in>. $FAKE_AI/<name>/noinstall: what it says when it fails
echo "Downloading $1"; sleep 4; [ -e "$FAKE_AI/$1/noinstall" ] && { cat "$FAKE_AI/$1/noinstall" >&2; exit 1; }
rm -f "$FAKE_AI/$1/old"; printf '#!/bin/sh\nexec node "%s" "$@"\n' "$3" > "$2.new"; chmod +x "$2.new"; mv "$2.new" "$2"; echo "Installed"
