#!/usr/bin/env bash
# Writes Kural's changes in build/vscode-src (or build/$KURAL_VSCODE) into patches/kural/*.patch. Kural's is everything that
# differs from VS Code with VSCodium's changes (scripts/vscode/fetch.sh notes that state as .git/kural-base). Every hunk needs a
# comment that says why, with Kural's name in it. Nothing is written when a changed file is in no list below, or when a fresh
# source with these patches would not be this source to the last letter.
#   scripts/app/patches.sh [--check]        --check writes nothing: it fails when patches/kural is not what the source has
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; case "${KURAL_VSCODE:-}" in /*) SRC="$KURAL_VSCODE" ;; *) SRC="$(cd "$ROOT/build" && pwd -P)/${KURAL_VSCODE:-vscode-src}" ;; esac
[ -f "$SRC/.git/kural-base" ] || "$ROOT/scripts/vscode/fetch.sh" --base-for "$SRC" >/dev/null
cd "$SRC"; BASE="$(cat .git/kural-base)"; T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; mkdir "$T/new"
# (an index of its own: new files count too, and his stays as it is)
export GIT_INDEX_FILE="$T/index"; git read-tree "$BASE"; git add -A . 2>/dev/null
# not Kural's: what fetch.sh and build.sh write themselves
git diff --cached --name-only -I'data\.microsoft\.com|0\.0\.0\.0' "$BASE" -- . ':!product.json' ':!.kural-source-stamp' > "$T/names"
while IFS= read -r f; do [ -z "$(git diff --cached -I'data\.microsoft\.com|0\.0\.0\.0' "$BASE" -- "$f" | head -c 1)" ] || echo "$f"; done < "$T/names" | sort > "$T/changed"
: > "$T/listed"
V=src/vs; K=$V/workbench/contrib/kural
write() { # name files...
  local name="$1" out="$T/new/$1.patch"; shift; printf '%s\n' "$@" >> "$T/listed"
  git diff --cached --no-color --no-ext-diff --src-prefix=a/ --dst-prefix=b/ -I'data\.microsoft\.com|0\.0\.0\.0' "$BASE" -- "$@" | sed '/^index [0-9a-f]*\.\.[0-9a-f]*/d' > "$out"
  python3 -I - "$out" <<'P'
import re, sys
text = open(sys.argv[1], encoding="utf-8").read()
for part in re.split(r"(?m)^(?=diff --git )", text)[1:]:
    head, *hunks = re.split(r"(?m)^(?=@@ )", part)
    for h in hunks:
        if not re.search(r"(?mi)^[+-].*kural", h): sys.exit(f"{head.splitlines()[0]}\n{h}\nThis change doesn't say that it is Kural's, and why: add a comment.")
P
  echo "$name: $(grep -c '^+[^+]' "$out" || true) lines added, $(grep -c '^-[^-]' "$out" || true) removed, $(grep -c '^diff' "$out" || true) files"
}
write 0100-one-window src/mainImpl.ts $V/platform/kural/electron-main/kural.ts $V/code/electron-main/app.ts $V/platform/windows/electron-main/windowImpl.ts $V/platform/windows/electron-main/windowsMainService.ts $V/platform/lifecycle/electron-main/lifecycleMainService.ts $V/platform/native/electron-main/nativeHostMainService.ts $V/platform/protocol/electron-main/protocolMainService.ts $V/workbench/services/host/electron-browser/nativeHostService.ts $V/workbench/services/lifecycle/electron-browser/lifecycleService.ts $V/workbench/contrib/terminal/browser/terminalService.ts $V/platform/menubar/electron-main/menubar.ts
write 0105-threads src/main.ts
write 0110-defaults $V/platform/kural/common/defaults.ts $V/code/electron-main/main.ts $V/workbench/workbench.desktop.main.ts
write 0120-workbench $K/electron-browser/bell.contribution.ts $V/workbench/browser/parts/notifications/notificationsCenter.ts $V/base/browser/ui/dialog/dialog.ts $V/platform/quickinput/browser/quickInputList.ts $V/platform/quickinput/browser/quickAccess.ts $V/workbench/browser/parts/views/viewPane.ts $K/electron-browser/ask.contribution.ts $V/workbench/browser/parts/dialogs/dialogHandler.ts $V/platform/quickinput/browser/quickInputController.ts $K/electron-browser/busy.contribution.ts $K/electron-browser/card.contribution.ts $K/electron-browser/media/card.css $V/workbench/services/textfile/common/textFileEditorModel.ts $K/electron-browser/media/kural.css $V/workbench/services/label/common/labelService.ts $V/workbench/browser/parts/globalCompositeBar.ts $V/workbench/contrib/remote/browser/remoteIndicator.ts $V/workbench/contrib/chat/browser/speechToText/chatSpeechToTextService.ts
write 0125-look $V/base/browser/fonts.ts $V/workbench/contrib/scm/browser/scmInput.ts $V/base/common/font.ts $V/base/browser/ui/contextview/contextview.ts $V/base/browser/ui/list/listView.ts $V/base/browser/ui/splitview/paneview.ts $V/workbench/browser/workbench.ts $V/workbench/browser/parts/activitybar/activitybarPart.ts $V/workbench/browser/parts/auxiliarybar/auxiliaryBarPart.ts $V/workbench/browser/parts/sidebar/sidebarPart.ts $V/workbench/browser/parts/statusbar/statusbarPart.ts $V/workbench/browser/parts/panel/panelPart.ts $V/workbench/browser/parts/editor/editorTabsControl.ts
write 0127-branch $V/workbench/contrib/scm/browser/scmViewService.ts $V/workbench/contrib/scm/browser/scmViewPane.ts $V/workbench/contrib/scm/browser/activity.ts
write 0128-tip $V/workbench/services/decorations/browser/decorationsService.ts
write 0130-less $V/platform/kural/common/gone.ts $V/platform/actions/common/actions.ts $V/platform/keybinding/common/keybindingsRegistry.ts $V/workbench/services/preferences/common/preferencesModels.ts $V/workbench/browser/parts/editor/editorParts.ts $V/platform/dialogs/electron-browser/dialog.ts $V/workbench/browser/parts/compositeBar.ts $V/workbench/browser/parts/paneCompositeBar.ts $V/workbench/browser/actions/workspaceActions.ts $V/workbench/browser/actions/developerActions.ts $V/workbench/contrib/files/browser/fileActions.contribution.ts $V/workbench/contrib/update/browser/update.contribution.ts
write 0135-trust $V/workbench/services/workspaces/common/workspaceTrust.ts $V/workbench/contrib/workspace/browser/workspace.contribution.ts
write 0140-ask $K/browser/find.ts $K/browser/media/find.css $V/workbench/contrib/search/browser/searchView.ts $V/workbench/contrib/search/browser/searchActionsBase.ts
write 0145-terminal $V/workbench/services/suggest/browser/simpleCompletionModel.ts $V/workbench/contrib/terminalContrib/suggest/browser/terminalSuggestAddon.ts $V/workbench/contrib/terminalContrib/suggest/browser/terminal.suggest.contribution.ts
sort -u "$T/listed" -o "$T/listed"; left="$(comm -23 "$T/changed" "$T/listed")"
[ -z "$left" ] || { echo "In no patch, add them above:"; echo "$left"; exit 1; } >&2
# the proof: these patches, one after the other on that state, give exactly this source
want="$(git write-tree)"; export GIT_INDEX_FILE="$T/again"; git read-tree "$BASE"
for p in "$T/new"/*.patch; do git apply --cached --whitespace=nowarn "$p" || { echo "$(basename "$p") doesn't apply on VS Code with VSCodium's changes. Nothing was written." >&2; exit 1; }; done
off="$(git diff --name-only "$(git write-tree)" "$want" -- . ':!product.json' ':!.kural-source-stamp' | while IFS= read -r f; do [ -z "$(git diff -I'data\.microsoft\.com|0\.0\.0\.0' "$(git write-tree)" "$want" -- "$f" | head -c 1)" ] || echo "$f"; done)"
[ -z "$off" ] || { echo "The patches don't give this source, nothing was written:"; echo "$off"; exit 1; } >&2
if [ "${1:-}" = --check ]; then diff -r -x README.md "$T/new" "$ROOT/patches/kural" && echo "patches/kural is what the source has"; exit; fi
for p in "$T/new"/*.patch; do cmp -s "$p" "$ROOT/patches/kural/$(basename "$p")" || cp "$p" "$ROOT/patches/kural/"; done
