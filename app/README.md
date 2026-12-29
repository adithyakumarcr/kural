# app/: how to build a part of Kural 2.0

Read this first, then `protocol/README.md`, the file of your area, and only the parts of `docs/2.0` your task names.

| Folder | Owner | What |
|---|---|---|
| `protocol/` | lead | the messages. Nobody else edits it |
| `host/host.js`, `host/core/` | lead | the skeleton of the host: state, chats on disk, areas |
| `host/main.js`, `host/claude/` | engine | the process inside Electron, Claude, permissions, chat actions |
| `host/projects/` | code | projects, repos, files, the app for the preview, the socket of the bridge |
| `host/changes/` | changes | who changed what, undo, commit, push |
| `host/voice/` | voice | voice mode, a conversation: hearing and speaking on this computer, a quick talker (Haiku) that answers and gives work to the chat, the words that steer the app; only a clear yes allows what a card asks, and nothing for a machine |
| `host/devices/` | devices | other computers over SSH: look, add, terminal, desktop, the tools a chat gets there. What may run decides `host/claude/policy/computer.js` |
| `host/shortcuts/` | plugs | the user's own "/name" texts for messages; `fromOld(list)` brings those of 1.x over, once |
| `host/skills/` | skills | skills and connectors of Claude Code: what there is, what is switched off in Kural, adding and signing in, and what a chat gets of them. Skills from other places: `shelf.js` (the collections, skills.sh), `repo.js` (out of a repository, nothing checked out or run), `bring.js` (add, update) |
| `host/plugins/` | plugs | plugins of Claude Code and Codex, through the programs' own commands; what one brings and runs, read before it is installed |
| `host/roles/` | roles | who answers in a chat or works as an agent: the ready made ones, his own, those in `.kural/roles/*.md` of a trusted project, and the texts a chat gets from them. A role only makes the mode stricter |
| `host/rules/` | rules | what always holds for a project: his own rules (`rules.json`), those in `.kural/rules` and `.cursor/rules` of a trusted folder, CLAUDE.md and AGENTS.md for the AI that does not read them itself, and what a chat hears of them. A rule never frees a permission |
| `host/ai/` | ai | ChatGPT (`codex`) and Gemini (`agy`) beside Claude: found, added, signed in and out, their limits; the tool `ask_other_ai` a chat gets. Who can do what: `table.js`. It asks always, in every mode: `host/claude/policy/other.js` |
| `ui/` | chat | the page, except the folders below |
| `ui/src/views/changes/`, `ui/src/views/Board.vue` | changes | review, commit page, the Board (off: `BOARD` in `protocol/messages.mjs`) |
| `frame/` + `../patches/kural/` + `../scripts/app/` | frame | the window |
| `../bridge/` | code | the extension in each workbench |

## Commands

- `node --test app/<folder>/test/` runs your tests. `npm run test:fast` in the root runs all of 1.x in 20 s; only when you touched `extension/` or `scripts/`.
- `scripts/app/start.sh` starts the finished program with its own data, the way the owner does. Our copies run with `--no-sandbox`: a plain start from a normal terminal needs this script (Ubuntu refuses the sandbox).
- `scripts/app/dev.sh --display :NN --port PPPP --fresh -- <folder>` starts VS Code from the transpiled source with its own data (10 s). `scripts/app/transpile.sh` after a change in VS Code's source (4 s, frame area only).
- The demo runs at http://localhost:5199 (built from `docs/2.0/demo`). It is the picture to match.
- A page can be looked at with Playwright's Chromium: `import { chromium } from "playwright"` is not installed; use `/usr/bin/google-chrome --headless=new --remote-debugging-port=…` or `~/.cache/ms-playwright/chromium-1223/chrome-linux*/chrome` with a small CDP script, or `npx playwright@<version of the demo>`.

## Rules

- Work only in your own worktree and your own folders. Need something from another area: say it in your report, and stand in for it meanwhile.
- Small commits on your branch as soon as something works. No push, no pull request, never `main`. The lead merges.
- Never touch the installed Kural (`/usr/share/kural`, `~/.config/Kural`, `~/.kural*`), and never use its data. Stop only processes you started, by id; no `pkill` by name. No sudo. No connection to devices on the network.
- NEVER start a copy or a dialog with the desktop's message bus (DBUS_SESSION_BUS_ADDRESS) or DISPLAY=:1: file dialogs and notifications then open on the user's real screen. dev.sh gives each copy a bus of its own; in your own scripts use `env -u DBUS_SESSION_BUS_ADDRESS dbus-run-session -- …`.
- The system's file dialog shows the user's private folders: no screenshot of it, type the path.
- Every test copy has its own `--user-data-dir` and `--extensions-dir`. Stop it when you are done. At most one app and one browser at a time per agent, commands with `nice`, at most 6 threads each.
- No command longer than a minute; long ones in the background.
- Code: plain JavaScript, few files, few dependencies, a comment that says why where it is not clear. No emoji. Texts in the page: short British English as in `docs/2.0/features-*.md`. No dead buttons: what doesn't work yet is not shown.
- Rules that don't bend: `docs/2.0/README.md`, section "Rules that don't bend". Real Claude requests only where your task says so, with Haiku.
- Report at the end in at most 25 lines: what works and how you saw it, what is not tested, what you need from others, messages you miss in `protocol/`.
