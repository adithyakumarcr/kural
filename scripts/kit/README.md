# The kit: trying Kural 2 by hand in a running copy

Linux only. Needs Xvfb, openbox, xdotool, scrot, python3 with Pillow, and a build (`docs/2.0/README.md`). A copy has its own data, screen and port; it never
touches the installed Kural, your accounts or your sound. Everything it writes goes to `build/` (not in Git).

    bash <<'E'
    AREA=mine; . scripts/kit/kit.sh
    screen; sample; app --fresh -- $SAMPLE/weld-cell/weld-module
    hit '/^Open$/'; sleep 2; hit '/^Yes, I trust/'; sleep 2
    say "say hello"; shot one; bye; screen_off
    E

- `app` starts the source of this folder; `KURAL_BIN=<folder of a finished program> HOW=--app` before `. kit.sh` takes that program. `bye` closes the copy, `screen_off` at the very end.
- After a change in `app/ui`: `(cd app && npm run build)`, then ctrl+shift+r in the copy. In `app/host`, `app/frame`, `bridge`: `bye`, `app`.
- `hit '/words of a button/'` is a real click on it. `click X Y [button]`, `drag X1 Y1 X2 Y2` (`HOLD=1` keeps the button down), `key`, `type_ "text"`, `say "message to the chat"`.
- `shot name [x0,y0,x1,y1 [zoom]]` writes `build/shots/kit-<area>/name.png`, `sheet out a b c` puts pictures together. `page "JS"` and `code "JS"` look into Kural's page and the editor.
- Claude is a stand-in that does what the message says: see the head of `app/host/claude/test/fake-claude.js`. `say "tell <path>/scripts/kit/answer.md"` gives an answer with a picture, a list and a table. `KURAL_CLAUDE=` (empty) takes the real one.

| File | For |
|---|---|
| `tests.sh [label]` | all tests, 3 minutes |
| `frame.sh` | the AI's browser page in real Electron, 2 minutes |
| `quick-claude.js` | a Claude that also answers Ctrl+K, Tab and the commit message (`KURAL_CLAUDE=`) |
| `web.mjs` | made-up websites, good and bad, for the AI's browser |
| `forge/`, `gitsrv/` | stand-ins for `gh`, ssh to GitHub and a Git server over https |
| `update.js` | a GitHub of our own, to try updates with faults |
| `old13.js` | the data of a made-up Kural 1.3, for the move to 2 |
| `claude-install.sh`, `ai-install.sh` | stand-ins for the installers of Claude Code, Codex and Antigravity |
| `tab-bench.mjs` | how fast and how good Tab completion is, with a local model |
| `voice/voice.sh` | talking to a copy with a made-up microphone |
| `dragsrc.py`, `wordmerge.py` | files to drag into a copy; merging long lines word by word |

Releases: `scripts/release/README.md`.
