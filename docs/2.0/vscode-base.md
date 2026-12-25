# VS Code core: what Kural 2.0 should stand on

Source read: VS Code **1.140.0** (`07f806f`, 30 Sep 2026), paths relative to `src/vs` unless they start with `build/` etc.
Churn: compared with **1.149.1** (4 Dec 2026, 9 weeks later), a bare fetch; the read-only checkout was not touched. "Tested" = I ran it. "Read" = from source only. "Judgement" = my opinion.

## Verdict
**Bet on route D**: Kural owns one OS window; Kural's own web UI is one view, and each open project's IDE is a full, almost unpatched VS Code workbench with its own extension host in another view.

- **It already runs.** I put three real VSCodium 1.140 workbenches in one OS window: 1 expression changed in the bundle plus a 35-line helper. Switch 22 ms average, 39 ms max.
- **Extensions keep the full VS Code environment**, because nothing in the workbench changes (tested with my own small extension only, no marketplace ones). In Microsoft's Agents window, third-party extensions with code are off by default.
- **`vs/sessions` is unstable ground.** In 9 weeks 64 % of its lines left the folder, largely moved into `vs/workbench`.
- **Kural's current JavaScript can be reused.** Routes A and B want it rewritten in VS Code's strict TypeScript, the kind of port whose AI cost stopped Kural Core in October.

Not proven yet: macOS, Windows, Wayland, input methods (IME), drag and drop, full screen. That is what the 1-week spike is for (section 8).

## 1. Layers
Counted with `find <layer> -name '*.ts' -not -path '*/test/*' | xargs cat | wc -l`.

| Layer | Lines (no tests) | Files | Gives | May import (`eslint.config.js`) |
|---|---:|---:|---|---|
| base | 104,175 | 313 | events, lifecycle, DOM helpers, grid, lists | base only (1678-1680) |
| platform | 383,812 | 2,090 | services: files, windows, storage, config, agentHost | base, platform (1733-1737) |
| editor | 202,522 | 667 | Monaco: text model, view, language features | + editor (1746-1751) |
| workbench | 1,091,327 | 3,258 | parts, extension host + API, contributions (search, git, debug, chat) | + own layers (1812-1856) |
| sessions | 160,877 | 530 | the Agents window | + workbench, never the reverse (2217-2230; `sessions/LAYERS.md`) |
| code | 6,272 | 17 | Electron main and page entry points | everything below, workbench only in browser code |

- A second rule splits folders by runtime (`eslint.config.js:116-141`): common → browser → electron-browser; common → node → electron-utility → electron-main. Both rules are warnings, not build errors.
- **Which layer to keep.** Extensions need `workbench/api` + `workbench/services` + most contributions (search, git, debug, terminal, testing). `base + platform + editor` alone gives a text box without extensions. So "the most fundamental layer that keeps extensions" is **the whole workbench**. Keep it whole and unedited; do not trim it.

## 2. How `vs/sessions` is a second shell
| Step | Where |
|---|---|
| Main process ensures a fake workspace file `agent-sessions.code-workspace`, then opens it | `platform/windows/electron-main/windowsMainService.ts:295-332`, `workbench/services/environment/browser/environmentService.ts:150` |
| Window is a sessions window if its workspace is that file | `windowsMainService.ts:1597` |
| Different HTML page is loaded | `platform/windows/electron-main/windowImpl.ts:1295-1296` |
| Own settings/extensions profile | `windowsMainService.ts:1724-1725` |
| CLI `--agents`, links | `code/electron-main/app.ts:1536`, `1075-1089` |
| Page → bootstrap → main | `sessions/electron-browser/{sessions.html, sessions.ts, sessions.main.ts:131}` |
| Build lists | `build/next/index.ts:103,117,185-186`, `build/next/resources.ts:40-41`, `build/gulpfile.vscode.ts:150-153`; also `build/lib/i18n.ts`, `build/stylelint.ts` |

- **Class**: the normal one is `Workbench extends Layout` (`workbench/browser/workbench.ts:66`, 442 lines, on `layout.ts:156`, 3,247 lines). Sessions does not extend it: own `Workbench` (`sessions/browser/workbench.ts:266`, 2,963 lines) implementing the layout service (51 members, `workbench/services/layout/browser/layoutService.ts:484`).
- **Reuses**: editor part (`sessions/browser/parts/editorPart.ts:15` extends the normal one), side bar/panel/auxiliary bar base class (`panelPart.ts:39`, `sidebarPart.ts:50`, `auxiliaryBarPart.ts:45`), terminal, chat widget, almost all services.
- **Omits**: Activity Bar, Status Bar, Banner (`workbench.ts:2162-2166`, `LAYOUT.md`). Not loaded from the normal list: debug UI, testing, search view, SCM view, Extensions view, outline, Problems, inline chat. Debug and testing are null services (`sessions.common.main.ts:247, 291`).

## 3. Do third-party extensions run in the sessions window?
**The extension host runs. Third-party extensions with code are switched off by default.**

| Fact | Evidence |
|---|---|
| Same extension host as the IDE | `sessions.common.main.ts:13`, `sessions.desktop.main.ts:97` |
| Any extension with `main` or `browser` is refused | `workbench/services/extensions/common/extensionManifestPropertiesService.ts:110-113` |
| Without code, only themes, icons, keybindings, grammars, languages, JSON validation, translations | same file `:27-38, 115-117` |
| Allow-list exists but is empty | `product.json:248` |
| User can force one on | setting `extensions.supportAgentsWindow` (`workbench/contrib/extensions/browser/extensions.contribution.ts:251`) |
| Built-ins with debuggers/views/walkthroughs are off (npm, references-view, debug-server-ready) | `workbench/services/extensionManagement/browser/extensionEnablementService.ts:667-689` |
| Built-in language servers (TypeScript, JSON, ...) pass that filter; marketplace ones (Pylance, clangd) do not | same (read, not run) |

In 1.149.1 Microsoft lists what extensions still miss there: views, debugging, status bar, walkthroughs (`SessionsWindowMissingFeature` in the same properties file).

**Which folders does it see?** Only the active chat's folders. On a session change the whole folder list is replaced:
`sessions/contrib/workspace/browser/workspaceFolderManagement.ts:35-40, 80` → `sessions/services/workspace/browser/workspaceContextService.ts:80-94` → extensions get `onDidChangeWorkspaceFolders` (`workbench/api/common/extHostWorkspace.ts:477-487`).

**When does the extension host restart?**

| Event | Restart? | Evidence |
|---|---|---|
| Normal window, **first** folder changes | Yes | `workbench/contrib/relauncher/browser/relauncher.contribution.ts:337-346` |
| Normal window, add a 2nd+ folder to a multi-root workspace | No | same |
| Single folder → multi-root workspace | Yes | `workbench/services/workspaces/electron-browser/workspaceEditingService.ts:179, 209` |
| Sessions window, any change | No, deliberately | `relauncher.contribution.ts:289` |

### Options for "several projects, one window, extensions working"
| | (a) one workbench, folders swap | (b) one workbench, multi-root | (c) one view + workbench + ext host per project | (d) several ext hosts in one workbench |
|---|---|---|---|---|
| Activation | Added folders re-checked (`workbench/api/common/extHostExtensionService.ts:676`); extensions stay on from old project | All projects' extensions on together | Exactly like VS Code | Only splits **by extension**, not by project |
| `workspaceFolders[0]` cached at start | **Points at the wrong project** (or restart per switch) | Always project 1 | Right | Same problem |
| Workspace trust | One untrusted folder restricts the window (`workspaceFolderManagement.ts:50-53`) | Same | Per project | Same |
| Folder settings | Window-level settings in `.vscode` ignored (`workbench/services/configuration/common/configuration.ts:33-34`) | Same | All work | Same |
| Extension's saved state | **One store for all projects** (keyed by workspace id, `workbench/api/common/extHostStoragePaths.ts:52`) | Shared | Per project | Shared |
| Language servers | Restart/reindex on switch, one set in memory | One set, all projects indexed | One set **per open project** | - |
| Background project keeps running tasks, debug, terminals | No | Yes, mixed together | Yes, separate | - |

(d) is not real: `extensions.experimental.affinity` groups extensions (`workbench/services/extensions/common/extensionRunningLocationTracker.ts:167`), and every host gets the same window workspace (`localProcessExtensionHost.ts:520-560`). **Answer: (c).** Its only real cost is memory (section 6). Keep (b) as a user choice for projects that belong together.

## 4. Provider contract and agentHost
**`ISessionsProvider`** (`sessions/services/sessions/common/sessionsProvider.ts:155`): 58 members, 30 required.
- Provider: identity and session types; catalog (getSessions, onDidChangeSessions, resolveWorkspace); create (session, quick chat, chat, fork, side chat); run (sendRequest, setModel, model lists); manage (rename, archive, read state, delete). Optional: worktree, branch, isolation, permission level, mode, automations.
- `ISession` (`session.ts:768`): id, resource, workspace, status, title, chats, mainChat, capabilities, changesSummary... all live values. `IChat` (`session.ts:664`): resource, status, changes, changesets, checkpoints, modelId, origin.
- **Catch**: the contract covers the list, not the conversation. Messages go through workbench chat (`sessions/contrib/chat/browser/chatView.ts:620`), so each Kural agent also needs a chat content provider + agent registration. Microsoft's own: `baseAgentHostSessionsProvider.ts` 7,335 lines, Copilot's 2,449.
- **Contract churn**: file moved to `workbench/contrib/sessions/common/` and went from 538 lines to 1,038 (+549/-49) in 9 weeks.

**Entanglement** (non-test files of 530): workbench chat imported by 182, `platform/agentHost` by 119, GitHub mentioned in 112, Copilot mentioned in 60, account/entitlement services in 31. The window forces GitHub sign-in unless an experiment is on and a non-GitHub type exists (`sessions/browser/sessionsAuthGate.ts:59-75`, started at `workbench.ts:1638`).

**`platform/agentHost`**: one utility process started by the main process, shared by all windows over MessagePorts (`electron-main/electronAgentHostStarter.ts`), so chats outlive windows but not the app. Offers Claude/Codex/Copilot agents, worktrees (`node/shared/worktreeIsolation.ts`, 1,737 lines), git checkpoints per turn (`refs/agents/<id>/checkpoints/turn/<n>`, `common/agentHostCheckpointService.ts`), and a protocol (AHP) other programs can connect to (`LOCAL_ENDPOINT.md`).

| Problem for Kural | Evidence |
|---|---|
| Copilot agent always registered | `node/agentHostMain.ts:155` |
| Claude goes through GitHub Copilot by default | `node/claude/CONTEXT.md`, `claudeTransportMode.ts` |
| Built products need a download address for the Claude/Codex SDK; the open-source `product.json` has none | `agentHostMain.ts:170-171`, `agentSdkDownloader.ts:296` |
| Claude Agent SDK is not open source (Anthropic Commercial Terms); `@github/copilot` has its own licence; Codex is Apache-2.0, `copilot-sdk` MIT | `cglicenses.json:772-775`, npm registry |
| No Gemini or Ollama agent; +81 % lines in 9 weeks | folder listing; section 5 |

**Licence point that favours Kural's present design**: Anthropic says products using the Agent SDK should use API keys, but a user signing in to the **unmodified Claude Code binary** with their own subscription is allowed ([legal page](https://code.claude.com/docs/en/legal-and-compliance)). So keep `claude -p` on the user's own install. I am not a lawyer; read that page before shipping.

**Use agentHost as a pattern, not a dependency**: copy the process design, checkpoint ref idea and worktree rules.

## 5. Churn, 1.140.0 → 1.149.1 (no tests)
`git diff --numstat 1.140.0 1.149.1 -- <path> ':(exclude)**/test/**'`, against 1.140 line counts (ts, css, md).

| Area | Lines then | Added | Deleted |
|---|---:|---:|---:|
| **sessions** | 181,996 | 58,303 (32 %) | **116,596 (64 %)** |
| **platform/agentHost** | 229,120 | **184,511 (81 %)** | 26,851 (12 %) |
| workbench/contrib/chat | 351,683 | 136,999 (39 %) | 32,607 (9 %) |
| workbench/browser | 74,393 | 17,934 (24 %) | 1,680 (2 %) |
| platform/windows | 4,733 | 649 (14 %) | 64 (1 %) |
| workbench/services/extensions | 10,782 | 288 (3 %) | 26 (0 %) |
| editor | 207,621 | 9,365 (5 %) | 1,135 (1 %) |

- Sessions code moved into new `workbench/contrib/sessions`, `contrib/sessionChanges`, `services/sessions`, `browser/parts/sessions`: 531 files, 189,116 lines there now.
- **Microsoft is building "one window, two shapes" itself**: 1.149.1 has an *Agents mode* that switches an editor window in place, no reload, no extension host restart (`workbench/services/agentsMode/common/agentsMode.ts`; setting `chat.agentsMode.enabled`, not in Stable). It is option (a), with its limits. Two opposite bets are now public: Microsoft merges both shapes into the workbench; per the coordinator, Cursor moved its Agents window off VS Code's internals (I did not check that source).

## 6. Four routes
A = own shell `src/vs/kural` above workbench. B = fork `vs/sessions`. C = own app around monaco-vscode-api or Theia. D = Kural frame + own UI view + a full workbench view per project.
Scores 1 (bad) to 5 (good) are judgement; the facts beside them are not.

| | A | B | C | D |
|---|---|---|---|---|
| Design freedom | 4: own grid, but in VS Code's TypeScript/DI/CSS | 3: Microsoft's design to undo | 5 | 5 outside the editor; 2 inside it (extension API, as today) |
| Extension compatibility | 4: full only if all contributions load | 2: off by default, no debug/views | Theia 3 (own API copy, at VS Code 1.116 in May 2026); monaco-vscode-api 2 (web worker or a remote server) | **5: unmodified workbench** |
| Several projects at once | 2-3: options (a)/(b) | 2: folder swap | 2 | **5** |
| VS Code files patched | ~9 (window URL + build lists) | ~9 + many inside sessions | 0, but you own the integration | **~8**, all in the main process |
| Upgrade churn | 3: compiles against workbench/browser | **1** | 2: wait for their release | **4** |
| Memory per open project | 5 | 5 | 4 | **2**: see below |
| Effort, solo | 2: sessions' browser + chat + list + services = 77k lines as yardstick | 2 | 1 | **4**: reuses Kural's JS |
| Worst failure | One slow part freezes everything | An upgrade you cannot merge | Popular extensions fail | A window/focus bug on one OS |

**D's memory.** Kural's own benchmark (8 Oct, Mac): extension host 120 MB, 6 language servers 415 MB, whole app 2.6 GB. My Linux probe, per empty project: page 248-417 MB, extension host 162-178, file watcher 112-118 (resident size, counts shared memory more than once). Limits needed: start an IDE view only when the user opens the IDE form, and unload idle ones. **A project used only for chat needs no workbench at all**, so chat form gets lighter than today.

### How hard is D? One window per workbench: every place that assumes it
`BrowserWindow` is named in **19 non-test files** (73 lines, comments and types included). Only **1** creates a workbench window: `windowImpl.ts:801`. Static lookups by file:

| File (platform/…/electron-main) | Uses | Needs a change? |
|---|---|---|
| `windowImpl.ts:801` | `new BrowserWindow` | **Yes**: create a view-backed window |
| `windowsMainService.ts:1777, 1832` (also 747, 924) | focused window, window from page | **Yes** (2 methods) |
| `menubar.ts:258, 746, 772` (also 429) | focused window | **Yes**: else macOS menu commands think no window is focused |
| `nativeHostMainService.ts:107-119` (also 1330) | app focus/blur events by window id | **Yes**: see bug below |
| `windows.ts:459`, `code/electron-main/app.ts:315` | all windows | Yes, small |
| `dialogMainService.ts:126, 159, 185, 235` | parent of dialogs | Yes: pass the real frame |
| `lifecycleMainService.ts:300-312` | quit when last window closes | Yes: frame stays when last project closes |
| `workspacesManagementMainService.ts:284`, `auxiliaryWindow*.ts`, webContentExtractor, GPU/tracing windows (`nativeHostMainService.ts:1220-1277`) | real windows | No |

About 50 different `BrowserWindow` members are used through `.win`, in 15 files besides `windowImpl.ts` (41 of those lines are in `nativeHostMainService.ts`).

**Can it be subclassed?** `CodeWindow` is a plain exported class (`windowImpl.ts:672`) but its constructor builds the BrowserWindow inline, so a subclass cannot replace it. `BaseWindow` (`:145`) is abstract and reusable. **Best**: leave `CodeWindow` alone and hand it an object that behaves like a BrowserWindow (a "facade"): page, id, close, focus, visibility belong to the view; bounds, full screen, title go to the frame.

### What I tested (Linux, Xvfb, no window manager)
| Test | Result |
|---|---|
| **3 VSCodium 1.140.06880 workbenches in 1 OS window** | Works. 1 OS window created in total; all parts visible |
| Each has its own extension host, right folder | 3 processes, right `rootPath` each |
| Hidden projects keep running | Extension timers kept ticking |
| 30 switches | 22 ms average, 39 ms max; no page reloaded |
| Reload, close, or kill one project's page (one test each) | Only that project affected |
| Type into the shown editor (injected events); pop an editor out to its own window | Both work |
| **Bug found** | All three extensions report `window.state.focused = true`, because focus events carry the frame's id. That is the `nativeHostMainService.ts:107-119` patch |
| Frame type | Use **BrowserWindow, not BaseWindow** as the October plan said: with BaseWindow `getAllWindows` returns 0, `getFocusedWindow` returns null, no app focus events |
| Closing the frame does not destroy its views | Kural must close them itself |

Inconclusive here: full screen, integrated browser placement. The code is in `prototype.md`.

### D-lite (normal windows shown/hidden)? Skip it
- Kural had it: `0100-one-frame-windows.patch`, 737 lines over 13 files (`git show e5ecb25`), removed 4 Dec. Adithya called it "tricking VS Code" and asked to avoid it (`docs/kural-core/tracks/T3-project-views.md`).
- The view facade is smaller than that patch. Keep normal windows as a **fallback setting per OS**: without the facade, VS Code behaves as always.

### D's risks
| Risk | State |
|---|---|
| Native views always sit above page content: a Kural menu cannot overlap the IDE view unless Kural's view is on top | Known limit; design around it |
| Drag from Kural to IDE: VS Code's in-app drag data stays inside one page (`platform/dnd/browser/dnd.ts:405-408`); only files/text can cross | Read; test |
| IME, dead keys, screen readers after a switch | **Not tested** |
| macOS traffic lights / Windows window buttons drawn over the wrong view; title-bar dragging | **Not tested** |
| Quit with unsaved files in a hidden project; Kural-wide shortcuts while the IDE has focus | **Not tested**; show that project first; catch keys in the main process |
| Features inside the editor (inline edit, ghost text) stay on the extension API | Same as today; a small `workbench/contrib/kural` later if needed |

## 7. Kural 2.0: processes and folders
```
Electron main (VS Code's, ~8 small patches) + Kural frame manager
 |
 +- ONE OS window (frame)
 |    +- view: Kural UI   sidebar, projects, chat, review, multi-agent board
 |    +- view: project A  full workbench --- extension host A --- language servers
 |    +- view: project B  full workbench --- extension host B --- language servers
 |         (IDE views start on first use and unload when idle)
 |
 +- Kural host (utility process, one per app; survives view and window close)
      sessions + event log on disk, worktrees, checkpoints, permissions
      +- claude -p   +- codex app-server   +- agy   +- Ollama engine
 Links: Kural UI <-> host: MessagePort.  Workbench <-> host: small built-in "bridge" extension.
```

- **Chats outlive windows**: the host belongs to the main process, not a window. On quit, save and resume (`claude --resume`). A host that survives quitting the app is a later step.
- **Future shapes** are just more views on the same host.
```
kural/
  app/ui/          Kural's web UI (own framework, own colours)
  app/host/        agents, sessions, git, router  (from today's extension/lib)
  app/protocol/    message types shared by ui, host, bridge
  bridge/          built-in extension: open file, diff, selection, problems, Tab completion
  vscode/src/vs/platform/kural/electron-main/   frame.ts, viewWindow.ts, hostStarter.ts
  vscode/patches/  one patch per hook
  vscode/product.json, build/, test/
```

### Smallest patch set (D)
1. `platform/windows/electron-main/windowImpl.ts` 2. `windowsMainService.ts` 3. `windows.ts` (same folder)
4. `platform/menubar/electron-main/menubar.ts` 5. `platform/native/electron-main/nativeHostMainService.ts`
6. `platform/dialogs/electron-main/dialogMainService.ts` 7. `platform/lifecycle/electron-main/lifecycleMainService.ts`
8. `code/electron-main/app.ts` (start frame and host). Plus `product.json` and branding, as today.

### Upgrade procedure
1. Fetch the new tag; `git diff <old> <new> -- <the 8 files>`.
2. `git apply --3way` each patch. In 1.149.1 there is still one `new electron.BrowserWindow` (`windowImpl.ts:879`), and the same lookups exist with new line numbers.
3. **Guard test**: count `BrowserWindow.` lookups in main-process code; fail if the number changed. 1.149.1 already added at least two (`menubar.ts:645`, `nativeHostMainService.ts:989`).
4. Build, then run the probe above as an automatic test. Upgrade every 2-3 months, not weekly.

## 8. The smallest proof: 1-week spike
Do it on Adithya's Mac first, then Windows. No new features: Kural bar + 3 projects.

| # | Pass | Fail |
|---|---|---|
| 1 | One OS window in Mission Control / taskbar during 30 switches | A second window flashes |
| 2 | Switch under 100 ms, no blank frame | Any blank frame |
| 3 | Python + clangd or Pylance-type extension, debugger, terminal, git work in 2 projects at once | Any fails that works in plain VSCodium |
| 4 | Menu commands and shortcuts reach the visible project only | Wrong project |
| 5 | German dead keys + one IME type right after a switch | Lost or misplaced input |
| 6 | File drag from Finder/Explorer into chat and editor | Lands in the wrong view |
| 7 | Full screen, traffic lights / window buttons, title-bar drag | Unusable on either OS |
| 8 | Quit with an unsaved file in a hidden project asks first | Data lost |
| 9 | `window.state.focused` true only for the visible project | Still true for hidden |
| 10 | Patch 400 lines or less in 10 files or fewer | More |

**Decide**: 3, 4, 5 or 8 failing without a small fix on macOS or Windows = stop D there, use normal windows on that OS. If both OSes fail, fall back to **A**, not B.
Then ship in this order, each usable by colleagues: frame + project bar with today's extension untouched → move the AI engines into the host → Kural's own chat UI → review and multi-agent board.

## Not checked
macOS, Windows, Wayland, IME, drag and drop, real full screen. No VS Code source build (no `node_modules`). `agentHost` and `sessions` read selectively (specs, contracts, wiring), not every file. Theia and monaco-vscode-api from their public pages only, not run. Probe used VSCodium's bundle, not Kural's build, and no marketplace extensions.
