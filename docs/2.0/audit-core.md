# Kural CORE audit (24 Dec 2026)

Code read: `feature/voice-mode`, `extension/` (2e81075) and `git diff origin/main...origin/multi-agent-mode` (24be2c3).
"multi:" before a path = the multi worktree. Paths are relative to `extension/`. "Tested" = I ran a small script against the real module.

## 1. Every file

`vscode`: found by command (`require("vscode")` in the file). "indirect" = only through another file.

| File | Lines | vscode | Verdict | Job | Why / note |
|---|---:|---|---|---|---|
| extension.js | 497 | yes | REPLACE | Starts everything: builds 7 Claude/brain sessions, wires 10 fields onto the chat by hand | Composition by mutation (`chat.x = …`); a new shell needs its own |
| lib/chat/index.js | 3449 | yes | REPLACE | Chat panel: tabs, panes, processes, permissions, routing, history, handoff | God file (part 2). Move its rules into ~8 core modules; its tests are the spec |
| lib/chat/changes.js | 137 | yes | KEEP BUT RESHAPE | Checkpoints: snapshot, review, undo | Right idea; loses changes (D1, D3), keeps every snapshot in memory |
| lib/chat/tab-editor.js | 31 | yes | DROP | Chat tab as a custom editor | Trick for the VS Code webview only |
| lib/chat/archive.js | 185 | no | KEEP BUT RESHAPE | History on disk, one file per chat | Safe writes, good; whole chat rewritten, sync, last writer wins (D10, D11) |
| lib/chat/trim.js | 21 | no | DROP | Shortens the copy kept in workspaceState | Only needed because state is stored twice |
| lib/chat/guide.js | 498 | no | KEEP BUT RESHAPE | What Kural can do, sent with every chat | Text describes the 1.x UI; 53,230 characters in every cloud chat (about 13k tokens): load on demand |
| lib/chat/prompts.js | 147 | no | KEEP AS IS | Mode and mood instructions |  |
| lib/chat/permission-policy.js | 207 | no | KEEP AS IS | allow / ask / deny decision | Best file in the core: one pure function with a test table |
| lib/chat/side.js | 157 | no | KEEP AS IS | Side question under an answer | Dependencies passed in |
| lib/chat/notify.js | 167 | no | KEEP AS IS | System notifications | Dependencies passed in |
| lib/chat/attachments.js | 117 | no | KEEP AS IS | Files added to a message |  |
| lib/chat/tickets.js | 164 | indirect | KEEP BUT RESHAPE | Jira search through Claude | Imports `vscode` through `ai/claude.js`; Claude only |
| lib/chat/atlassian.js | 26 | no | KEEP AS IS | Which Jira tools only read |  |
| lib/chat/title.js | 70 | no | KEEP AS IS | Short chat titles |  |
| lib/chat/shortcuts.js | 66 | no | KEEP AS IS | Your /shortcuts |  |
| lib/chat/project.js | 58 | no | KEEP AS IS | Reads CLAUDE.md files |  |
| lib/chat/slash.js | 54 | no | KEEP AS IS | The "/" list |  |
| lib/chat/handoff-store.js | 41 | no | KEEP AS IS | Full record for a handoff |  |
| lib/chat/awake.js | 40 | no | KEEP AS IS | Keeps a Mac awake |  |
| lib/chat/fork.js | 32 | no | KEEP AS IS | Fork a chat |  |
| lib/ai/claude.js | 542 | yes | KEEP BUT RESHAPE | Claude Code process + warm one-question sessions | Needs `vscode` only for `claudePath`; split provider / session / finder; D2, D5 |
| lib/ai/codex.js | 1012 | no | KEEP BUT RESHAPE | Codex: find, log in, limits, agent | 4 jobs in one file; D9 |
| lib/ai/agy.js | 912 | no | KEEP BUT RESHAPE | Gemini: find, log in, limits, agent | 4 jobs in one file; id map written unlocked |
| lib/ai/agy-gate-host.js | 277 | no | KEEP AS IS | Approval gate for Gemini (host) | Fails closed; private socket and token |
| lib/ai/agy-gate.js | 134 | no | KEEP AS IS | Approval gate for Gemini (hook) | Fails closed |
| lib/ai/index.js | 185 | yes | KEEP BUT RESHAPE | Provider list, makeAgent, fallback | Contract lives here, only in comments (part 3) |
| lib/ai/engine.js | 304 | no | KEEP AS IS | Own agent loop for Ollama |  |
| lib/ai/tools.js | 190 | no | KEEP BUT RESHAPE | Read/Edit/Grep/Bash for the own engine | Grep and Glob are sync in the extension host (D12) |
| lib/ai/danger.js | 249 | no | KEEP AS IS | Dangerous command list | A seat belt, and it says so |
| lib/ai/ollama.js | 199 | no | KEEP AS IS | Ollama models | Header comment is stale (says the chat uses Claude Code for local models) |
| lib/ai/ollama-install.js | 280 | no | KEEP AS IS | Installs Ollama |  |
| lib/ai/install.js | 209 | no | KEEP AS IS | Installs the CLIs |  |
| lib/ai/clis.js | 83 | no | KEEP AS IS | Description of Codex and Gemini |  |
| lib/ai/claude-checks.js | 146 | no | KEEP AS IS | Version, login, test request |  |
| lib/ai/claude-setup.js | 69 | no | KEEP AS IS | Watches Claude Code setup files |  |
| lib/ai/connectors.js | 139 | no | KEEP AS IS | List / add / remove MCP servers |  |
| lib/ai/connector-catalog.js | 239 | no | KEEP AS IS | Connector catalog |  |
| lib/ai/connectors-off.js | 35 | no | KEEP AS IS | Connectors switched off |  |
| lib/ai/usage.js | 163 | no | KEEP AS IS | Limits and tokens hub | Global state, small |
| lib/ai/usage-switch.js | 49 | no | KEEP AS IS | Switch AI near a limit |  |
| lib/ai/names.js | 52 | no | KEEP AS IS | Account names |  |
| lib/ai/killtree.js | 24 | no | KEEP AS IS | Stop a process and its children | Codex does not use it |
| lib/ai/model-policy.js | 5 | no | KEEP AS IS | Excluded models |  |
| lib/split/agent.js | 273 | no | KEEP BUT RESHAPE | Multi-agent run (343 on multi branch) | Good design; limits and bugs in part 4 |
| lib/split/worktrees.js | 149 | no | KEEP BUT RESHAPE | Git worktrees, merge (158 on multi) | D7, D8, D14 |
| lib/split/plan.js | 62 | no | KEEP AS IS | Plan prompts and parser (97 on multi) |  |
| lib/router/policy.js | 231 | no | KEEP AS IS | Picks the model |  |
| lib/router/index.js | 125 | no | KEEP AS IS | Router front |  |
| lib/router/client.js | 191 | no | KEEP AS IS | Helper model through Ollama |  |
| lib/router/journal.js | 185 | no | KEEP AS IS | Conversation record for a handoff | Key asset for switching AI |
| lib/router/learn.js | 62 | no | KEEP AS IS | Learns from your corrections |  |
| lib/router/words.js | 67 | no | KEEP AS IS | Word classifier |  |
| lib/router/words-model.json | 1 | no | KEEP AS IS | Its weights (1 long line) |  |
| lib/router/examples.json | 277 | no | KEEP AS IS | Training examples |  |
| lib/router/panel.js | 214 | yes | REPLACE | Bottom panel with a slider | 1.x webview UI |
| lib/router/retrieve.js | 100 | yes | KEEP BUT RESHAPE | Local code search for context | Put open editors and search behind an interface |
| lib/agent-review/core.js | 307 | no | KEEP AS IS | Diff and findings |  |
| lib/agent-review/run.js | 110 | no | KEEP AS IS | Read-only reviewer |  |
| lib/agent-review/index.js | 130 | yes | KEEP BUT RESHAPE | Comments in the editor | Thin VS Code adapter |
| lib/rules/core.js | 230 | no | KEEP AS IS | .kural/.cursor rules |  |
| lib/rules/index.js | 70 | yes | KEEP BUT RESHAPE | Two commands | Thin VS Code adapter |
| lib/enhance/index.js | 237 | no | KEEP AS IS | Improves a prompt |  |
| lib/enhance/repo-tools.js | 277 | no | KEEP AS IS | Read-only repo tools, no secrets |  |
| lib/enhance/repo-mcp.js | 52 | no | KEEP AS IS | The same over MCP |  |
| lib/enhance/system-prompt.md | 58 | no | KEEP AS IS | Its prompt |  |
| lib/fix/core.js | 69 | no | KEEP AS IS | Problem to text |  |
| lib/fix/index.js | 136 | yes | KEEP BUT RESHAPE | Light bulb, status bar | Thin VS Code adapter |
| media/chat.js | 2025 | no | REPLACE | Chat page | One closure, second copy of the state, hand-made DOM |
| media/chat.css | 747 | no | REPLACE | Chat look | New design |
| media/chat-columns.js | 235 | no | REPLACE | Chats side by side | New layout |
| media/chat-icon.svg | 4 | no | REPLACE | Icon | New brand |
| media/markdown.js | 215 | no | KEEP AS IS | Markdown to blocks | Escaped, tested, no dependencies |
| media/timeline.js | 83 | no | KEEP AS IS | Thinking timeline |  |
| media/choices.js | 160 | no | KEEP BUT RESHAPE | Question cards | Logic fine, DOM parts change |
| media/split.js | 92 | no | KEEP BUT RESHAPE | Plan card (85 on multi) | Logic fine, DOM parts change |

**Totals (76 files, 18,835 lines)**

| Verdict | Files | Lines | Share |
|---|---:|---:|---:|
| KEEP AS IS (no vscode import) | 50 | 6,677 | 35 % |
| KEEP BUT RESHAPE | 17 | 4,935 | 26 % |
| REPLACE | 7 | 7,171 | 38 % |
| DROP | 2 | 52 | 0.3 % |

Only 11 of the 65 JS files outside `media/` import `vscode` directly (`extension.js` included), plus `tickets.js` indirectly. The core is far more portable than it looks.
New on the multi branch: `lib/split/hint.js` (31 lines, no vscode): KEEP AS IS.

## 2. Structural problems

| Problem | Evidence |
|---|---|
| **God file** `lib/chat/index.js` | 3,449 lines, 227 KB, one class `ChatView` with 181 methods, 50 different `require`s, 128 lines that use `vscode.`. Longest: `handle` 311 lines (:2808), `send` 178 (:1736), `onClaude` 169 (:2198), `register` 104 (:216). It holds UI, processes, permissions, routing, handoff, history, devices, browser and voice wiring |
| **Second god file** `media/chat.js` | 2,025 lines in one function `KURAL_CHAT(app, port)` with one state object `S` |
| **Coupling by assignment** | `extension.js` sets 10 fields on the chat after it is built (`chat.router =`, `chat.devices =`, `chat.browserAi =` …). Order matters and nothing checks it. Other modules reach into `chat.tabs`, `chat.runtime` and `chat.handle` |
| **State kept 4 times** | `tab` in the host; a copy in the page (`S.tab`, updated by hand in `media/chat.js:1889-2020`); a shortened copy in `workspaceState` (index.js:744); the full copy in History (:741). `load()` then guesses the right one by message count |
| **Runtime state is a loose bag** | The per-chat runtime `r` has no declared shape; fields appear when first set (`usageHandoff`, `bg`, `queueTimer`, `userStopped`, `stale` …). A chat's phase is spread over `tab.status`, `reply.running`, `turn.dispatched`, `routingJobs`, `r.stale`: there is no state machine |
| **Messages without types** | 89 message types page → host, at least 43 host → page, all plain `{ type: "…" }`. 0 `@typedef/@param/@type` in chat, ai, split, router. A typo is silent: `handle()` has no `default` |
| **"Current pane" is global and async** | `onMessage` sets `this.pane`, then awaits (:2802-2806). After an await, `cur()` can mean another pane. Mostly wrong-place toasts today; with several workspaces in one window it becomes wrong-chat bugs |
| **One workspace assumed** | `ws.root()` = first folder. Process cwd, permission roots, rules, archive key and checkpoints all use the window's workspace, not the chat's. 2.0 needs `workspace` as a property of each chat |
| **Global module state** | usage hub, CLI table, model source, setup gate, flags cache, prompt folder, connectors-off (`lib/ai/*`). One profile and one project per process |
| **Errors hidden** | 296 `catch` blocks, **116 with no code in them** (most have a comment), plus 20 `.catch(() => nothing)`. Many are fine (cleanup); the bad ones hide data loss (failed checkpoint write `changes.js:81`, failed History save `archive.js` `save` returns false and nobody looks) |
| **Sync file work in the extension host** | **204** sync fs calls and 1 `spawnSync` (`claude.js:214`). Hot ones: History save, checkpoints, local Grep |
| **Provider checks leak into the chat** | `isClaude/engineOf/isLocal` are called 66 times in index.js |

**How chats die on a window reload.** The AI programs are children of the extension host.
- On dispose, every process is killed (index.js:317). Nothing asks first; only the profile switch checks for busy chats.
- VS Code also restarts the extension host when the first workspace folder changes (`vscode.d.ts:13880`), so *adding a folder* can kill running chats.
- Lost: the running answer, open permission cards, queued messages (`r.steers`, memory only), unsent text (the page saves nothing), background commands, all agents of a split.
- Kept: the visible conversation, resumed with `--resume`, except in case D2 below.
- **2.0:** run agents in a separate process (VS Code's utility process or an agent host), with windows as viewers. Append events to a log per chat and build the UI from that log.

## 3. The four providers and one contract

Good news: a real shared contract exists. All providers copy `ClaudeProcess` and send Claude Code's stream-json events. 8 callers use `makeAgent` (chat, title, side chat, enhance, review, search, listen, voice clean-up). It is only written in comments (`lib/ai/index.js:1-12`).

| Actually used today | Names |
|---|---|
| Methods | `start() → bool`, `send(content, hint?)`, `interrupt()`, `kill()`, `setModel(id)`, `request({subtype})` (`mcp_status`, `set_model`, `stop_task`, `initialize`) |
| Properties | `exited`, `echoes`, `opts` (the chat writes into it: index.js:1278) |
| Only some have | `finishAgents()` (split), `revokeGate()` and `forget()` (Gemini) |
| Callbacks | `onMessage`, `onPermission(req) → {allow, message?, updatedInput?}`, `onExit({code, login, stderr})`; some: `onCommands` (Claude), `onCheckpoint` (Ollama), `onPlan` (split) |
| Events | `system/init`, `system/task_started, task_progress, task_updated, task_notification`, `stream_event` (block start, text/thinking delta, stop), `assistant` (tool_use), `user` (tool_result, or `isReplay` echo), `result` (success / error / error_during_execution), Kural's own `kural_usage`, `kural_image`, `kural_raw`, `kural_split` |

| Difference | Claude | Codex | Gemini | Ollama |
|---|---|---|---|---|
| Message while it answers | joins the answer | joins (`turn/steer`) | next turn | joins |
| Change model | live | next turn | restart | next step |
| Asks permission through | stdio | app-server request | hook + socket | in process |
| Resume can't work | new session, record handed over | **new thread, silently empty** (D9) | own id map | reads its own file |
| Kural's MCP tools (device, browser) | yes | yes | no | no |
| Checkpoint point for routing | after a tool | none | none | `onCheckpoint` |

**A clean `AgentProvider` needs**
1. `Provider`: `id, label, status()` (found / logged in / version), `models()`, `limits()`, `login()/logout()`, `capabilities`, `createSession(opts)`, `askOnce()`. Today find/login/limits sit in `CLIS` for two providers and in other files for Claude.
2. `capabilities`: `steer, liveModel, mcp, images, pdf, commands, resume, split`. This replaces the 66 checks.
3. `Session`: `start() → Promise` (typed error, not `false`), `send`, `steer`, `interrupt`, `setModel`, `dispose`, `resumeToken` owned by the provider.
4. **Kural's own typed events** (text, thinking, tool started/finished, permission, question, agent, usage, turn ended with a reason). Today the internal language is Claude's private wire format, so a Claude Code change hits everything.
5. "File will change" / "file changed" as events, so checkpoints don't depend on permission questions (D4).
6. One contract test suite run against all four fakes. Fakes already exist (`test/fake-*.js`).

## 4. Multi-agent mode

**Step by step** (multi: `lib/split/agent.js`)

| Step | What happens |
|---|---|
| 0 Gate | `splitTurnFor` (multi index.js:1034): mode "agent" and a Claude model; not a skill; `hint.js` says not small (2+ file names, complex, or "Build it"); a Git repo. Else the normal Claude answers |
| 1 Plan | The chat's model reads the code, read only, returns JSON with up to 4 tasks and their files |
| 2 Approve | Plan card: model per agent, Go / change (up to 3 replans) / Stop |
| 3 Build | Snapshot of the working tree (also uncommitted files) through a temporary index; one detached worktree per agent; all run at once. An edit to a file only another task lists is refused |
| 4 Merge | Commits merged one by one; conflicts go to the lead |
| 5 Apply | Each file goes through the normal permission check and checkpoint; a file you changed meanwhile is 3-way merged |
| 6 Check | The lead gets the merged diff (up to 60,000 characters), runs the checks, answers |

**Good:** no `vscode` in `lib/split`; your branch and index are never touched; hooks and signing off; Undo works for the result; the chat needs almost nothing special; time and tokens per phase are recorded; real-git tests exist (I ran `split.test.js` and `split-chat.test.js` of the branch: they pass).

| Question | Answer |
|---|---|
| Claude only? | **Yes**, by one line (multi index.js:1032). The engine itself is provider-neutral and has a Codex-adapter test. Main had Codex and Gemini too: this branch removes them |
| Needs Git? | Yes. Without it: one normal answer |
| In Auto mode? | No, never |
| Measured? | **No.** The commit title says "cheaper and measured", but its text says "(not run yet)". No result file in `docs/benchmarks`. The 5 bench tasks are toy size (7 tiny files): they can't show whether real work gets faster |
| Cost | At least N+2 AI runs (plan, N agents, check), +1 per conflict. Plan and check are both *new* sessions, each with the whole conversation record (up to 120,000 characters) and the 53,230-character guide |
| Gate quality | Word classifier, about 74 % right by its own comment (`hint.js`) |
| Limits | Max 4 agents; no task that waits for another; no talking to one agent; a stopped or failed agent's work is thrown away; no `node_modules` in the copies, so agents mostly can't run tests; symlinks and submodules skipped; **only the first workspace folder** (agents get `addDirs: []`); everything dies with the window |
| Bugs | D6, D7, D8, D14 below |
| Naming risk | Agent mode is renamed "Multi-agent" also for Codex, Gemini and Ollama, where it never splits. This will confuse colleagues |
| Merge state | A trial merge with the voice branch conflicts only in `RELEASE_NOTES.md` and `docs/wiki/_Sidebar.md` |

**What 2.0 needs:** (1) run the benchmark first, with real repositories; (2) every agent is a real session you can open, message, stop and resume; (3) agents run outside the window; (4) a task graph with dependencies instead of one flat round; (5) keep partial work; (6) per-agent diff review before the merge; (7) a way to run checks in a worktree (shared or copied dependencies); (8) one plan across several workspaces: a worktree set per repository; (9) turn on other providers through `capabilities.split`, also mixed ones.

## 5. Known faults in 1.x that lose work. None of them may move into 2.0

| # | Severity | Where | Failure |
|---|---|---|---|
| D1 | **High**, data loss. Tested | index.js:3145 → changes.js:113-121 | **Undo on an older answer deletes later work.** Answer 1 edits `a.py`; you then edit it by hand (or answer 5 does); you press Undo on answer 1. The file goes back to before answer 1, with no question. "Restore code" does warn (`changedSince`, :1148); Undo and Undo all don't |
| D2 | **High**. CLI part tested, chat part read | index.js:1447, 1473, 2420; claude.js:287 | **A chat whose first answer was cut off stays broken.** `tab.started` becomes true only when an answer ends. Reload, quit or crash during the *first* answer: the next message starts Claude with the same `--session-id`. Claude Code 2.1.358 answers "Session ID … is already in use" and exits. The recovery code only runs when `started` is true, so every next message says "The model stopped unexpectedly" |
| D3 | **High**. Tested for a crash | `onExit` index.js:1468; dispose :317; `closeTab` :514 | **Edits of an interrupted answer can't be undone.** The changed-files list is made only in `finishTurn`. If the program crashes, the window reloads or you close the tab mid-answer, the files are changed but the answer lists nothing, and "Restore code" says "Nothing to restore". The snapshots are on disk, but nothing points to them |
| D4 | **High**. Read, not run live | `prepareEdit` index.js:2547 | **Claude's own allow rules skip the checkpoint.** The snapshot is taken only when Claude asks. `fullClaudeCodeSetup` is **on by default**; with `"allow": ["Edit"]` in the user's or a trusted project's `.claude/settings.json`, Claude doesn't ask: no Undo, no Files changed. The skipped card is a known accepted risk (AGENT-9 in `docs/security-audit.md`); the lost Undo is not written there. On the multi branch it would also skip the "not your file" rule |
| D5 | Medium. Tested | claude.js:316-317 | **Endless "running".** If Claude can't be spawned (project folder deleted, renamed or on an unmounted drive), Node sends `error`, not `exit`. Only `exit` calls `onExit`. `start()` returned true, so the chat waits until you press Stop |
| D6 | Medium. Tested | multi: split/agent.js:205-225 | **Stop during Apply leaves half the work.** With two files, Stop after the first left `a.js` changed and `b.js` old. The wiki promises "Stop at any point leaves your files as they were" (Multi-agent-Mode.md:56). Undo still works |
| D7 | Medium. Tested | split/worktrees.js:34, 142 (also on main) | **Kural damages your own worktrees.** `git worktree prune` runs at the start and end of each split. A worktree of yours on an unplugged or unmounted drive is unregistered: when it is back, git says "not a git repository". Commits made there on a detached HEAD can be lost. Remove only Kural's own entries |
| D8 | Medium. Tested | split/worktrees.js:88 | **Conflicts without markers count as solved.** For binary files, and "one deletes, one edits", there are no `<<<<<<<` lines. If the lead doesn't handle them, `finishMerge` returns true: one agent's version silently wins, and the answer doesn't report it |
| D9 | Medium. Read | codex.js:654-655, 610-618 | **Codex forgets the chat silently.** If a thread can't be reopened, or its id is missing, Codex starts an empty thread; only the log says so. Ids can go missing: two windows rewrite the same `codex-threads.json` without a lock. The chat still shows the old messages |
| D10 | Low to medium. Tested on the archive | archive.js `save`; index.js:565 | **An old copy overwrites a newer chat.** Window B has a chat of window A open to read; A goes on; B renames it: B's old messages replace A's on disk (6 messages became 2). If A still has the tab open, A's next save repairs it; if A closed it, they are gone |
| D11 | Low to medium. Measured | index.js:741 | **Each save blocks the extension host.** Every open tab is stringified in full on every save, also unchanged ones: 5 MB chat 36 ms changed / 17 ms unchanged; 20 MB 154 / 102 ms. This adds up over open tabs, and Tab Completion waits too |
| D12 | Low to medium. Read | tools.js:138 | A local model's Grep reads up to 20,000 files synchronously in the extension host, with a regex the model wrote: a bad regex can freeze all extensions |
| D13 | Medium, design. Read | index.js:328, 357 | **Auto follows you everywhere.** The last mode is stored globally, so after one use of Auto, new chats in *every* trusted project start in Auto (commands without asking). `settingMode()` tries hard to stop a project from doing this, but this path avoids it |
| D14 | Low. Tested | split/worktrees.js:34 | A split cut by a reload leaves up to 5 full copies of the project (also uncommitted files) in the temp folder. The comment says `prune` cleans them; it doesn't, because their folders still exist |
| D15 | Low. Read | index.js:1406; `media/chat.js` | Queued messages and unsent text are lost on reload |
| D16 | Low. Read | index.js:2588 | With several cards open (parallel agents), answering one sets the chat to "running" although others still wait |

**Fix in 1.x now, small changes:** D1 (ask when `changedSince`), D2 (new session id when `!started` and messages exist), D3 (call `finishTurn` in `onExit`, `closeTab` and on load), D5 (call `onExit` on `error`), D7 (drop the `prune` calls).

**Checked and fine:** answer HTML is escaped before `innerHTML` (one place: `chat.js:28`); web pictures wait for a click; Gemini's gate denies on any error; ids become safe file names; the permission table is one pure, tested function.

## 6. Not checked

- No live run of Codex, Gemini, Ollama, a real split, or the app itself; nothing on Windows or Mac.
- Skimmed, not read line by line: the middle of `media/chat.js` (lines 330-1885), `chat.css`, `guide.js`, `prompts.js`, `connector-catalog.js`, `install.js`, `ollama-install.js`, `enhance/*`, `router/policy.js`, `router/panel.js`, `agent-review/core.js`.
- Voice, listen, browser, devices, search, tab, profiles: other areas, only looked at where they touch the chat.
- "13k tokens" is an estimate from 53,230 characters; "74 %" is the code's own comment. Counts of files, lines, catches, calls and message types come from commands.
- For D2 I started the installed Claude Code twice; the first start made one very small real Haiku request (about $0.001).
