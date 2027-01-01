# Kural 2.0: start here

This is the document for Kural 2.0. Branch: `feat/2.0`. Read it once from top to bottom before you write code.
`CLAUDE.md` and `AGENTS.md` in the root describe **1.x**, the code that is in this repository today. Where they and this folder disagree about 2.0, this folder wins.

**State on 25 December 2026:** the design is finished and can be clicked (`demo/`). Nothing of 2.0 is built yet. The voice mode of 1.3 is already in this branch, because it was cut from `feature/voice-mode`.

## What we build

One app, one window, two forms of the same work:

- **Chat** for ideas: say what should change, see it in the live preview, review, commit.
- **Code** for agentic coding: a complete, unchanged VS Code with its extensions, and the same chat beside it.

Above both: projects as tabs, a Board for everything that works or waits, agents that share a big job, and voice for people who turn it on. Under it: as little change to VS Code as possible, so its extensions and security updates keep coming from Microsoft and nobody has to maintain them here.

**Order of systems, decided by Adithya:** Linux first, until it is solid. Then Mac. Windows later. One exception: a half-day check of the bare frame on the Mac early (step 2), because the risky parts are Mac-only.

## Which file wins

| # | File | For |
|---|---|---|
| 1 | `decisions.md` | What Adithya decided. The last round wins over the rounds above it |
| 2 | `final-design.md` | The specification: look, pages, rules |
| 3 | `demo/` | How it behaves. Click it before you build your part |
| 4 | `features-chat.md`, `features-code.md`, `features-agents.md`, `features-around.md` | Scenarios, failures and exact words. Read the one for your area in full |
| 5 | `vscode-base.md`, `prototype.md` | How the window works, which files of VS Code change, code that already ran |
| 6 | `voice-spec.md`, `migration.md` | Voice, and moving from 1.3 to 2.0 |
| 7 | `audit-core.md`, `audit-features.md`, `audit-build.md` | Which 1.x files to keep, reshape, replace or drop |

Files 4 to 7 are older than 1 to 3 in places. The model router, the voice line across the window, the Mute button, the welcome pages and "Ask" as a mode are gone, wherever they are still mentioned.

To see the demo: `cd docs/2.0/demo && npm install && npm run dev`. `npm run build` makes one HTML file in `dist/`. For `npm run check` run `npx playwright install chromium` once.

## How it is built

```
Electron main (VS Code's own, about 8 small patches) + Kural's frame
 |
 +- ONE window
 |    +- view: Kural UI       title bar, project tabs, chat, changes, board, settings
 |    +- view: project A      a full VS Code workbench with its own extension host
 |    +- view: project B      a full VS Code workbench with its own extension host
 |         (started when Code is opened the first time, unloaded when idle)
 |    +- view: overlay        everything that must lie above the workbench
 |
 +- Kural host                one process for the app, lives longer than any view
      chats, events on disk, worktrees, checkpoints, permissions
      +- claude -p   +- API key   +- codex app-server (ChatGPT, plan B)
 Links: UI <-> host by MessagePort.  Workbench <-> host by a small built-in bridge extension.
```

**Why this way:** three real VSCodium workbenches already ran in one window on Linux, with one changed expression and about 100 lines of helper code. A switch took 86 ms on average. Extensions keep a normal VS Code around them. Numbers and limits: `vscode-base.md` and `prototype.md`.

**The overlay is new and must be proven first.** A native view always lies above page content. In the design, Settings floats over Code, and so do the project list, the Ctrl P box and menus. So Kural needs a transparent view on top that takes clicks only where something is drawn. If that fails on a system, these parts shrink the workbench view while they are open.

### Folders

| Path | What |
|---|---|
| `app/protocol/` | Message types between UI, host and bridge. Only the lead changes them |
| `app/ui/` | Kural's own page: Vue 3 and Vite, as in the demo |
| `app/host/` | The host process. Plain Node, no `vscode` import |
| `bridge/` | The built-in extension: open a file, diff, selection, problems, Tab completion, Ctrl K |
| `patches/kural/` | One patch per hook in VS Code, numbered from 0100 |
| `extension/` | 1.x. It stays working until 2.0 replaces it |

### What comes from the demo, and what doesn't

- **Take:** `src/kit/` (the design system), `src/colors.js`, `src/fonts.css`, `src/parts/`, and the components of Chat, Changes, Board, Project, Settings and the title bar.
- **Replace:** everything in `src/core/` that pretends: jobs, stories, answers, git, pyrun, shell. The components talk to the host instead.
- **Don't take:** `src/views/code/`. It is an imitation of VS Code. The real workbench takes its place.
- `demo/tests/` and "Things to try" are the list of behaviour to check in the real app.

## Who does what

Six areas and one lead. The frame and the engine come first, everything else stands on them. So in steps 1 to 3 only two or three work at the same time.

| Area | Owns | Moves over from 1.x | Main risk |
|---|---|---|---|
| **Lead** | `app/protocol`, merging, tests across areas, this file | | Merging too late |
| **1 Frame** | `patches/kural`, window, workbench views, overlay, build | `scripts/vscode/*`, `prototype.md` | Focus, menus, dead keys, Wayland |
| **2 Engine** | `app/host`: Claude, chats, permissions, checkpoints | `lib/ai/*`, `lib/chat/*` without `index.js`, `permission-policy.js`, `paths.js` | The faults in `audit-core.md`, section 5 |
| **3 Chat** | `app/ui`: chat, chat box, preview, projects, settings | `media/markdown.js`, `timeline.js`, `choices.js`, `lib/browser` | Drifting away from the design |
| **4 Code** | `bridge/`, chat beside the code | `lib/tab`, `lib/edit`, `lib/fix`, `lib/scm`, `lib/explorer` | Doubling what VS Code already has |
| **5 Changes** | Review, undo, commit, pull requests, later agents and Board | `changes.js`, `lib/split`, `lib/agent-review` | Losing somebody's work |
| **6 Voice** | Voice, after the first version runs | `lib/voice-mode`, `lib/voice` | Never tried with a real microphone |

### Worktrees

Every area works in its own worktree and branch and comes back in small pieces. From the repository's folder:

```bash
for a in frame engine chat code changes voice; do
  git worktree add "../kural-2-$a" -b "feat/2.0-$a" feat/2.0
done
```

- The lead merges into `feat/2.0` at least after every finished step. The types in `app/protocol` are merged first, so all work against the same messages.
- Only the frame area builds VS Code. The others start its last good build and load `app/` and `bridge/` from their own worktree, so a change is visible in seconds.
- Each running copy gets its own `--user-data-dir`, `--extensions-dir` and port. Never the folders of the installed Kural.
- Trying Kural by hand in a running copy, and all tests at once: `scripts/kit/README.md`. Releasing: `scripts/release/README.md`.
- One test (`test/paths-runs-later.test.js`) fails when the path of the repository contains `.claude/`, so put worktrees beside the repository.

## Steps

Each step ends with something that can be started and looked at.

| # | Step | Done when |
|---|---|---|
| 0 | **Base.** Build today's VS Code source with `scripts/vscode` on the Linux machine, `npm test` is green | The app starts from our own build |
| 1 | **Messages.** The lead writes `app/protocol`: chats, events, permissions, files changed, projects, bridge. Take the names from the actions in `demo/src/core` | UI and host start against a stand-in |
| 2 | **Frame.** One window, three projects, Chat and Code switch, the overlay. Then the half-day check on the Mac | The list below passes on Linux |
| 3 | **Engine.** One Claude chat through the host: answer, permission, change, checkpoint, undo. It goes on when a view is closed or reloaded | Close Code during an answer, nothing is lost |
| 4 | **Chat and Code form.** The real UI from the demo, project tabs with their states, notifications, chat beside the code | Things to try, group "Chat", works with real files |
| 5 | **Changes.** Review, undo, commit, pull requests over several repos | One job over three repos ends in three pull requests |
| | **First version.** Adithya uses it for real work on Linux | |
| 6 | Agents and Board, split over worktrees | Five past jobs, measured against one agent |
| 7 | Settings, colours, rules, memory, sign-in, API key, ChatGPT | |
| 8 | Voice | Checklist with a real microphone passed |
| 9 | Failures, moving from 1.3, updater, signing, packages | The tests in `migration.md`, section 5 |
| 10 | Mac, then Windows | |

**Step 2 passes when, on Linux (X11 and Wayland):** no second window ever appears in 30 switches; a switch takes under 100 ms without a blank picture; Python and clangd extensions, debugger, terminal and Git work in two projects at once; shortcuts reach only the visible project; German dead keys work right after a switch; quitting with an unsaved file in a hidden project asks first; only the visible project reports `window.state.focused`; Settings floats over Code. The patch stays near 400 lines in 10 files. If the third, fourth, fifth or sixth point fails without a small repair, stop and tell Adithya before you go on.

**VS Code version:** start with the one in `vscode.lock` (1.140), because its source build is known to work here and the prototype ran on it. Going to a current version is a job of its own after step 5 and before any release. The reasons and the steps are in `audit-build.md`, section 6, and `vscode-base.md`, section 7.

## Rules that don't bend

1. **Robots.** Nothing is sent to a machine without a key held by a person, on its card or in its terminal. Not by voice, not in Auto, not by agents, not by a page inside Kural. No agent that builds Kural connects to a real robot or controller; use stand-ins. In Auto the key is asked for what Kural recognises as a machine or another computer; what stays on this computer asks nothing (Adithya, 1 Jan 2027, `decisions.md`). Kural is not a safety system and must never look like one.
2. **Nobody loses work.** None of the faults in `audit-core.md`, section 5, moves over. A chat undoes and commits only what it changed itself. A file somebody edited meanwhile is merged, never overwritten.
3. **`main` is never committed to without a question**, neither by Kural nor by you. The one exception is a chat in Auto, which asks nothing about it (Adithya, 29 Dec 2026). Work only on `feat/2.0` and `feat/2.0-*`. Don't push, open pull requests, tag or release unless Adithya asks for it.
4. **Permissions decide in one place.** `permission-policy.js` moves over with its tests. A new chat starts in Agent until he has chosen Auto himself; from then on in the one of the two he chose last (Adithya, 29 Dec 2026). Reading on a device asks too. One function decides what a secret file is, for every way text or files leave the computer.
5. **Logins belong to Claude Code and Codex.** Kural starts the user's own installed program and never reads, copies or stores its login.
6. **The user's data of 1.x is only read.** 2.0 writes to its own folder. Never run `install.sh --fresh`, `--from-scratch-install` or `scripts/from-scratch.sh` to test something.
7. **No keys or passwords in the repository**, and no release key on the machine that builds this.
8. **The look is measured.** Three flat surfaces, no box in a box, colour only where `final-design.md` allows it, no emoji, short British English.

## How to work

- Read the files for your area, click the demo, then write a short plan before the code. Questions with more than one good answer go to Adithya with two to four options and a recommendation.
- Move code together with its tests. A 1.x test that still describes what 2.0 should do is the specification.
- Test the part you changed. Run everything before a merge into `feat/2.0`, not after every edit.
- Look at every page you build in a small window (900 px) and a large one, dark and light, beside the demo.
- Say plainly what is not tested. "All tests pass" was not enough for 1.x.

## Open questions for Adithya

1. Is the icon with the two branches final?
2. Old Gemini and Ollama chats after the update: readable, with a button "Go on with Claude"?
3. Does every chat get its own copy of the code? Recommended: only when two chats need the same repository.
4. Which commands on a laptop move a robot, for example a Python program that talks to it directly? They belong on the robot card too.
5. May Kural show the limits of a Claude plan? Check Anthropic's current terms before a release.

## First sentence for a new session

> Read docs/2.0/README.md, then start with step 0 and show me your plan.
