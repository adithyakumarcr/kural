# Kural 2.0: audit of features outside the chat/AI core
Source: branch feature/voice-mode, read only. Paths are under `extension/` unless they start with `scripts/` or `test/`.
Skipped as core: lib/{chat,ai,split,router,agent-review,rules,enhance,fix} and chat page media (chat*, markdown, choices, side, split, timeline, mermaid-view; about 3,800 lines).

## 1. Features
Lines = lib plus own media (vendored mermaid and codicons excluded). T = tests exist (files found, NOT run). V = some file imports vscode. W = webview.

| Feature | Files | Lines | T | V | W | Verdict for 2.0, reason |
|---|---|---|---|---|---|---|
| Updater, release signature checks | updates, update-net, release-*, version*, install-deb.sh, mac-swap.sh | 760 | yes | yes | - | MUST. Colleagues must get fixes; careful code |
| Shared plumbing | paths, private-*, utf8, git, log, ui, workspace | 443 | yes (not log, ui) | yes | - | MUST. Path policy is security relevant |
| Wiring | extension.js | 497 | indirect | yes | - | MUST, but rewrite: one 400-line activate() |
| Tab completion | tab/completion, local, activity | 726 | yes | yes | - | MUST. Defines a Cursor-class editor |
| Ctrl+K edit, review, selection buttons | edit/*.js (7) | 687 | yes | yes | - | MUST |
| Browser for the agent | browser/{index,bridge,browser-mcp,cdp,control,page,snapshot,keys,guard} | 1706 | yes | yes | - | MUST. Agent can check its own UI work |
| Connectors (MCP) | connectors/index.js, media/connectors.* | 573 | only lib/ai side | yes | W | MUST. Merge with Plugins into one "AI extensions" page |
| Commit message | scm/commit.js | 138 | yes | yes | - | MUST. Tiny, daily use |
| Get started | getstarted.js, media/getstarted.* | 1124 | thin | yes | W | MUST, shrink. Needed for CLI login |
| Settings page | settings-page.js, media/settings.* | 903 | partial | yes | W | MUST. Make it the only settings UI |
| Accounts and usage meter | account.js | 268 | yes | yes | - | MUST. Subscription limits matter |
| Themes | themes/*.json | 1016 | yes | - | - | MUST, recolour from one token file |
| Terminal Tab | tab/terminal.js | 353 | yes | yes | - | LATER. Uses proposed API plus unpublished `inputData` |
| Rename elsewhere | tab/rename*.js | 254 | yes | yes | - | LATER. F2 rename covers most of it |
| Design Mode | browser/design*.js | 1007 | yes | yes | injected page UI | LATER. Cursor has it, but it is not core |
| Plugins tab | plugins/*.js, media/plugins*, plugin-details.js | 1755 | yes | yes | W | LATER. CLI plugin managers already do this |
| Voice dictation | voice/*.js, media/voice.js | 650 | yes | no (wired by chat) | in chat | LATER. Keep ONE speech stack |
| Explorer AI activity | explorer/{activity,index} | 139 | yes | yes | - | LATER. Cheap and useful |
| Profiles | profiles/*.js | 484 | yes | yes | - | LATER |
| Crash log | crash/*.js | 290 | scan only | yes | - | LATER |
| What's new | whats-new/*, css | 178 | yes | yes | W | LATER, or open the markdown preview |
| Remove Kural data | remove-data/* | 217 | yes | yes | - | LATER |
| Voice mode | voice-mode/*.js, helper/*.py, media/voice-mode/* | 4758 | yes (16) | index.js only | in chat | PLUGIN. Largest feature; own Python, uv, models |
| Listen (read aloud) | listen/**, media/listen.js | 1174 | yes | no | in chat | PLUGIN |
| Learn lesson pages | learn/*, media/lesson.* | 470 | yes | yes | page in browser | PLUGIN. Not an editor feature |
| SSH devices | devices/* | 602 | yes | yes | - | PLUGIN, but keep: fits his robot boards |
| Search and Ask | search/*, media/search* | 1536 | text.js yes | yes | W | DROP. Rebuilds VS Code Search; "Ask" duplicates chat Ask mode |
| Tab panel (bottom) | tab/panel.js | 209 | partial | yes | W | DROP. Settings section instead |
| AI Usage panel | usage-panel.js | 192 | yes | yes | W | DROP. Third usage view |
| Settings export/import | settings-io.js | 312 | yes | yes | - | DROP. VS Code Profiles export exists (devices/chat keys would be lost) |
| Workspace Color | workspace-color.js | 177 | yes | yes | - | DROP. Peacock extension does it |
| Welcome reopen, walkthrough | welcome.js, media/welcome-*.md | 75 | yes | yes | - | DROP. Third onboarding surface |
| One-time migrations | explorer/home.js, browser/fresh.js | 70 | yes | yes | - | DROP once colleagues have upgraded |

**Totals: MUST 8,841 · LATER 5,327 · PLUGIN 7,004 · DROP 2,571 = 23,743 lines.** Not in the totals: package.json 1,719; prompts and requirements files 456; 4 small SVG icons.

## 2. Overlaps, duplicates, dead code
| Overlap | Evidence | Do |
|---|---|---|
| 2 speech-to-text stacks | voice/whisper-worker.js (whisper.cpp WASM) vs voice-mode/helper/kural_voice/stt.py, listener.py | one engine |
| 2 text-to-speech implementations of the same Supertonic model | listen/engines/supertonic.js (ONNX Node) vs helper/kural_voice/supertonic.py (131) and tts.py | one |
| 2 microphone capture paths | media/voice.js:41 vs media/voice-mode/capture.js | one |
| Cross-imports | voice-mode/env.js:14-15 and listen/assets.js:8 use voice/assets.js | move the downloader to shared before making plugins |
| 2 copies of socket+token bridge and hand-written MCP server | devices/{bridge,device-mcp}.js vs browser/{bridge,browser-mcp}.js | one `mcp-bridge` module |
| Settings spread over 6 places | Settings page, Get started, Tab panel, Router panel, VS Code settings (57), status bar items | one page |
| Usage shown 3 times | account.js meter hover, settings-page cards, usage-panel.js | meter plus Settings |
| Onboarding 3 times | getstarted.js, package.json walkthroughs (4 steps), welcome.js | one |
| Connectors vs Plugins | two views, two pickers, both "what the chat's AI has loaded" | one page |

Dead-code checks :
- Commands without handler: **none**. The script flags chat.effortMedium/High/Max, but they are registered by template string at lib/chat/index.js:309.
- Settings nobody reads: **none of 57**. 5 flagged are read indirectly: codexPath/agyPath via `${id}Path` (getstarted.js:286), voiceMode.bargeIn/debug (voice-mode/index.js:45-46), showDebugViews (scripts/rebrand.py:319).
- Unused media: **none**. Modules never required at runtime: lib/voice-mode/interfaces.js (68 lines, used by a contract test only).
- Exports unused outside their file: 250 names across all of lib (162 used only by tests, 88 by nobody; 49 of those 88 are outside the 8 core folders). This is mostly over-exporting of internally used values, not dead code. Full list: scratchpad/audit/dead.txt.
- 11 commands registered but not contributed are internal calls; fine, but they are an untyped message bus (chat <-> account <-> rebrand patches).
- Keybindings: Ctrl+Escape (kural.openClaudeCode) is taken by the Start menu on Windows. Ctrl+L, Ctrl+M/H/O/P, Ctrl+W override VS Code keys in their contexts.

## 3. Hand-rolled where something exists
| Own code | Instead |
|---|---|
| search/find.js, text.js, index.js, media/search*.js | VS Code Search view (Kural hides it by patching the binary; removing that patch is also less maintenance) |
| two hand-written MCP stdio servers | @modelcontextprotocol/sdk |
| browser/page.js, snapshot.js, cdp.js (~890 lines) | Playwright MCP over the CDP connection is worth a spike; own guard would have to move to a proxy, so not a certain win |
| settings-io.js (JSONC parser, keybinding merge) | VS Code Profiles export/import; jsonc-parser |
| workspace-color.js | Peacock |
| version-compare.js | semver |
| edit/diff.js | jsdiff, or VS Code's diff editor |
| updates.js, mac-swap.sh | keep: VSCodium's updater cannot update a rebranded app |
No npm dependencies is a choice that keeps supply-chain risk low; decide that before adding libraries.

## 4. Hard-coded purple
153 occurrences, 33 distinct values, 19 files (HSL hue 245-300, so includes syntax magentas #af00db, #d670d6 and workspace-colour swatches; issue numbers like "#104" removed; extension/, scripts/, docs/wiki).
Main values: #6447d6 (35), #8b6cef (28), #7c5ce6 (18), #5a3cc8 (13), #a68af9 (11), rgba(139,108,239,*) (6).
| File | n | File | n |
|---|---|---|---|
| themes/kural-light-color-theme.json | 36 | media/search.css | 3 |
| themes/kural-dark-color-theme.json | 30 | media/plugins.css | 3 |
| scripts/make-themes.py | 25 | media/lesson.css | 3 |
| lib/browser/design-page.js | 16 | lib/workspace-color.js | 3 |
| media/chat.css | 5 | lib/usage-panel.js | 2 |
| media/getstarted.css | 4 | lib/router/panel.js | 2 |
| media/settings.css | 4 | scripts/make-logo.py | 2 |
| media/connectors.css | 4 | scripts/rebrand.py | 2 |
| media/whats-new.css | 4 | lib/edit/inline.js | 1 |
| lib/tab/panel.js | 4 | | |
Also purple but binary (not counted): logo and app icons made by scripts/make-logo.py, docs/logo.png, screenshots.
The `--accent` block (4 values) is copy-pasted into 6 CSS/JS files: put it in one tokens.css generated with the themes.

## 5. Ten most valuable, ten weakest
| # | Most value | Why |
|---|---|---|
| 1 | Tab completion (+ local model) | used every minute |
| 2 | Ctrl+K edit with review | core AI editing, safe accept/reject |
| 3 | Signed updater | only way a solo maintainer reaches colleagues |
| 4 | Accounts and usage meter | plan limits stopped his own project in Oct |
| 5 | Agent browser | verifies web work by itself |
| 6 | Connectors (MCP) | Jira, GitHub and so on |
| 7 | Get started | without it colleagues cannot log in |
| 8 | Commit message | small, high use |
| 9 | Path/privacy policy (paths.js) | keeps the AI inside the project |
| 10 | SSH devices | robot boards, per-command approval |

| # | Weakest | Why |
|---|---|---|
| 1 | Search and Ask tab | 1,536 lines to replace a built-in |
| 2 | Workspace Color | unrelated to AI |
| 3 | AI Usage panel | duplicate view |
| 4 | Tab panel | a settings form as a bottom panel |
| 5 | Welcome reopen/walkthrough | duplicate onboarding |
| 6 | Learn lesson pages | own web server and slide runtime in an editor |
| 7 | Listen | read-aloud walkthrough, own runtime and ~400 MB model |
| 8 | Settings export/import | built-in equivalent; denylist is leaky |
| 9 | Voice mode | 4,758 lines plus Python; high upkeep for one person (value is my judgment, no usage data) |
| 10 | Plugins tab | 1,755 lines wrapping three CLIs' plugin commands |

## Not checked
- No tests run; Kural was not started. Mac/Windows behaviour not verified.
- Read only by header or grep: getstarted.js body, plugins core/contents/index, browser page/snapshot/cdp/design*, most of voice-mode and the Python helper, listen/index and script, search/index and find, media JS/CSS, theme contents, rebrand.py.
- Line counts are exact (wc-style); verdicts and value ranking are judgment, without usage data.
