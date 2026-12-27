# Eighth round (26 Dec 2026): Adithya's 20 points after using 2.0 for a morning

This file wins over every older one in docs/2.0. It says what he asked for and how it works. His numbers are kept.
Six areas work at the same time, each in its own worktree. **Read your area in full, the rest quickly.**

## Rules for every area
- Read `docs/2.0/README.md` ("Rules that don't bend") and `final-design.md` section B before you change anything on screen. One look everywhere:
  Kural's own menus, dialogs and cards (`app/ui/src/kit`), never VS Code's quick pick, input box or notification where he sees it as Kural.
- Short British English, no emoji, no em dash, plain words. Small, readable code; no new dependency without a strong reason. Old 1.x code in `extension/` may be read for its lessons.
- Permissions decide in one place (`permission-policy.js`). Never read, copy or store a login. Nothing goes to a machine without a key held by a person.
- Only your own files. `app/protocol/messages.mjs`, `app/ui/src/core/actions.js`, `store.js`, `bridge/package.json` and `bridge/extension.js` are shared: small additions in a block of your own, no reordering.
- Never: push, pull request, tag, `main`, sudo, install.sh, the installed Kural (`/usr/share/kural`), `~/.config/Kural*`, `~/.kural*`, DISPLAY :1, his D-Bus, his sound card or microphone, docker, ports 22 5000 808x 27017 27018 65432, `pkill`. Stop only what you started, by process id.
- Test what you change (node --test, only your files) and **use it in a running test copy** with mouse and keyboard; look at screenshots in dark and light.
  Every command under a minute or in the background. Then commit on your branch, in good portions.
- Be economical: no sub-agents, no long reading tours, no second opinion rounds.

## projects: points 1, 3, 4, 5, 11, 12, 13, 17
1. **Theme for Code** goes out of Settings (and the K menu). Code always follows Kural's own theme; a theme chosen before is reset.
3. **From Kural 1.3** (Settings, Welcome) only as long as there is something of 1.3 to bring over and it hasn't been done. Afterwards it is nowhere.
4. **The project's colour also tints the title bar**, the whole row, in Chat, Code and Board, the same tone as the bar at the left in Code (both modes, text measured for contrast). Without a colour everything is as now.
5. **Access of a folder in the Explorer**: every project folder has an icon at the right: pencil = can edit, eye = context only, a question mark = ask first. The icon takes the place of the coloured dot and has its colour (git's colour when something in it changed, else grey). Tooltip in words. (FileDecoration with a ThemeIcon badge: proposed API `codiconDecoration`; if git's dot can't be joined with it, find a way that shows one sign.) **Right click > Access** with the three choices, the current one ticked; it takes effect at once, the same setting as in Manage project.
11. **Project menu**, in this order: the current project, *Manage project...*, *Add folder to project...*, *Close project* | other open projects | *New project...* | *Closed* and the list. A closed one has a small x on hover, "Take off the list": folders and chats stay, opening the folder brings it back. The search field only when there are more than eight projects.
12. **Manage project**: "Chat folders" is called *Manage chats*. "Take out of Kural" becomes *Clear chats*: a red warning says that all chats and chat folders of this project will be deleted, how many, and which hold work that is in no commit. Chats that work are stopped first. Branches with commits that are nowhere else stay, and the warning says so. Claude Code's own files are never touched.
13. **Manage project is a floating window** like Settings, over the page he is on; Esc and x close it.
17. **"Only read" is no choice any more.** Can edit, Context only, Ask first. A folder that has it now becomes Context only. A folder he hasn't trusted shows "Not trusted" and the button *Trust*.

## ai: point 2
- **Settings > AI** lists Claude, ChatGPT and Gemini, each with its state in words, who is signed in, plan and limits, and the one button it needs: *Add*, *Sign in*, *Sign out* (asks first, says that this also signs out the program in the terminal). *Add AI* offers the ones that aren't there. Installing shows what is run and how it goes; a failure says what to do.
  ChatGPT = OpenAI's `codex` (`codex app-server`), Gemini = Google's Antigravity `agy`, both with his own account, found and started like `claude`. Lessons: `extension/lib/ai/{codex,agy,clis,install}.js` and CLAUDE.md (Codex, Google Gemini).
- **Another AI helps in a chat.** Claude gets one tool, `ask_other_ai` {ai, task, why, files}. For something Claude can't do itself, above all making or changing a picture, it says so and a card asks: "Claude can't make pictures. ChatGPT can. Ask ChatGPT?" with *Ask ChatGPT* / *No*, and it shows what will be sent. Never without his yes, in every mode, also Auto. While it works: a line with the moving slash and Stop. Pictures appear in the chat (open large, save) and their path goes back to Claude, which puts them where they belong. Words come back as an answer with the AI's name on it.
  If that AI isn't set up, the card offers *Add ChatGPT* and goes on afterwards. The other AI gets only the task and the files named, runs read only in an empty folder, and can't change the project. Which AI can do what stands in one table.
- He may also ask himself: "ask ChatGPT to ...". Limits of each AI are shown; one at its limit says when it is free.

## composer: points 6, 8, 9
6. **Enhance prompt** is back: a wand beside the microphone, Alt+E in the box (Ctrl+Shift+E is the Explorer). Rethought:
   - It looks at the project first (read only, few looks, `extension/lib/enhance` has the sandbox, the secret file rules and the injection checks: reuse them), the chat so far, the chips and the open file.
   - It keeps his words, language and intent, and adds only what makes the result better: the goal in one sentence, the real places (checked paths and names), what must stay as it is, how to see that it's done. A small wish stays small. Something already clear: "This is clear already", nothing changes.
   - If one thing decides everything and can't be known, it asks at most two short questions with buttons above the box, then goes on. Never invents.
   - While it looks: the slash and what it looks at, Esc stops. Then the new text stands in the box, editable, with *Undo* (and Ctrl+Z) and *Again*. It never sends.
8. **Context size**, like in Claude: a small ring in the footer of the box; tooltip "Context 247K / 400K (62 %)"; a click opens a card with the bar, the parts (messages, memory files, tools, ...), when it is compacted, and *Compact now*. Claude Code tells these numbers over its control channel (look for `get_context_usage` in the installed program); without it, from the usage of the last answer. Amber from 80 %.
9. **Lines are written `file.yml L21-L23`**, one line `L21`, everywhere: chips, sent messages, tooltips, the Ctrl K card, the voice's page (not its speech).

## tabs: points 14, 18, 7
14 + 18. **Chats are tabs, like in a browser**, at the top of the chat panel in Code and above the chat in Chat mode:
   - A tab has the sign of its chat (moving slash, amber, green, red), the name, x on hover; + at the end; the history and the chat's menu stay at the right. Many tabs shrink, then scroll. Middle click closes, double click renames. Closing a tab only takes it off the row; a chat that works goes on. The row is remembered per project.
   - **Drag**: along the row to reorder; onto the left, right (or lower, when narrow) half of a chat to **split**; onto another pane's row to move it there. The place where it will land is shown while dragging, and Esc cancels.
   - **Split view**: up to four chats side by side (stacked when a pane would be under 320 px), each with its own box, scroll place, draft and row of tabs, dividers to drag, double click = equal. All work in parallel. The active pane is recognisable without a box in a box. In Code the panel becomes wider when a split needs it, as far as the code keeps 400 px. Also in the menu of a tab: *Split right*, *Split down*, *Move to the other side*, *Close*, *Close others*.
   - Keys: Ctrl+T new, Ctrl+W close, Ctrl+Tab next, Ctrl+Shift+T opens the last closed one, Ctrl+\ splits, all only while the chat has the keyboard.
   Write this new; the 1.x implementation is not a model.
7. **The bar at the bottom goes through to the end**: under the chat panel in Code the same bar, same height, colour and upper line, at every zoom. In it, quiet and at the right: the limits of the AI ("5 hours 3 %, week 91 %"), which open Settings > AI.

## voice: points 15, 16
15. **Interrupting works**: he starts to speak and Kural is silent within a quarter of a second, in the middle of a word, and listens to what he said from its first word. Find the real reason why it finishes the sentence today: the way from the microphone to the player, the echo of the loudspeakers, sound already handed over to the system. Lower the voice at the first sign of speech, stop when it is speech, go on when it was a cough. Must work with loudspeakers, not only with headphones.
16. **Without the keyboard**: when voice is on, everything can be reached by speaking. Opening a file by voice didn't work for him: reproduce it, repair it, also for names said loosely ("the pre-flow file", "docker build yaml"), several matches are asked back by number. Then: go to line, symbol, definition, back; tabs, panes, projects, Chat/Code/Board, side bars, terminal, settings; new chat, write, change and send a message, stop, queue; answer questions and permission cards; keep, undo, next change, review; search and ask; run and tests; save; commit with a spoken summary and a yes; scroll, zoom, read aloud, "what can I say". Every action of the page's action list is available to it, so new ones come by themselves. What isn't a known command is understood by Claude's quick model from that list, and only if nothing fits it goes to the chat as words. It says in a few words what it did or why not. Things that delete, commit or run need a spoken yes. **A command for a machine is never sent by voice** (rule 1): it says that the key is needed.

## code: points 10, 19, 20
10. **Tab completion's menu** and everything else of Kural that still appears in VS Code's own look (quick picks, input boxes, notifications from `bridge/`) comes in Kural's look, with Kural's menu or dialog, at the place where he clicked. Make one small way for the bridge to ask the page for a menu, a question or a message, and use it everywhere.
19. **Commit messages in Source Control**: a sparkle in the message box writes the message from what is staged (else from all changes), in the style of the repository's last messages; a second click writes another; Esc stops; his own text comes back with Undo. The host writes them already for Kural's own commit (`app/host/changes/describe.js`): use that.
20. **Search and Ask** in the side bar's search: a switch *Search | Ask* at the top. Search is VS Code's own, complete. Ask: a question about the project in his own words, answered quickly by the light model reading the project (read only), streamed, with the places as `file L12` that open on a click, further questions, *To the chat*, Stop, and a history of the last questions. Ctrl+Shift+F opens Search, again on it switches to Ask.
