# The Code form, feature by feature (first principles review, 24 Dec 2026)
Reviewed on 24 December 2026 against the second version of the demo, Kural 1.3 and other tools. Older than `decisions.md`, `final-design.md` and `demo/`: where they differ, those win. Names of pictures (`crit/…`, `team/…`) point to files that are not in this repository.

## 0. The short version
**The Code form is the best part of the demo and needs less, not more.** Side bar, editor, panel and status bar are close to real VS Code. What makes it feel busy is what Kural adds on top: the same thing in two or three places. What makes it feel fake are a few basics every developer tries in the first minute and that do nothing (Ctrl+P empty, `:15`, F12, a terminal on the robot).

| | Verdict |
|---|---|
| **KEEP** as VS Code has it | Explorer, Search, Outline and Timeline, Extensions tab, editor tabs, breadcrumbs, split editor, diff, Problems, several terminals, Git graph, status bar, Manage menu, Command Palette |
| **SIMPLIFY** | Title bar, Source Control with several repos, Keep and Undo, Ctrl+K box, quick open, tab completion settings, context chips, fix a failed command, Plugins and Connectors tabs, Accounts menu, shortcuts page |
| **HIDE** | Debug (as today: F5 or the palette), Output (when an extension needs it), minimap (off, a VS Code setting), device icon (only when there is a device) |
| **CUT** | Tab Completion tab in the panel, magnifier and gear in the title bar, chat icon in the editor's toolbar, flask icons in Source Control, "6 files wait for keep or undo" bar, line by line "Explain" (only with voice), chat keys Ctrl+M/H/O/P, Ctrl+Esc, rename offer, keyboard picture |

### The five decisions that change the design most
1. **Keep is never a duty.** The files are already changed. A commit keeps, too. One small bar per open file, no reminder in other files. Undo takes back Kural's lines only, never yours.
2. **Ctrl+K is one box for change AND ask, and gives VS Code its two-key shortcuts back.** Enter = change, Alt+Enter = ask, Ctrl+L = to the chat. While the box is empty, the second key still counts: Ctrl+K Ctrl+C comments the lines.
3. **Title bar: VS Code's line plus three Kural things** (project, Chat or Code, Board). The K mark opens File, Edit, View … on Windows and Ubuntu. Today there is no menu at all there.
4. **Devices live in the terminal, not in Settings.** `+` menu and the icon at the bottom left open a terminal on `cell-robot`, amber, with its name. Kural writes the command there and never presses Enter.
5. **Side panels like today means: one repo at a time in Source Control.** One message box, one Commit button, one list, as in Kural 1.3 with one folder. VS Code has the setting for it.

---
## 1. How used is it? Evidence
463 commits, all by Adithya. Commits that touch each part (`git log -- extension/lib/<part>`), last change, lines:

| Part | Commits | Last | Lines | Reading |
|---|---:|---|---:|---|
| chat | 139 | 4 Dec | 5,615 | the product |
| tab (completion, terminal, panel, rename) | 26 | 14 Oct | 1,542 | used all day, stable since |
| browser | 10 | 28 Oct | 2,759 | not my area |
| devices | 10 | 14 Oct | 602 | he has boards and robots; colleagues: assumed |
| edit (Ctrl+K, selection buttons) | 9 | 24 Oct | 687 | he fixed 3 bugs in the box between 23 and 27 Oct: used |
| search | 8 | 12 Oct | 742 | rebuilt VS Code's; goes away |
| usage panel | 6 | 12 Oct | 192 | third view of the same number |
| scm (commit message) | 4 | 23 Oct | 138 | issue #104 (length) and "failed with nothing staged": used |
| plugins | 4 | 25 Oct | 1,091 | SSH address for Azure DevOps marketplaces added: the team's skills |
| connectors, fix, rules, review | 1 to 2 | 24 Oct | 238 to 547 | new in Oct, use not shown |

What users reported (#104 to #107, all 22 Oct): commit messages too long, buttons right at the selection, connectors off without removing, `git push ori` showed `.dockerignore`, own "/" shortcuts. So in my area these are really used: **commit message, selection buttons, connectors, terminal suggestions.**
His own words in the code: debug views "off by default, to keep Kural simple"; "no brand-colored Install button on every row".

---
## 2. Title bar and frame, compared with real VS Code
| | VS Code 1.140 / Kural 1.3 | Demo | Final |
|---|---|---|---|
| Height | 35 px (`window.ts:380`) | 44 px | 35 to 36 px, one more line of code |
| App menu | Mac: system bar. Windows, Ubuntu: File Edit Selection View Go Run Terminal Help | none, the K does nothing | **K mark = the menu** (VS Code calls it `compact`), also with Alt. Mac: system bar |
| Middle | arrows back/forward, search field with the project's name | Chat \| Code | Chat \| Code. Arrows only as Alt+Left/Right and in the Go menu |
| Layout buttons | 4, filled when the part is open | 3, always the same picture (`aria-pressed` is missing) | 3, **filled = open**. Only in Code |
| Search | in the middle | magnifier, and a second magnifier in the icon bar below with another meaning | cut in Code. Ctrl+P, K menu, Manage > Command Palette |
| Settings | gear at the bottom left | gear top right AND bottom left | **bottom left, in both forms** (in Chat at the foot of the chat list), so it is always in the same corner |
| Usage | status bar "Usage 20% · resets 3h 50m" | meter in the title bar | one place: title bar, no number below 70 % |
| Board | no | pill with count | keep |
| Window buttons | per system | right on all three | keep |

Result, left to right: `K  ● Weld cell ⌄` … `Chat | Code` … `▯▯▯  Board 2  ▬  – □ ×`. From 10 Kural buttons to 9 with the menu added, and none is there twice.
The chat can be hidden in three places today (title bar, editor toolbar, X). Two are enough: title bar and X.

---
## 3. Side bar
### 3.1 Explorer: KEEP
**Job:** find and open a file, see what changed. **Use:** always; he moved it back to its own icon on 4 Dec.
| Scenario | Show |
|---|---|
| First open of a project with 4 repos | only the repo of the open file is unfolded. Today all are open: 34 rows drawn and still not at the end |
| Kural works in a file | 1.3 colours it (blue reads, yellow changes) while it works. **Missing in the demo**, it was there on 22 Oct |
| Repo is context only or ask first | eye or lock at the name, right click "Kural's Access". Good as it is |
| Copies of split agents | never in Explorer, Search or Git. VS Code's `git.detectWorktrees` is off by default: leave it off |
| 1,500 files | only visible rows are drawn. Fine |
| Delete by mistake | toast with Undo. Fine |

**Missing:** "Add to Chat" in the right click menu (file or folder), and dragging a file into the chat.
### 3.2 Search: KEEP VS Code's, "Ask" is no longer a tab
**Job:** where is this text. Works in the demo (case, word, regex, replace, folder). **One addition:** no result shows "No results. Ask Kural where this is." That is the whole rest of Search & Ask here.
### 3.3 Source Control and graph: SIMPLIFY with VS Code's own setting
**Job:** see what changed, commit, push. **Use:** daily.
- With 4 repos and **zero** changes the demo shows 4 message boxes and 4 Commit buttons (`eco-git-clean.png`). VS Code does that too, but he never saw it, because 1.x is one folder per window. Set `scm.repositories.selectionMode: single` when a project has more than one repo: a small list of repos with a count, below it one box, one Commit, one list. A commit over several repos belongs to Review.
- Flask icons (run the checks) are not VS Code. Cut here, they live in Review.
- 1.3 has "Review changes" in this title bar. Keep one icon that opens Review.

| Scenario that really happens (team on Azure DevOps) | Fewest words |
|---|---|
| Nothing staged, Commit | commits all, like today |
| Empty message | Kural writes one, second click commits. Good, keep |
| Push refused, somebody was faster | "main has 2 newer commits. Pull first." with **Pull** |
| Merge conflict | VS Code's group "Merge Changes", its merge editor, one button "Resolve with Kural" (Claude Code has the same button since 2.1.331) |
| Not signed in, no network | Git's own message, and "Show Git Output" |
| Commit while Kural still writes in that repo | "Kural still works in cell-api. Commit now?" |
| Commit while changes are not "kept" | just commits. Commit = keep |
### 3.4 Extensions | Plugins | Connectors: KEEP the three tabs, make them real
**Job:** Extensions: the editor learns a language. Plugins: the AI learns a skill. Connectors: the AI reaches Jira, Azure DevOps.
- **Extensions:** the title has only Refresh. Add VS Code's `...` menu with **Install from VSIX** and "Update all". Real first day problem for a colleague from VS Code: Pylance, Remote SSH and Microsoft's C# are not in the open store (from memory, not looked up tonight). Show "Not in the open store. Most people use basedpyright." instead of an empty list.
- **Plugins:** missing is the one flow he built for his team: **Add marketplace**, paste `git@ssh.dev.azure.com:v3/…`, choose a plugin, choose "All my projects / This project (shared) / This project, only me". And a plugin's page that says what it adds. "Your team's skills" is a marketplace; the demo lists it under Connectors by mistake.
- **Connectors:** "Manage" jumps to Settings and out of the code. Turn on, sign in, remove must happen in the row. Three states: Connected, Sign in, Failed. The Settings page shows the same list for people in Chat (one component, one data).
- **Accounts menu:** also has Connectors. Cut there.

---
## 4. Editor
### 4.1 Tab completion: KEEP. Its panel tab: CUT
**Job:** write less. **Use:** the most used part.
A settings form is not a tool, so it does not belong between Terminal and Problems. 5 speeds, 3 engines, 3 local and 3 Claude models are choices nobody makes twice. **Status bar sparkle (as in 1.3, missing in the demo):** click = On / Off / "Off for Python files" / Settings. Engine goes to Settings as one choice: "Automatic, only on this computer, Claude".
| Scenario | Show |
|---|---|
| 1st time | grey text and "Tab" once. **After three accepts the hint goes away**, now it stays forever |
| Half of it is right | Ctrl+Right takes one word (VS Code's own key) |
| `.env`, key files | nothing is sent, sparkle crossed out, tip "Off in this file" (high risk finding D2 of our audit) |
| Offline, no plan left | the local model or nothing. No message, only the crossed sparkle |
| Kural has open changes in this file | no suggestions there (the demo does this; good) |

`Ctrl+Alt+Space` stands in the demo's panel and does nothing (tested). On a Mac that key switches the keyboard language (from memory): drop it, the sparkle is enough.
### 4.2 Ctrl+K, inline change and inline ask: SIMPLIFY to one box, ADD ask
**Job:** change or understand these lines without leaving them. **Use:** proven (9 commits, 3 of them fixes for the box within a week). Cursor has the same three keys today.
The demo shows only "What should change here?" (`eco-ctrlk.png`). 1.3 has Edit, Quick Question, Send to Chat, Cancel. So the demo **lost** the inline ask.
Final box: one line "Change or ask about these lines", and small under it: `Enter change   Alt+Enter ask   Ctrl+L chat`. After five uses the hints disappear.
| Scenario | Show |
|---|---|
| Nothing selected | on an empty line: new code here. On `def` or `class`: the whole function. The range is always tinted, so you see it |
| Alt+Enter with an empty box | explains the lines. So "Explain" needs no feature of its own |
| Answer to a question | text inside the box, box stays. "Do it" + Enter makes the change |
| Working | the lines stay, a thin moving line, Esc stops |
| Result | red and green in place, **Keep, Undo, Try again** at the box |
| Offline, limit reached | "Claude can't be reached. Your words are still here." + Try again |
| You changed the lines meanwhile | "These lines changed. Try again" and nothing is overwritten |
| Repo is context only | the box opens, only Ask works |
| Secret file | "Kural doesn't send this file." |

**"Explain" today** goes line by line through the code, with a note in the code and the same note again above the chat box (`eco-explain.png`). That is a voice feature. Without voice: cut.
### 4.3 Buttons at a selection: ADD again (missing in the demo)
He asked for them twice (#104, then "pop up by themselves" on 24 Oct). `Ask or change Ctrl+K` and `Add to chat Ctrl+L`. New rule against noise: only when a full line or more is selected, not when you double click a word to copy it.
### 4.4 Keep and Undo: SIMPLIFY. The biggest change
**Job:** see what Kural did here, take back what is wrong. **First principle:** the file on disk is already changed, tests run with it. So "Keep" only means "I have seen it". Nobody presses it 7 times per answer on day 50.
After one answer the demo tells you about the same 7 files in six places: chat list, "7 files changed", bar in the file, buttons per place, badge in the icon bar, letters in the tree (`eco-pend1.png`). In a file without any change it still says "6 files wait for keep or undo" (`eco-pend-undo.png`).
| Rule | |
|---|---|
| Colour | green and red in the code until you keep, commit, or change the line yourself |
| One bar | bottom middle, only in a file with changes: `‹ 1 of 3 ›   Undo   Keep   Next file`. Same bar for one place and for ten |
| Per place | the two small icons only when the pointer or the cursor is there |
| Elsewhere | only the strip in the chat: "7 files changed  Review". It counts what **this chat** changed. Now it also counts your own typing (`eco-problems-panel.png`: "1 file changed" after I deleted a colon) |
| Commit | keeps |
| **Undo after you typed in the same file** | only Kural's lines go. If you changed one of them: "You changed line 17 after Kural." `Undo the rest` `Undo all` |

**Data loss in the demo, tested:** Kural changed `preflow.py`, I typed my own line at the end, pressed **Ctrl+Backspace** to delete a word: Kural's change AND my line were gone. `keepKeys` in `Editor.vue` takes Ctrl+Backspace for Undo; the shortcuts page says Ctrl+Shift+Backspace. Only the second one is right.
### 4.5 Saving: one new rule, invisible
Kural and the tests read the disk, not your screen. 1.3 saves a file only right before Kural edits it, not before it reads (`chat/index.js`, near 2517). Claude Code's own extension saves before every read (`autosave`, on). **On Send, Kural saves the project's open files.** No question, the dots in the tabs vanish.
### 4.6 The rest
| | Verdict | Note |
|---|---|---|
| Go to definition F12, references Shift+F12, rename F2, format | KEEP (free from VS Code) | F12 does nothing in the demo and the right click menu has none of them. Every developer tries this first |
| Rename offer of 1.3 ("also change it in 3 files?") | CUT | F2 does it exactly, the offer only searched text |
| Split editor, breadcrumbs, sticky lines, preview tabs in italics | KEEP | good |
| Diff ("Open Changes") | KEEP | good |
| Minimap | HIDE | off in 1.3 on purpose, off in the demo. The marks in the scroll bar show changes |
| Problems | KEEP | a light bulb at the line with **Ctrl+.** ("Fix with Kural") is missing in the demo; only the bulb in the list works |
| Language, encoding, line end, indentation in the status bar | KEEP | in the demo three of them only show a toast. Open VS Code's small list |

---
## 5. Panel
### 5.1 Terminal: KEEP, and give it names
**Job:** run something in the right folder. Three terminals now read "pwsh weld-module, pwsh weld-module, pwsh weld-module". Show **folder first, then what runs**: `weld-module`, `cell-panel  npm run dev`, `cell-robot`. A new terminal starts in the repo of the open file; the arrow lists repos, then devices.
| Scenario | Show |
|---|---|
| Kural started `npm run dev` | it is a normal terminal tab with the small K, you can stop it like any other |
| You switch to Chat and back | half typed command is still there. **Now it is gone** (tested) |
| Ctrl+E, Ctrl+L, Ctrl+R in the terminal | belong to the shell. **Now Ctrl+E throws you into the Chat form** (tested) |
| Window closed while something runs | "npm run dev is running in cell-panel. Close anyway?" |

**AI suggestions in the terminal** (whole commands, plain words to a command): decided as "later" already. Know that this is the one used feature that disappears here (#106). VS Code's own list of commands and files stays.
### 5.2 Fix a failed command: SIMPLIFY
**Job:** "why did this fail?" without copying.
- The demo prints an explanation under the failed test before anyone asked. The real thing would cost an AI call at every failure. And it works only for pytest: `npm run foo` fails and nothing is offered (tested).
- **Final:** any command that ends with an error gets one small bulb beside it, where VS Code has its terminal quick fix (a proposed API; Kural is built in, so it may use it. Read, not tried). Click: the chat gets a chip `pytest -q, failed` and "Fix this." and waits for your Enter, as in 1.3 and Claude Code. Ctrl+C (code 130) and `grep` without a hit are not errors.
- Even simpler: the chat may read the last commands of the open terminals, so "why did that fail?" just works (Claude Code does this since 2.1.339).
### 5.3 Devices over SSH: SIMPLIFY, move into the terminal
**Job:** look at a log on the robot's computer, or restart something there, without leaving the code. **Use:** he and his robots, others assumed.
Now: the icon at the bottom left leaves the Code form and opens Settings; "Open terminal" is a toast (`eco-remote.png`). Final: icon or `+` menu, choose `cell-robot`, a terminal opens beside the local ones.
| Scenario | Show |
|---|---|
| No device yet | no icon in the status bar. `+` menu has "Add a device..." |
| Connecting, connected | "Connecting to cell-robot", then its prompt |
| Off or not reachable | "lab-pi doesn't answer. Last seen Friday." **Try again** |
| Connection lost while something runs | "Connection lost. The program on cell-robot may still run." **Connect again** |
| Key of the device changed | refuse, say why, "Forget its key" (as 1.3) |
| First time | password once, then Kural's own key (as 1.3). Show the fingerprint before the password is sent (D11) |
| It can move (Machine) | tab and top line amber: "cell-robot moves. Only your Enter starts something." |
| **Kural has a command** | it stands in the prompt, not started: `sudo systemctl restart weld`, with "Written by Kural. Look at the cell, then press Enter." The terminal never takes the keyboard by itself |
| You paste several lines | always ask on a Machine: a line break in the clipboard is an Enter |
| Context for the chat | chip `cell-robot` in the chat box, × removes it |

This replaces the separate robot dialog and keeps his rule (only a key press moves a robot). Settings > Devices stays for add, rename, remove.
### 5.4 Debug: HIDE, exactly as today
F5 or the palette shows Run and Debug and the Debug Console, and **when the session ends they go away**. In the demo one F5 leaves an extra icon and four extra tabs forever. Output: hidden in 1.3 by patching VS Code; bring it back on demand, because it is the only place where Python or ESLint say why they fail.

---
## 6. Ctrl+P, palette, status bar, Accounts, Manage
**Quick open: SIMPLIFY, it is broken where muscle memory starts.** Tested in the demo:
| Type | VS Code | Demo |
|---|---|---|
| nothing | recent files. Ctrl+P, Enter = back to the last file | empty box |
| `p` | files | nothing, needs 2 letters |
| `:15` | line 15 | nothing |
| `preflow.py:12` | file and line | nothing |
| `@` / `@enter` | names in this file | nothing |
| `>` | commands | works |
| Go to line, then type | cursor in the editor | the focus is nowhere, the next keys do nothing |

Final: empty = the last 5 files, then 3 chats. Files first, "Ask Kural: …" always the last line (Tab or arrow down). One box, no modes to learn. The palette also needs "Tab Completion: Turn Off", "Open a Terminal on a Device", "Add Marketplace".
**Status bar: KEEP.** Add the sparkle, take away nothing.
**Accounts (person icon): SIMPLIFY** to what people ask: "Claude, signed in, 34 % of 5 h, back at 16:40", Switch profile, Sign out, All accounts.
**Manage (gear): KEEP** VS Code's entries, that is where people look for them.

---
## 7. The chat beside the code
**Job:** tell Kural what to do while you look at the code. **Use:** the product.
KEEP: name, +, history, `...`, X, drag to size (270 to 680), hide. No maximise: that is the Chat form, one key away.
**Must fix: a half written message is lost when you go to Chat and back** (tested; the box keeps its text in itself, not in the chat). This is principle 2, "your work can't get lost".
**Context chips: SIMPLIFY to two kinds.**
| Chip | Look | How it comes and goes |
|---|---|---|
| Automatic | thin, grey: `preflow.py`, or `preflow.py 12 to 15` while you select | follows you. × leaves it out until you open or select something else (Claude Code does the same). **No × in the demo** |
| Yours | solid | Ctrl+L or "Add to chat". Several at once, from several files. × or Backspace. **Not possible in the demo:** Ctrl+L only moves the cursor, the selection is gone after the next click |

A queued message keeps the chips it had when you pressed Enter. `.env` and ignored files: only the name goes along, with a small lock. "/" lists skills and own shortcuts (#107); in the demo it lists nothing.

---
## 8. Keys: what Kural takes from VS Code, and does it hurt?
| Key | VS Code | Kural | Hurts? | Decision |
|---|---|---|---|---|
| **Ctrl+K** in the editor | first key of about 110 shortcuts: comment, fold, format, themes, shortcuts, compare, preview | change box | **Yes, much.** 1.3 only says "use Ctrl+/". A Cursor user wrote in 2024 that this kept him from paying | Keep the key, and **let the second key through while the box is empty** (Ctrl+C, U, 0, J, F, S, T, X, I, W). VS Code has the context key `commentIsEmpty` for it. Only second keys without Ctrl (Ctrl+K Z, V, D) stay lost in the editor |
| **Ctrl+L** | select line | with a selection: add to chat. Else: to the chat box, again: back to the code | a little, same as Cursor | Keep. Not in the terminal, not in the browser tab (address bar) |
| **Ctrl+Enter** | new line below | keep, only while a change waits here | a little; keeping never loses anything | Keep |
| **Ctrl+Shift+Backspace** | free in the editor | undo Kural's change | no | Keep. **Never Ctrl+Backspace** |
| **Ctrl+E** | Windows, Ubuntu: second key for Ctrl+P. Mac: find with the selection | Chat or Code | little. Cursor / Grok Build uses it for the same thing | Keep, but in the terminal it stays the shell's "end of line" |
| **Ctrl+P, Ctrl+Shift+P, F1** | quick open, palette | same | no | Keep |
| Ctrl+P, H, O, M **in the chat** | open file, replace, open, tab | plan mode, effort | **Yes.** With the cursor in the chat, Ctrl+P does not open a file | **Cut all four** |
| **Ctrl+Esc** | Windows: Start menu | Claude in a terminal | **does not work on Windows.** Claude Code moved to Alt+Y there | Cut, palette only |
| Ctrl+W in the chat | closes the open file | closed a chat tab | no chat tabs any more | Cut |
| Ctrl+Alt+Space | Mac: keyboard language | tab completion | on Macs with two languages | Cut, sparkle |
| Ctrl+Alt+N | free (the extension Code Runner uses it, from memory) | new chat | a little | Keep, his habit |
| Ctrl+Shift+F, H, F4 | search | was Kural's search | no | VS Code's again |
| Alt+K | nearly free | talk | Claude Code's extension uses it for "add lines" | only bound while voice is on. In the demo it opens a voice offer when voice is off: cut |
| Git's Ctrl+K chords | | moved to Ctrl+Alt+K | | back to normal with the rule above |

No Ctrl+Alt+E, Q, M or 7 to 0: on a German keyboard these type €, @, µ and brackets.
**Shortcuts page:** cut the keyboard picture. A list of eight rows and "All other keys" (opens VS Code's own page). The sentence "All other keys of VS Code work as before" is wrong today because of Ctrl+K.

---
## 9. What the final demo must show, so he can judge by hand
### Must
| # | State or flow | Clicks |
|---|---|---|
| 1 | Ctrl+P: recent files when empty, one letter, `:15`, `file:12`, `@name`; cursor lands in the code | Ctrl+P, Enter |
| 2 | Ctrl+K box with change, ask, to chat; answer inside the box; Ctrl+K Ctrl+C comments | select, Ctrl+K, Alt+Enter |
| 3 | Buttons at a selection, own chips from several files, × on every chip | select, Ctrl+L, twice |
| 4 | One keep/undo bar, commit keeps, undo spares my own line, Ctrl+Backspace deletes a word | build the gas time, type a line, Undo |
| 5 | Nothing gets lost between Chat and Code: half message, half command, cursor, scroll | type, Ctrl+E twice |
| 6 | Title bar: K menu on Windows and Ubuntu, layout buttons with state, no second magnifier or gear | click K |
| 7 | Terminal on `cell-robot`: connect, amber, prepared command, you press Enter. `lab-pi` doesn't answer | `+` arrow, cell-robot |
| 8 | Source Control with one repo at a time | click the repos |
| 9 | Shell keys stay with the shell (Ctrl+E, Ctrl+L) | type in the terminal |
### Should
| # | State or flow |
|---|---|
| 10 | Bulb beside **any** failed command, chip in the chat, Enter sends |
| 11 | Sparkle in the status bar: on, off, off in `.env`; the panel tab is gone |
| 12 | Add a marketplace by Azure DevOps address, choose where a plugin goes; connector signs in inside its row |
| 13 | F12, Shift+F12, F2 on the sample code, and in the right click menu; Ctrl+. with "Fix with Kural" |
| 14 | Files light up in the Explorer while Kural reads and writes; only the active repo is unfolded |
| 15 | Push refused, and a merge conflict with "Resolve with Kural" |
| 16 | Ctrl+K while offline or at the limit: the words stay |
| 17 | Terminal names: folder first, then the program |
| 18 | Status bar lists instead of toasts; "Add to Chat" in the Explorer; unsaved files are saved on Send; "/" lists skills |
### Later
Debug session that ends clean, Install from VSIX and "not in the open store", connection lost and changed key on a device, Output on demand, AI commands in the terminal, a second editor group.

## 11. Not checked, open for him
- Nothing here ran in a real Kural 2.0; what VS Code can do I read in its 1.140 source, I did not try it. The Ctrl+K rule needs one hour of trying in 1.3 first: if someone types both keys faster than the box opens, the second one goes to the editor.
- "Used" means git history and issues. There is no usage data and nobody asked the colleagues.
- **Two things he should confirm**, because he said "exactly like today": the Tab Completion tab leaves the panel, and Source Control shows one repo at a time.

Sources: [Claude Code: settings and shortcuts](https://code.claude.com/docs/en/vs-code-settings.md), [Claude Code: use the extension](https://code.claude.com/docs/en/vs-code-guide.md), [Cursor inline edit](https://cursor.com/help/ai-features/inline-edit.md), [Grok Build shortcuts](https://docs.grok.com/build/agents-window/reference/keyboard-shortcuts.md) (cursor.com sends you there), [Cursor forum on Ctrl+K](https://forum.cursor.com/t/keyboard-shortcuts-chorded-to-ctrl-k-command-k/24).
