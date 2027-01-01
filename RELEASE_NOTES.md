## What's new in 2.0.0-alpha.10

- **Auto asks for nothing that stays on your computer.** No long press of Enter any more for Docker containers, `sudo`, your own
  programs or anything else that runs here, also on Windows and a Mac. Your computer's own address and name, Docker's network
  and a cluster on your computer count as here, too.
- **Kural still asks when it sees a robot, a device or another computer**: `ssh`, an address in your network, a serial port.
- **Good to know:** in Auto, Kural can't see where a container, a command with `sudo` or your own compiled program sends
  something when no address stands in the command. On Windows and a Mac that is also so for other programs. Use Agent when you
  work beside a robot that is switched on.

**Tested so far:** Kural's automatic tests on Ubuntu, a Mac and Windows. Robots and other computers were stand-ins.

**Who gets it.** Kural 2 offers it by itself within a day, or at once with "Look for new versions" in Settings, General; then
click "Install and restart". Your projects, chats and settings stay.

## What's new in 2.0.0-alpha.9

- **Pictures open large, and you can zoom.** A picture takes the whole window. Zoom with the mouse wheel, by pinching, with
  the buttons or with + and -, and pull it with the mouse. A double click shows it in its own size, another one all of it.
- **Pictures the AI makes stay out of your repositories.** They lie with the chat and are deleted with it. Ask for the file
  in the project when you want it there.
- **Kural remembers Auto.** A new chat starts in the mode you chose last, Agent or Auto. "Build it" goes back to the mode you
  were in before Plan, and a fork keeps its mode.
- **Auto works without asking**, as in Claude Code: also when it commits, merges, pulls or pushes to `main`, uses a connector
  or opens a website. It still asks before something that may move a machine or reaches another computer, in a repository you
  locked, and before it sends a form, pays or deletes something on a website. On Windows it also asks before programs such as npm or
  Python, because Kural can't watch there what they start.
- **Run beside Copy.** A command in an answer runs with one click in the terminal at the bottom. A new terminal opens only
  when there is none, or when something is still running in yours.
- **Stash, switch and pull leave you on the branch you asked for.** Kural made a new branch for the chat after them, although
  there was nothing to commit. It still makes one when the chat changes code on `main`.
- **The search box has a close button.**

**Tested so far:** Kural's automatic tests on Ubuntu, a Mac and Windows, and a look at the changes on Ubuntu.

**Who gets it.** Kural 2 offers it by itself within a day, or at once with "Look for new versions" in Settings, General; then
click "Install and restart". Your projects, chats and settings stay.

## What's new in 2.0.0-alpha.7

- **Agents talk with each other.** "Let two agents discuss this" or "a role play with Maya, Sam and Arjun": they speak in turn,
  Claude and ChatGPT mixed if you like, and you read along as in a group chat. Write to all or to one of them, pause, or
  stop. Agents that work side by side can write to each other, too.
- **Effort.** Low, Medium, High, Extra or Max beside the model in the chat box, and **Ultracode** for big coding tasks: Kural
  plans first and shares the work among agents.
- **More models.** Older models of Claude and ChatGPT that still work with your account, in the model menu.
- **Plan works in the terminal.** It runs commands, tests and builds without asking, and changes nothing in your project's
  code: if a command does so all the same, Kural puts it back and says so. When it is not certain that the
  command did it, Kural leaves the file and says that. Machines, `sudo`, `main` and what posts or publishes still ask.
- **Find skills.** More than 100 skills from public collections in Settings, such as brainstorming, grouped by what they are
  for, with a search. You look at a skill before you add it. **Add from an address** takes a GitHub repository, an https
  address or ssh.
- **Kural Rules.** Rules for all your projects have their own page in Settings. Say "from now on, always ..." in a chat and
  Kural offers to make it one.
- **Tab completion in the terminal is back**, with commit messages from your changes and plain words that become a command.
- **ChatGPT is asked without a card** once you are signed in there. The chat shows what it was asked. A card comes only when
  there is something for you to decide, such as a file that may hold a password or lies outside the project.
- **Connectors** are found in the public list while you type.
- **Remove folder from project** with a right click in the Explorer.
- **Roles** have only a model to choose. What a chat may do is set in the chat alone: a role that never used Auto or only
  planned no longer limits it.
- Settings has its name on top, Computers are called Remote PC, and a project's settings no longer list its commands.

**Tested so far:** this version came quickly. Kural's automatic tests ran on Ubuntu, a Mac and Windows, and most of the new
things were looked at once on Ubuntu with stand-ins for the AIs. The long round by hand that alpha.6 had was not repeated.

**Who gets it.** Kural 2 offers it by itself within a day, or at once with "Look for new versions" in Settings, General; then
click "Install and restart". Your projects, chats and settings stay.

## What's new in 2.0.0-alpha.6

- **Coming from Kural 1.3 is a short wizard** at the first start: it shows what it found and brings it over, also in the
  background. When everything is there, "From Kural 1.3" leaves Settings. With "Not now" you find it there until you want it.
- **Your "/" shortcuts and your preferences come over from 1.3**, with the same names and texts; preferences become roles. If
  you moved to alpha.5 already, they appear by themselves at the first start of this version.
- **Voice mode is one button.** Click it and talk with Kural as with a person: it answers aloud, you can talk over it, and
  work you ask for goes to your chat, where you see it. Before something needs your permission it asks aloud, and only a clear
  yes counts. The separate microphone button and dictation are gone.
- **Agents when you ask for them.** "Create a team and do this", "do it with five agents", "take 100 agents": Kural starts
  exactly that, without a limit. One card shows them all, those that need you first, with one Stop for all. The Split button
  is gone.
- **Roles.** Give a chat or an agent a role: Explorer, Critic, Teacher, Code auditor, Tester, Writer or one of your own. Say in
  one sentence what it should do and Kural writes it. A role can only make a chat more careful, never freer.
- **Skills, connectors and plugins in Settings.** See what is there and whether it works, switch it on or off, add and remove
  it. Before something is added Kural shows what it runs and which servers it contacts.
- **Your own "/" shortcuts.** Make them in Settings, or save a message you sent as one, and type / anywhere in a message.
- **Rules of a project.** Write in one sentence what always holds, in Manage project, and every chat follows it. Rules can be
  yours alone or a file for the team, and new ones that come with a pull are shown to you first.
- **The AI can use the browser** in the preview: it opens pages, looks, clicks and fills in what you ask for. It never posts,
  shares or sends a message: that click is yours. Before it buys, deletes or sends a form on a website it asks you each time.
- **Design in the preview.** Click anything on your app's page and write what should be different, draw on it, or change words,
  sizes and colours by hand, and let the chat write it into your code. Ctrl+Shift+D (Cmd+Shift+D on a Mac).
- **Tab completion** also comes when you place the cursor with the mouse, on empty lines, and in comments that start with #.
- **The Board is gone for now.** A chat in another project that waits, works or stopped shows at that project's tab and under
  your chats, and one click takes you there.
- While a file is written you see its last lines, and clicking a result in the search box works again.
- **Without Claude** a new chat works with ChatGPT by itself, once you are signed in there.
- **Preview** also finds the apps of a repository that keeps them in folders, such as `web` and `api`.

**Faster and safer.** Changes with thousands of files are there after a second or two. A half-written message, a commit message
and the place where you were reading are still there after a restart. In Agent and Plan, Kural now also asks before searches
that would print a file with passwords, before anything reads or writes outside your project, and before a push or merge that
reaches `main`, however the command is written. Auto still works alone.

**Tested so far:** about 420 things one does with Kural were tried by hand on Ubuntu 24.04, most of them with a stand-in for the
AI and about fifty with the real Claude. On a Mac (Apple Silicon), on Windows and on Ubuntu 22.04 GitHub's machines install it,
open a project, get an answer, open the editor and close it. Voice was tried with recorded and made voices, not with a real
microphone, and other computers over SSH with a stand-in. Nobody has worked a whole day with it on a Mac or on Windows yet.

**Who gets it.** Kural 2 (alpha.5) offers it by itself within a day, or at once with "Look for new versions" in Settings,
General; then click "Install and restart". Your projects, chats and settings stay. If you go back to alpha.5, your chats are still there; roles, rules, shortcuts and what the AI
did in the browser are not shown there.

**Known gaps**
- On a Mac and on Windows Kural asks before more commands than on Linux. Nothing is signed with a paid certificate, and a Mac
  asks for the microphone again after every new version.
- Chats run on Claude and ChatGPT only. The AI for Ctrl+K and commit messages is Claude.
- Not in Kural 2 from 1.x: the Board, the Split button, dictation, Auto as a choice of model, a chat with a model on your own
  computer or Gemini, side chats, reading an answer aloud with a button, profiles, lesson pages, Jira tickets, and saving
  settings to a file.
- When a pull adds a program to a project's `.mcp.json` after you trusted the project, the next chat starts it without a new
  question.

## What's new in 2.0.0-alpha.5

**Kural 2 is a new program, and this is its first public test version.** Say what should change, watch it happen, and look
at the code when you want to.

- **One window for all projects.** Each project is a tab with its chats. **Chat** is for saying and looking, **Code** is a
  complete VS Code with your extensions, **Board** shows everything that works or waits for you.
- **Claude and ChatGPT**, through the Claude Code and Codex you already have and their logins. No API key.
- **Agents.** "Do this with three agents" starts three. You see each one, can answer it, stop it, or open its chat.
- **You stay in charge.** Agent asks before commands, Plan only reads, Auto works alone. Every answer lists the files it
  changed, with Undo.
- **Voice**, when you turn it on: it listens and speaks on your computer, and only the words go to the AI.

**It takes the place of Kural 1.x.** Your 1.x settings and chats are not touched: Kural 2 keeps its own data and only reads
the old. At the first start it offers to bring your projects, chats and settings over. To go back, install 1.3 again and
everything is there as before.

**Who gets it.** A test version of Kural 1.x (1.2.1-beta or 1.3.0-beta) offers it by itself, within a day. If you have a
final version, or one of the first tries of Kural 2 (alpha.1 to alpha.4), download it below. From then on Kural 2 looks once a day for a newer one, tells you, and installs it when
you click in Settings, under General.

**Tested so far:** used on Ubuntu 24.04. On a Mac (Apple Silicon), on Windows and on Ubuntu 22.04 GitHub's
machines install it, open a project, get an answer, open the editor and close it, with a stand-in for the AI. Nobody has
worked with it there yet, so please expect faults.

**Known gaps**
- On Linux Kural stands between the programs an AI starts and your other machines. A Mac and Windows don't have that yet, so
  Kural asks more often there: on Windows Auto asks before commands as Agent does, on a Mac it asks before a program Kural
  can't look into.
- Nothing is signed with a paid certificate. The first start needs one more step (below), and a Mac asks for the microphone
  again after every new version.
- Voice was never tried on Windows with a real microphone, nor notifications there.
- While Kural is open, Windows does not let you rename or move the folder of a repository. Close the project first.
- Chats run on Claude and ChatGPT. Gemini only makes pictures and answers questions for them, and models on your own
  computer are for Tab completion only: chats with either, as in 1.x, are not in Kural 2 yet.

## Not released yet, in Kural 1.x

- **Voice mode.** The new button left of the mic (Ctrl+Alt+Shift+V) starts a spoken conversation with the chat's
  Claude: just talk and pause, and it answers out loud about a second later, while it keeps listening. Talk over it to
  interrupt; "mm-hmm" or a cough doesn't stop it, and it remembers only what you heard. Real work goes to the chat's
  Claude as a message (code and diffs stay on screen), and anything that needs your OK is asked by voice: only a clear
  yes allows it. Listening and the voice run on this computer; only the words go to Claude. The first start asks to
  download about 700 MB, once.

## What's new in 1.3.0-beta.1

- **Fable in the model menu.** Claude's most capable model is first in Claude's list, and you can pick it as a chat's
  model or for parallel agents. Kural uses it only when you pick it yourself: Auto never chooses it, and neither does
  switching to another model near a usage limit.
- **The Projects bar is gone.** Kural is one project per window again, like VS Code: File > Open Folder, File > Open
  Recent, File > New Window. The Explorer has its own icon again, and the views the Projects bar had taken go back to
  it once. History (the clock on the chat's tab line) still has every chat from every workspace.
- **Building Kural yourself:** `./install.sh` uses VSCodium's download again (about a minute). `./install.sh --source`
  still builds VS Code from its source.

## What's new in 1.2.1-beta.6

- **Design Mode, like Cursor's.** The pen button in the browser bar, left of the inspect button (or **Cmd+Shift+D**,
  Ctrl+Shift+D on Windows and Linux): point at your app, click an element and say what to change, and **Return** sends it
  to the chat's AI at once, with the element's details, its React / Vue / Svelte component (file and line in a dev build)
  and a picture of it. **Shift+click** puts more elements in one note, **Arrow Up/Down** move to the parent or child, a
  **drag** boxes in an area, **Draw / Ellipse / Rectangle / Arrow** mark it up (**Cmd+Z** undoes), **double-click** text to
  edit it in place, **Edit CSS properties** changes values live; **Cmd+L** or **Option+click** puts it in the chat box
  instead, **Dictate** starts voice input there, **Batch** collects notes as numbered pins and **Send (n)** sends them
  together; **Esc** backs out a step at a time. While it's on, links and buttons on the page don't act; while the chat's
  AI is clicking in that tab, Design Mode steps aside.

## What's new in 1.2.1-beta.5

- **Skills anywhere in a message.** The "/" list now works after a space too, not only at the start; a skill picked
  mid-message is moved to the front when sent.
- **Auto is a switch.** The model menu has a search box and an Auto switch; the profile (Balance, Cost, Intelligence)
  shows only while Auto is on.
- **Chat titles are short summaries** made by the fastest model; failures keep the first words of your message.
- **Enhance prompt stays with its chat.** A result that arrives after you switched chats waits for the chat that asked,
  and the text being enhanced no longer comes along into the other chat's box.
- **History is safer.** A chat is no longer lost to a damaged or missing History card, and deleted chats stay deleted.
- **History under each project** in the Projects bar (folded; drag a chat to another project, Move to... and Fork to...).
- **Projects and the Explorer share one container**, Projects on top in every window; projects can be collapsed and reordered.
- **Linux:** opening a second project re-checks one-frame windows, and a window whose first paint never reports is shown after 5 s.
- **Ask's box lines up with Search's.**
- **Right-click a chat in Projects:** Rename, Fork to › and Move to › (a list of the open projects), Delete.
- **Clear all** on a project's History heading (asks first; open chats stay).
- **Drag a chat anywhere onto a project** (its name, chats or History) to move it.
- **No Explorer icon:** all of the Explorer's views are under Projects; Shift+Cmd+E goes there. Outline and Timeline start hidden.
- **Maximizing the chat keeps the side bar** (Projects stayed hidden until you un-maximized).
- **No "…" on the chat's tab line:** Get started, Check for updates and What's new are in Kural Settings.
- **Auto hides Intensity:** the Model Router picks it with the model.
- **Debug mode is gone.** Ask for a bug fix in Agent mode; a chat that was in Debug goes on in Agent.
- **Projects looks like the Explorer:** the same font and size (13 px, 22 px rows) whatever size the code editor uses.
- **Each project has its own color** in the Projects bar: its name and its folder (the same one every time), softer for a
  Recent one.
- **Dragging over Projects selects nothing** (it selected the names like text); the search and rename boxes still do.
- **Ctrl+K's box is small from the start.** It opened five lines tall and shrank to two only once you typed: VS Code told
  it that it was Kural's box a moment too late.
- **Fork to › and Move to › fit the side bar.** Point at one (or click it) and the open projects show right under it, in
  the menu itself (a list beside the menu was cut off at the side bar's edge).
- **History's Clear all** sits exactly where the count is, in the same size, without a box of its own.
- **A smaller send button in Ask** (16 px).
- **More room in the Plugins tab.** An installed plugin has three lines, like VS Code's Extensions: name and version, what
  it does, then where it is installed with its buttons; one you can add has two; a section's description is its tooltip,
  and "Connectors" fits in the tabs.
- **No purple Install button on every row.** In Plugins and in Extensions, Install is a download icon that shows when you
  point at the row (or select it); "Installing…" stays visible.
- **One window for all your projects when you build Kural yourself:** `./install.sh` now builds VS Code from its source
  with Kural's patches (one-frame windows: the old build from VSCodium's download opened a window per project, the cause of
  "several Kural windows" on the Mac), on a Mac and on Ubuntu x64. `./install.sh --quick` is the old, faster way.

## What's new in 1.2.1-beta.4

- **A calmer Projects bar.** Like ChatGPT's project list: each project is a folder with its chats under it, under the
  headings Pinned, Open and Recent, with no cards or letter tiles. At a chat's end a spinner (working), an orange dot
  (waiting for you) or a blue dot (new answer); a folded project shows them on its own row. Each project shows five
  chats, then "Show N more", and the search box opens from the title bar's search button.
- **Rename, delete and move chats in the Projects bar.** Right-click a chat for Rename (or F2: the title becomes a box),
  Move to... and Delete, instead of Cut, Copy and Paste. Drag a chat onto another open project to move it there: it
  keeps its messages and its place in History, and its next message goes on in a new conversation that's given the
  whole chat. Right-clicking a project offers Pin, Close and Remove from Recent. The project in
  this window is bold, and projects stay in name order: the one you switch to keeps its place instead of jumping to the
  top. Empty "New chat" chats aren't listed, and the left bar's icon is Codicons' folder library.
- **SSH addresses for plugin marketplaces.** Add a Marketplace (Claude and ChatGPT) takes an SSH Git address too, like
  `git@ssh.dev.azure.com:v3/org/project/repo`, for Azure DevOps or a company GitLab. It's cloned with your own SSH keys;
  if SSH refuses, Kural says so and names the command to try in a terminal.
- **Switching projects in one frame.** In a Kural built from VS Code's source, opening or switching to a project puts its
  window exactly over the current one (same place, same size, same full-screen), shows it once it has painted and hides
  the old one instead of closing it. Nothing reloads and nothing flashes, and the chats in the window you left keep
  running. Recent, pinned and new projects open this way without the "Open Here?" question. Closing the visible window
  shows the last hidden one; the Dock icon shows the last one; Cmd+` switches. The setting `kural.window.oneFrame` (on by
  default) turns it off. A window you can't see that needs to ask something (for example "Save changes?" when you quit,
  or "not responding") now comes to the front first, so quitting no longer looks stuck. Choosing **Open** after a Git
  clone (or after `git init`) opens a new window instead of replacing the project in this one. With native full screen
  on a Mac, switching still shows a Space change (turn off `window.nativeFullScreen` to avoid it). It is meant for
  Windows, Linux and the Mac: Show Next Window and Show Previous Window work on every system (Cmd+` on the Mac; on
  Windows and Linux Ctrl+Alt+. and Ctrl+Alt+,), and on Linux with Wayland, where a program can't set a window's
  place, the new window keeps the old one's size and state. Not in the releases yet: they are still built from the
  VSCodium download. Switching and closing were checked in a Mac build; the dialogs and Git's Open weren't tried in a
  running app yet.
- **Projects bar on Windows.** A folder is one project whatever the spelling (`C:\Code\App` and `c:\code\app`), and
  New empty project refuses names Windows can't use (`CON`, `a.`, `x:y`) on every system.
- **Kural can be built from VS Code's source.** On a Mac or Ubuntu (x64), `./install.sh --source` (or
  `KURAL_SOURCE=1 ./build-mac.sh` / `KURAL_SOURCE=1 ./make-deb.sh`)
  fetches the VS Code version VSCodium is built from, applies Kural's own patch files (`patches/kural/`), then
  VSCodium's, and compiles it (30 to 60 minutes). Readable patches instead of edits to packed code mean a VS Code update
  can't quietly switch a feature off. It is meant for Windows, Linux and the Mac: Windows builds from source on a Windows
  CI runner (`KURAL_SOURCE=1 ./build-win.sh`; the releases still use the VSCodium download until that has run). To try
  Linux from a Mac without a Linux computer, `scripts/linux-container/run.sh test|build|live|shell` runs the tests, the
  .deb build and a start check with the one-frame windows in an Ubuntu 22.04 Docker container. See the wiki page
  "Building from Source".
- **Projects.** A new first tab in the left bar lists every project with a Kural window (Pinned, Open, Recent) and each
  open chat under it: a spinner while it works, an orange dot while it waits for you, a purple dot when it finished and
  you haven't seen it. Click a project to bring its window forward or open it, a chat to show it there; the red × closes
  a project after asking, + opens a folder, clones a repository or makes a new empty project with Git. The icon and the
  status bar ("2 projects need a look") count finished and waiting chats in your other projects, and a chat finishing in
  another window shows a card in the window you're in. The Explorer with no folder open is empty now; Projects opens
  first in every window. Like the source build it is meant for Windows, Linux and the Mac; on Windows a project's
  path is the same project whatever its capitals.
- **Parallel agents, like Cursor's.** Turn on "Split big tasks" in the model menu (Agent or Auto mode, in a Git
  repository) and the model you picked plans the request and splits it into up to four independent tasks. You see the
  plan with a model for each agent (your default from the menu, for example Haiku), change any of them, and press Go
  ahead. The agents work at the same time, each in its own copy of the project (a git worktree), so they never edit
  your files directly. Kural merges their work, a conflict goes to the lead, and the result comes into your project
  through the normal checkpoint (Undo, Files changed, Restore code all work). The lead then runs your checks and gives
  one answer. A small request isn't split. Works with Claude, ChatGPT (Codex) and Gemini. Auto mode doesn't ask about
  the plan; Stop leaves your files as they were; Finish now stops the slow agents and goes on with the finished ones.
- **Fix with Kural.** The light bulb on an error or warning offers "Fix with Kural" (and "Fix all problems in this file
  with Kural" with two or more). After a command fails in the terminal, "Fix with Kural" shows in the status bar for 15
  seconds (also "Kural: Fix the Last Failed Command" and the terminal's right-click menu). The problem, with the code
  around it or the command with its last 8,000 characters of output, is added to your message; you press Send.
- **Rules.** Keep instructions for the AI in your project as `.kural/rules/*.md` (Kural also reads `.cursor/rules`):
  Always, Auto attached (by file patterns), Agent requested (by description) or Manual (@-mention). "Kural: New Rule"
  makes one; a change reaches a running chat with its next message.
- **Agent Review.** The checklist button in Source Control reviews your uncommitted changes: Quick with the fastest
  model, Deep (in the "..." menu) with the chat's model. Findings show as comments on the lines, with Fix in Chat and
  Dismiss. It only reads.
- **Debug mode.** A new mode in the chat's mode menu. The AI lists hypotheses, adds temporary logging that sends to a
  log server on your computer (127.0.0.1), asks you to reproduce the bug, reads the logs, fixes the cause and removes
  the logging. It asks before commands, like Agent.
- **The old agent team is gone.** Roles, the message board and the "Use 3 agents?" offer (switched off since 1.1) were
  replaced by parallel agents.
- **Diagrams in answers.** A Mermaid block in an answer (flowchart, sequence, class, state, ER, pie, Gantt…) is drawn as
  the diagram once it's complete, on your computer. **Code** shows its text, a click opens it full size.
- **Ctrl+K's box stays open, and it's small.** It opened under the selection and closed again at once: Kural took the
  box's own input for another file coming to the front. It now starts two lines tall (VS Code's minimum was five) and
  grows as you type.
- **Answered questions get out of the way.** Once you answer (or skip) a question card it becomes one line in the
  timeline, "You answered · …", in its place. It used to stay whole under the answer, every option still showing,
  while the AI went on working above it.
- **Add to Chat and Quick Edit pop up by themselves.** Select code and the two buttons show at the cursor with their
  keys ("Add to Chat ⌘L", "Quick Edit ⌘K"), no need to point at a label first.
- **Ctrl+K works again after you close its box.** Closing it (Esc, Cancel) left the keyboard nowhere, so the next
  Ctrl+K (Cmd+K) started one of VS Code's two-key shortcuts: "The key combination (⌘K, ⌘K) is not a command", and
  nothing opened. The keyboard now goes back to your code.
- **Quick Question and Send to Chat in Ctrl+K's box, like Cursor's.** Next to Edit (Enter), the box has **Quick
  Question** (Alt+Enter): the fastest model you have answers about the selected code right in the box; ask again, or
  press Enter to turn it into an edit that knows what you asked. **Send to Chat** (Ctrl/Cmd+L) puts the code and what
  you typed into the chat's message box.

## What's new in 1.2.1-beta.3

- **Shorter commit messages.** The sparkle button in Source Control writes at most 200 characters: a subject line, and a
  line or two more only when needed (#104).
- **Thinking uses the whole chat, then gets out of the way.** While the AI works, its thinking grows as tall as the
  chat; when it's done it folds to "Worked for 34 s · …" and the answer comes up under it (#104).
- **Clearer Kural Light.** The side bar and panels stand apart from the editor, borders are clearer, the selected row is
  light purple and secondary text is darker (#104).
- **Add to Chat and Edit right where you selected.** Select code and a small label appears right after the selection:
  Add to Chat (Ctrl/Cmd+L) · Edit (Ctrl/Cmd+K); point at it to click them. It never moves your code (#104).
- **Ctrl+K asks in the code.** The box for what to change opens right under the selection, not in the bar at the top
  of the window. Enter sends, Shift+Enter is a new line, Esc closes it.
- **See what the AI is working on in the Explorer.** A file it reads turns blue for a moment, a file it changes turns
  yellow until its answer ends, for every chat, as it happens.
- **Connectors moved beside Extensions and Plugins.** Extensions now has three tabs: Extensions | Plugins | Connectors.
  The Connectors tab follows the chat's AI (Claude or ChatGPT): add, sign in, turn off in Kural, remove.
- **Listen flows like one voice.** Every sentence the voice made came with about a second of silence around it, so the
  walkthrough stopped after each one. The silence is trimmed now, with a short natural pause instead, and short
  sentences of one part are spoken together.
- **Voice input's Done works on the first click.** The bar redrew five times a second while you talked and replaced the
  Done button under your mouse, so a click often got lost.
- **Suggest a commit message works with nothing staged.** It failed with "diff.trim is not a function" when you hadn't
  staged anything.
- **A tidier chat panel.** One + (on the tab line); Kural Settings and … (Get started, Check for updates, What's new)
  moved down there too. + has Add files and Link device only (Link ticket and Pick from a browser are gone; the
  browser's own inspect button adds elements).
- **A cleaner Kural Settings.** Only the AIs you use get a card; the others are under **Add agent**. Moods are called
  **Preferences**. **More** is short, and the log, crash reports and Remove Kural's data are under **Advanced**.
- **Terminal suggestions match from the start.** Typing `git push ori` no longer lists `./.dockerignore` because its
  letters o, r, i appear somewhere inside; the list shows only names that start with what you typed (#106).
- **Link ticket works again after other AIs answered.** An answer from ChatGPT, Gemini or a model on your computer made
  Kural think the Atlassian connector wasn't connected, and + → Link ticket then offered no search. Now the search always
  runs (through Claude), reconnects Atlassian once if it failed, and says what's wrong with Try again (#105).
- **Turn a connector off without removing it.** Extensions → Connectors: untick **On** and Kural's
  Claude or ChatGPT chats stop using it, in every project. Plugin connectors say which plugin they come with (#105).
- **Your own shortcuts.** Write a prompt once in Kural Settings → Shortcuts, give it a name like `pr-summary`, and type
  `/pr-summary` anywhere in a message ("hi! please do /pr-summary"): it goes in as a chip and the AI gets its text.
  Works with every AI (#107).
- **The status bar says Usage.** The chat's AI reads `Usage 20% · resets 3h 50m` instead of `Claude Session 20% · …`;
  hover to see which AI it is.

## What's new in 1.2.1-beta.2

- **Calmer answers, easier to read.** Real headings, the point first in a box, roomy text, and color only where it means
  something: callouts for a note, a tip, something important, something to watch out for and a risk; tables with their
  numbers lined up and passed / failed in green and red; numbered steps whose file is a chip that opens it. Kural asks
  every AI to write this way.
- **Follow the thinking.** The AI's thinking is a timeline between the steps it took (read, searched, edited, ran),
  in readable text. It scrolls after about 14 lines and never folds by itself while you watch. It says what you're
  reading: Claude's or ChatGPT's own summary, or the raw thinking of a model on your computer. Kural summarizes nothing
  itself.
- **Answer by clicking, then Send.** Options in a question card or at the end of an answer are buttons: pick one or
  several, your picks stay on the question, and Send answers (with a note from the box if you like).
  **Ask about this question** asks the AI first; it answers and asks again, changed if needed.
- **Claude chats start answering sooner when you have connectors.** Kural sent every connector's full list of tools
  (Figma, Atlassian, Notion…) with every message; now Claude loads a connector's tools only when it needs them. With
  three connectors the first request is half the size and the model starts 2-4 s sooner, and it uses less of your plan.

## What's new in 1.2.1-beta.1

- **Listen to an answer.** The speaker under a finished answer: Kural talks you through it like a friend explaining it,
  in a voice made on this computer, while the part it explains is highlighted. A short walkthrough, not the text read
  out, told with some enthusiasm; it starts at once. The player sits above the chat box with three lines of what's
  said: Pause, Rewind 5 s, the speed (0.5x to 2x, your choice becomes the default), Close. The first time, Kural asks to
  download the voice (about 430 MB, once). English only for now.

## What's new in 1.2.0

- **Talk to the chat.** The mic beside the wand (or **Ctrl+Alt+V**): click, talk, click again. Whisper writes down what
  you said on this computer, offline, and the quickest model you have tidies it up (no "um"s, repeats or false starts),
  keeping your words and every code and file name. It goes into the box for you to check and send; Undo puts back
  exactly what Whisper heard. The first time, Kural asks to download Whisper (about 60 MB, once). English only for now.
- **Enhance prompt.** The wand beside Send turns a rough request into a clear prompt: goal, constraints, expected
  output, success criteria, pointers to the files that matter and open questions, in your language. It only reads the
  project (never secrets, never commands), warns when a file it points to tries to give an AI orders, and sends nothing
  until you check it and press Send.
- **"/" lists your skills in the chat.** Type **/** at the start of a message for your skills and commands, the way
  Claude Code does (your plugins', your own and Claude Code's). Claude models, with your Claude Code setup on.
- **Choose where a Claude plugin goes.** With a project open, Install asks: **All My Projects**, **This Project
  (Shared)** or **This Project, Only Me**.
- **See what a plugin adds before you install it.** A plugin's page lists its skills, commands, agents, hooks and MCP
  servers and shows its README, also for plugins not installed yet (read from GitHub).
- **Fixed on Linux:** a second, gear-shaped icon no longer shows in the dock while Kural runs.

## What's new in 1.2.0-beta.2

- **Talk to the chat.** The mic beside the wand (or **Ctrl+Alt+V**): click, talk, click again. Whisper writes down what
  you said on this computer, offline, and the quickest model you have takes out the "um"s and "ahm"s, repeats and false
  starts and fixes the grammar, keeping your words and every code and file name. It goes into the box at the cursor for
  you to check and send; Undo puts back exactly what Whisper heard. The first time, Kural asks to download Whisper
  (about 60 MB, once). English only for now.

## What's new in 1.2.0-beta.1

- **Enhance prompt.** The wand beside Send turns a rough request into a clear prompt: goal, constraints, expected
  output, success criteria, pointers to the files that matter (checked to exist) and open questions, in your language.
  Claude Sonnet 5.5 does it (for ChatGPT and Gemini chats their equivalent model), reading the project only: never
  secrets, never commands, at most 20 looks and 150 seconds. If a file it points to tries to give an AI orders, the
  prompt says so with a warning. The line above the box says what it's doing; Stop ends it; Undo puts back what you
  wrote. Nothing is sent until you check it and press Send.
- **Choose where a Claude plugin goes.** With a project open, Install asks: **All My Projects**, **This Project
  (Shared)** (in the project's `.claude/settings.json`, so your teammates get it too) or **This Project, Only Me**
  (`.claude/settings.local.json`). Plugins installed for the project say so in the list, and can be turned off or
  removed there. Plugins other projects installed for themselves no longer show up in this one.
- **"/" lists your skills in the chat.** Type **/** at the start of a message to see your skills and commands, the way
  Claude Code does: your plugins' skills (Superpowers' `/superpowers:brainstorming`…), your own, and Claude Code's like
  `/code-review`. Type to filter; **Tab** or **Enter** puts it in. Claude models, with your Claude Code setup on.
- **See what a plugin adds before you install it.** A plugin's page lists each skill, command and agent with its
  description, the hooks it runs by itself and its MCP servers (with the program or address each one uses), and shows
  its README. For a plugin that isn't installed yet, Kural reads this from its GitHub repository.
- **Fixed on Linux:** a second, gear-shaped icon showed in the dock while Kural ran (VSCodium's own menu entry was
  left in the package); now Kural opens in its own icon.

## What's new in 1.1.0

Kural 1.1.0 is the first final version of **Kural Code Editor** (it was ClaudeX): VSCodium with an AI assistant built
in, now with four ways to get its AI.

- **Four AIs, one chat.** Claude (Claude Code with your Claude plan), **Google Gemini** (Google's Antigravity CLI with
  your Google account), **ChatGPT** (OpenAI's Codex CLI with your ChatGPT plan), or **your own model** on your computer
  through Ollama (offline, no account). **Get started** installs what's missing, helps you log in and tests each one.
- **Model Router (Auto).** Picks the model and intensity for each message (Balance, Cost or Intelligence), moves to
  another AI near a usage limit, and hands the whole conversation over when it switches.
- **A chat that works like a teammate.** Agent, Auto, Plan (then **Build it**) and Ask modes; tabs; History across
  workspaces; **Edit**, **Restore code** and **Fork from here**; messages you send while it works join the answer; a
  side chat for quick questions about an answer; moods (your own too); pictures, PDFs, Jira tickets and page elements as
  context; a notification when an answer is done or needs you.
- **Teams of agents.** A Project Manager with Researcher, Architect, Developers and Tester, or agents that discuss and
  agree, with their discussion in the answer.
- **Kural's browser with Design Mode.** Your app beside the code; pick an element (with a comment) and Kural finds and
  changes the code behind it. The AI can use the browser too (fill in a form, prepare a post), and **never publishes,
  posts or sends anything**: it stops at a draft for you. The browser keeps no cookies or logins between starts.
- **Learn mood with lesson pages.** Kural teaches you step by step, and on request shows a short slide deck with
  diagrams beside the chat; select or click any part of it to ask about it.
- **Devices over SSH.** A Raspberry Pi or board computer the chat can run commands on, asking first.
- **Tab Completion everywhere.** In the editor (local model or Claude), in the terminal (whole commands, also from plain
  words), and renames across files.
- **Extensions & Plugins.** The Extensions side bar has a **Plugins** tab beside VS Code's Extensions: the AI plugins
  (skills, commands, agents, hooks, MCP servers) of the AI your chat uses, to search, install, turn off and remove.
- **Search & Ask, inline edit (Ctrl+K), commit messages** in Source Control, the **AI Usage** panel and status bar,
  **Kural Settings** with connectors (MCP) and **profiles** for a personal and a work account.
- **Safe by default.** Agent mode asks before commands and before files outside your project; Ask and Plan change
  nothing; Gemini asks Kural through an approval gate; updates install only when signed by Kural's release key; Kural
  keeps your data private to you and **Kural: Remove Kural's Data...** removes it.
- **Built on VSCodium 1.140** with Electron 43, kept current by a weekly check.

The 1.1.0 test versions below have every detail.

**Since 1.1.0-rc.4**

- **Extensions & Plugins.** The Extensions side bar has two tabs, like Search & Ask: VS Code's **Extensions**, and
  **Plugins**: the AI plugins (skills, commands, agents, hooks, MCP servers, Superpowers for example) of the AI your chat
  uses. It follows the chat's model: Claude's plugins (Anthropic's plugin directory and your marketplaces), ChatGPT's
  (Codex: your marketplaces) or Gemini's (Antigravity: from a folder or a Git address). Search, install, turn off,
  remove, add marketplaces; a plugin's page says what it adds and how many tokens it adds to every chat. Installing
  always asks first and says where the plugin comes from: a plugin runs code as you. Chats pick up the change by
  themselves. "Kural: Show Plugins" opens it.
- **Lesson pages in Learn mood.** Ask a chat in Learn mood to "explain it on a webpage" and the AI builds a short slide
  deck (diagrams, small animations, very few words) and shows it in Kural's browser beside the chat; the Explorer and
  the terminal close so you get a big screen with just the chat and the lesson. The AI teaches it slide by slide in the
  chat. Select text or click a visual on the page and press **Add to chat** to ask about exactly that part; when the AI
  changes a slide, the page reloads by itself. Needs Agent or Auto mode.
- **ChatGPT (Codex) in Plan and Ask works with Codex plugins.** A connector that came from a Codex plugin made Codex
  refuse to start in Plan and Ask ("invalid transport"); Kural now turns such connectors off the way Codex accepts.

**Known issues**

- **Windows warns before installing** ("Windows protected your PC"): the installer isn't code-signed. Click **More
  info**, then **Run anyway**. Kural's own updates don't ask again.
- **macOS warns the first time you open Kural**: it isn't notarized by Apple. Open it once from System Settings →
  Privacy & Security → **Open Anyway**.
- **Gemini's approval gate** was checked with the real Antigravity on Ubuntu and macOS, not yet on Windows.
- **ChatGPT (Codex)** was tried with a logged-in account on macOS only, not yet on Ubuntu or Windows.

## What's new in 1.1.0-rc.4

- **Kural's browser keeps nothing.** No cookies, logins, site data or cache are saved on your computer any more: each
  time Kural starts the browser is fresh (a login lasts until that window closes), for your tabs and the AI's. What
  older versions saved is deleted once. On a Mac this also takes away the browser's need for the keychain ("Kural
  wants to use … Kural Safe Storage" after an update).
- **Your private folders ask first, in every mode.** On a Mac, an AI command in Auto mode could look through your home
  folder (one looking for a project ran `ls ~/*/*/`) and set off macOS's questions for Desktop, Documents, Downloads,
  Apple Music and Photos at once. Now a command, read or search that goes into those folders (also Pictures, Movies,
  iCloud Drive) or through your whole home folder gets a card first ("It looks in your Downloads folder…"), Auto too,
  with no "Allow all"; a file you attached and a project you opened there don't ask. The AI is also told to ask where
  your project is instead of looking around (the only thing that applies to ChatGPT's simple read-only commands, which
  it runs without asking Kural).
- **The AI uses the browser, and never publishes.** Ask the chat to do something on a website ("make a reel from
  `videos/run.mp4` on Instagram up to the caption", "fill in this form", "answer the quiz in the browser tab") and it
  works in Kural's browser beside the code, with your logins: it reads the page, clicks, types, chooses, uploads files,
  drags a slider or a trim handle, scrolls and takes pictures of the page, and each step shows in the answer (Claude and
  ChatGPT models; setting `kural.browser.aiControl`). Kural's rule: it **never publishes, posts, shares or sends
  anything**, in any mode, not even when you ask; it stops at a draft and you press Share yourself. Every click, Enter
  key and page question is checked first, in many languages, and on Instagram the publish request itself is stopped
  while the AI works in that tab. Agent mode asks once per site in a chat and before Submit, Pay, Delete or Discard;
  Plan and Ask only read pages; a file from outside the project asks before it's uploaded. (Instagram's website doesn't
  save drafts: there the reel waits in the tab for you.)
- **ChatGPT's own browser and computer use are off in Auto too, and Gemini's own browser asks before every action**:
  Kural can't see what they click, so it couldn't keep them from publishing. The AI uses Kural's browser instead.
- **No more "Kural wants to use ... Safe Storage" prompt at start on a Mac.** VS Code 1.140's dictation feature asked for a GitHub login
  every time Kural started, which woke the GitHub login extension and made the Mac ask for the keychain. Kural removes that call.
- **Linking a Jira ticket works with the "Atlassian MCP" connector.** Its tools are named `claude_ai_Atlassian_MCP`, which Kural did not recognise, so even the read-only lookups were refused ("Only reading from Jira is allowed here"). Reads from it (and Confluence/graph lookups) now run; creating or editing still asks.
- **The Terminal button also shows on code blocks without a language.** A block whose lines all look like terminal
  commands (git, npm, cd ...) gets Copy and **Terminal** (typed into the terminal, you press Enter) instead of Insert and Apply.

## What's new in 1.1.0-rc.3

- **Commit messages follow Conventional Commits and see every change.** With several folders open, the sparkle button
  writes the message for the repository you pressed it in (or asks which one), never another folder's. It refreshes
  Git first, so files the AI just wrote are seen, lists every changed file, and shows the start of new files.
- **Save plan.** A plan in Plan mode has a "Save plan" button: it writes the plan to `plans/plan-<date>.md` in the project and opens it.
- **Shell commands go to the terminal.** A bash/sh/zsh code block has a Terminal button (instead of Insert): it types the command into the terminal, and you press Enter.
- **The chat stays in the middle on a wide window**, and the tagline on the empty chat is no longer italic.
- **Dragging a chat tab into the editor area works.** It never did: the chat is a web page inside the editor, and
  Chromium doesn't let a drag that starts in such a page be dropped on the editor around it, so the drop was silently
  lost. Kural now sees where the drag ends: let go anywhere outside the panel and the chat opens beside the code.
- **Chats side by side in the panel, also full screen.** Maximize the Kural panel (or make it wider) and drag a tab
  onto the left or right side of the chat, or press the new **Split** button beside **+**: up to four chats side by
  side, each with its own box. Drag a chat's title to move it, onto another chat to show it there, or back onto the
  tabs; **×** puts it back among the tabs; drag the line between two to resize. In a narrow panel they stack, and
  the layout comes back after a restart.
- **Dropping a tab back onto the chat no longer attaches it** (it used to add a `kural-chat:` "file" to your message).

## What's new in 1.1.0-rc.2

- **Built on VSCodium 1.140** (VS Code 1.140) with **Electron 43.7.11**: the newest editor, Chromium and V8 security
  fixes. Kural now keeps up by itself: a weekly job prepares each new VSCodium and Electron release, builds it and checks
  that all of Kural's changes to the editor still apply.
- **"Allow all" covers only what you allowed.** Ticking it on a card now covers that kind of card for the rest of the
  chat: commands, web searches and pages, or one connector's tools. Before, a tick on a web search card also let
  commands run and files outside your project change without asking. Files outside the project are always yes or no.
- **Ask and Plan change nothing, connectors included.** A connector tool that changes something (a pull request, a
  Notion page, a Jira issue) is refused in Ask and Plan, also after "Allow all". Lookups still work (they ask first).
- **ChatGPT (Codex) in Ask and Plan** starts without your connectors and its ChatGPT apps, and in every mode but Auto
  without its browser and computer use: Codex doesn't ask Kural before those.
- **Terminal commit messages run nothing.** A commit message suggested by the plain-words Tab is put in single quotes,
  so `$(…)`, backticks or `$HOME` in it stay text when you press Enter.
- **Kural's older files are private too.** Checkpoints, crash reports and session files written by older versions are
  made readable only by you (once, at the first start of a new version).
- **The old fallback browser is gone.** Kural always uses the editor's own browser; without it a page opens in your
  web browser.
- The Mac build makes its icon with macOS's own tools and installs no Python package.
- **Updates follow what you have.** A final version (1.1.0) is offered final versions only; a test version (alpha,
  beta, rc) also newer test versions and the final. The new setting `kural.updates.testVersions` offers test versions
  to anyone.
- **Kural: Remove Kural's Data...** (also in Kural Settings → More), for uninstalling or a clean start: takes Kural's
  key off your devices, its approval gate out of Gemini's settings, removes the connectors whose key Kural keeps, logs
  your other profiles out, then closes Kural and deletes everything it keeps. The wiki has a new **Uninstall** page.
- **Windows uninstaller:** a **Your Kural data** box (off by default) deletes your settings and chats too; it says so
  when Kural is still running instead of leaving half the files behind. The setup checks that too.
- **Kural's new release key.** This version trusts a second signing key, kept only where release builds can use it;
  releases after 1.1.0 are signed with it.

**Test before 1.1.0** (this version exists to check these on real machines): updating from rc.1 in the app, Kural:
Remove Kural's Data and uninstalling, terminal Tab's plain words and the browser's element picker on VSCodium 1.140.

## What's new in 1.1.0-rc.1

- **Gemini needs Antigravity 1.3.4 or newer.** Kural's approval gate works only from that version; an older one never
  asked it, so its first change could run before Kural noticed. Kural no longer starts an older one: Get started and
  the chat say to run `agy update`.
- **An older Antigravity is updated, not "not found".** Get started's "Install for me" ran Google's installer, which
  leaves an existing agy as it is, and then said Kural "can't find the agy program". Now Get started shows the version
  it found (for example 1.2.16) and **Update for me** runs `agy update`.
- **Gemini's login link works.** Get started opened Google's sign-in page with the link cut short ("Required parameter
  is missing: response_type"): Kural read it off Antigravity's screen while it was still being written. Now it uses the
  link Antigravity hands to the browser, or the screen's once it's complete.
- **Kural Settings: no usage on an AI you logged out of.** A card that says "Not set up" or "Not logged in" no longer
  shows the old account's numbers and "Usage updated just now". The AI Usage panel keeps the history.
- **New profile with an older Claude Code: one click to update it.** The message that Claude Code is older than
  2.1.296 now has an **Update Claude Code** button; after the update, making the profile goes on. If the update can't
  finish (Homebrew, npm), **Update in a Terminal** runs it there.
- **"Did you know?" is gone.** The tips under "Thinking…" while an answer is worked on, and their setting
  `kural.chat.didYouKnow`, were removed.
- **Windows: edits inside the project no longer ask every time** in Agent mode when the project is under a folder
  with a short name (Windows' temp folder for a long user name, "C:\Users\ADITHY~1\…"). And the folder of everyone's
  home folders (C:\Users) is now kept out of the AI's folder walks, as /Users and /home already were.
- Get started no longer says Gemini "can't ask before a command": it asks Kural before each change.
- **Auto mode is unrestricted.** It asks about nothing: not dangerous commands (`sudo`, deleting outside the project,
  a forced push to main), not files outside the project, not Gemini's unknown tools (only a change to Gemini's own
  approval gate still asks). So you still know what happened, the AI ends each Auto answer with a **What I did** list
  of the commands it ran and the files it changed. Agent mode asks as before.
- **No more "experimental" labels.** Searching the public MCP directory for connectors, installing Ollama from the Tab
  Completion panel, profiles on a Mac and picking a page element in Kural's browser are ordinary features now.
- **Welcome page shows the version** under "Kural Code Editor" (or "Unreleased version · branch (commit)" for a build
  from the code).
- **Smaller changes:** the chat's open tab has its purple line at the bottom, like an editor tab; Search & Ask's box says
  "Ask & Search" and the example is gone; the explanation of Moods in Kural Settings is behind an info icon; the bug
  form tells you to use **Kural: Show Log** (the Output tab is hidden in Kural).
- Builds: the tests also run on macOS and Windows, and every build checks that Kural's own extension finished starting
  (not only that a window opened).

**Known issues**

- **Windows warns before installing** ("Windows protected your PC"): the installer isn't code-signed (a certificate
  costs money every year). Click **More info**, then **Run anyway**. Kural's own updates don't ask again.
- **macOS warns the first time you open Kural**: it isn't notarized by Apple. Open it once from System Settings →
  Privacy & Security → **Open Anyway**.
- **Gemini's approval gate** was checked with the real Antigravity on Ubuntu and macOS, not yet on Windows.
- **ChatGPT (Codex)** was tried with a logged-in account on macOS only, not yet on Ubuntu or Windows.

## What's new in 1.1.0-alpha.9

- **Safer by default** (from a security review):
  - "Allow all" ends when you change the mode or model, or the chat is handed to another AI; "Build it" uses Agent.
  - More commands ask even in Auto (piped `python`/`node`, `find -delete`, hidden `sudo`, deleting `main`, PowerShell),
    and more files that run code later ask before they're written (`CLAUDE.md`, `.mcp.json`, `.npmrc`, build files).
  - Only Atlassian's own read tools run without asking in a Jira chat.
  - Claude and Gemini ask before searching the web or opening a page (Allow all covers the rest of the chat), except in
    Auto: a web address can carry your project's data away.
  - Import settings skips risky settings and shortcuts and asks before installing extensions; export leaves out keys.
  - A project's settings can no longer turn on Auto, automatic updates or Tab's learning.
  - Terminal Tab reads git only inside your project, without running the repository's own programs.
  - Kural's chats, crash reports and session files are private to you on Mac and Linux.
  - Kural installs Ollama only when the download is properly signed (Mac and Windows); on Linux Ollama's installer comes
    only from Ollama and goes straight to the password window, never through a file.
  - A connector's token is kept in a private file (Mac, Linux), never on a command line or in Claude's own settings.
  - Ubuntu updates are checked once more by the administrator step itself before installing.
  - The list of what's inside Kural (SBOM) now includes every native file and Electron's Chromium and Node versions.
  - The Windows installer and uninstaller only ever delete Kural's own folder.
  - Updates have time and size limits; offline, it says "no connection".
- **Fixes:** Tamil and other non-English text no longer gets garbled in search, devices and setup checks; Stop really
  ends stubborn commands; Ctrl+K no longer pastes chatter; Get started no longer says "All set" after a failed test;
  Claude's temporary files are cleaned up; big chats save and big files diff without freezing.
- **Gemini asks before it acts.** Kural adds an approval gate to Google Antigravity's own hooks (an entry "kural-gate" in
  `~/.gemini/config/hooks.json`; your own entries stay). Gemini then waits for Kural before each tool call: the
  same cards and rules as Claude, also in Auto for risky commands. Your own `agy` in a terminal isn't affected. Checked
  with the real Antigravity (agy 1.3.4).
- **Side chat.** Select text in an answer and press **Ask** to ask a quick question about it right under the answer. A
  fast model answers (Haiku, or the lightest Gemini model, or your own). It stays out of the conversation and is
  saved with the answer; **Add to chat** brings a useful side answer into your message.
- **A settings page per AI.** Kural Settings is a short overview; **Settings** on an AI's card (or the gear in the model
  menu) opens that AI's page: its connectors and when to switch away from it near a limit.
- **Add connectors without commands.** **Add connector** opens a searchable list (Notion, Linear, GitHub, Playwright and
  more, plus the official MCP directory). Pick one, fill in a token or folder only if asked. **Sign in** for the ones
  that need your account.
- **What Kural learns.** Kural Settings has on/off switches for Tab Completion's learning and Auto's model learning, and
  "Delete what it learned" for each (new setting `kural.modelRouter.learn`).
- **Softer workspace colors.** Deep, muted shades with a dark theme and pastels with a light one.
- The "Use 3 agents?" card is tidy in a narrow chat panel.
- **Profiles.** Make a personal and a work profile (or more), each with its own Claude and ChatGPT accounts, and switch
  between them with one click in the status bar. Each profile shares chats and history with your main profile, or keeps
  its own: you choose.
- **A cleaner model menu.** A gear beside each AI's name opens its settings (Auto: the Model Router). AIs you haven't
  set up, Claude Code's setup and "Find & download models" are no longer in the menu; "On this computer" shows once you
  have a model that can chat. The chat box just says "Ask Kural something", in a lighter color.
- **Connectors in Kural Settings.** The Claude and ChatGPT (Codex) cards list their connectors with each one's status,
  and you can add one (a command or a web address) or remove one. Claude's card also has "Use my Claude Code setup" and
  Reload. Gemini can't take connectors in Kural yet.
- **Switch points for Session and Weekly, per AI.** Kural Settings → AI Usage → "Switch AI near a limit" turns it on;
  each AI's card says when to move the chat elsewhere: "the Session limit is 70 % used, or a Weekly limit is 70 %
  used" (Gemini: Weekly only). The old single number is the default for both.
- **AI Usage shows Session and Weekly first.** Every limit is always visible; only the tokens are folded under "Tokens".
- **Find & download models** moved to Kural Settings → Your own model (also "Kural: Find and Download Models").
- **Auto mode offers more agents for a big task.** "This looks like a big task. Use 3 agents?" above the box; no answer
  in 15 seconds goes on with one agent.
- **Haiku builds agreed plans.** In Auto (Balance and Cost), "Build it" goes to a light model such as Haiku; a step
  that keeps failing moves up again. In a Claude team, the developers start on Haiku and the Tester keeps your model.
- **Workspace Color.** Right-click the activity bar → "Workspace Color..." (or "Kural: Workspace Color..."): each
  workspace keeps its own activity bar color, saved in its settings.
- **Fixed: no notification when a task finished, on the Mac.** macOS silently dropped Kural's own notifications (each
  install is re-signed, so macOS sees a new app). Kural now uses the Mac's own notification command first (it shows as
  Script Editor). New command "Kural: Test Notification"; Kural's log says why a notification was or wasn't sent.
- **Fixed: a Mac update or install could leave Kural unable to start** ("Library not loaded: Electron Framework"). The
  new app is now copied next to the old one and checked (Electron Framework, the four helper apps) before anything is
  replaced; the old app stays until the new one is in place and checked.
- **Tests no longer need Kural at a fixed place.** Tests that read the built workbench find it in the build folder or
  through `KURAL_WORKBENCH`, and skip when there is none.

## What's new in 1.1.0-alpha.8

- **Add text from the chat to your message.** Select part of an answer (or of a message you sent) and click **Add to
  chat** beside it: it goes into your message as a quote, and the AI gets the whole selected text with your message.
- **Ctrl+L (Cmd+L) shows and hides the chat.** Press it again to hide the chat. With code selected in the editor it still
  adds that code to your message, also while the chat is open.
- **Remove the moods you don't use.** Kural Settings → Moods: the **×** on a built-in mood (Default, Explorer, Critic,
  Learn) takes it out of the chat's menu; **Restore** brings it back. A new chat starts with the first mood left.
- **Fixed: "Add your own mood…" was in the code font.** It shared a style name with the "+12" line counts in Files
  changed, so it took their monospace font; it now uses the same font as the other moods.
- **Welcome comes back when you close the last editor tab.** An empty editor area now shows the Welcome page (New File,
  Open Folder, recent projects…). Closing Welcome itself leaves it closed. Setting `kural.welcomeWhenEmpty` turns it off.
- **Your Mac stays awake while a chat works.** A long answer or an agent team is no longer paused because the Mac went
  to sleep. The screen can still turn off, and closing the lid still sleeps it. Setting `kural.chat.keepAwake` turns it
  off.
- **No log button in the Kural panel's title bar.** Kural's log is in Kural Settings, or **Kural: Show Log**.

## What's new in 1.1.0-alpha.7

- **What's new after an update.** After Kural updates (Check for Updates, or a new version you installed yourself), the
  first start opens **What's New in Kural**: these notes for every version since the one you had. Open it again any time
  with **Kural: What's New**.
- **Signed releases.** Every release has a checksum list signed with Kural's release key; updates install only files
  that match it. Releases without it are no longer installed automatically (install the next one by hand once).
  "Kural: Verify this installation..." checks the version you run. Releases also carry build provenance and an SBOM.
- **Files that run code later ask first.** Even inside your project, writing a git hook, `.vscode/tasks.json`,
  `package.json`, `.env`, a Makefile, a Dockerfile, a workflow or a shell profile shows a card in Agent mode. Writing to
  the temp folder asks too.
- **Dangerous commands ask even in Auto.** `sudo`, deleting outside the project, `curl | sh`, a forced push to main,
  `git reset --hard` and more still ask; the first switch to Auto says so.
- **Tab Completion learns only if you turn it on** (Settings: Tab Completion: Learn From Activity), with a stronger
  filter for passwords and keys. Data from earlier versions: Kural offers to delete it.
- **The fallback browser opens local pages only** unless `kural.browser.allowRemoteSites` is on.
- **Security policy.** Report vulnerabilities privately: see SECURITY.md.

- **Choose the files you attach.** Removed automatic current-file attachments and suggested file chips from the chat box.
- **Set your usage threshold.** Kural Settings → AI Usage has optional automatic service switching and an editable
  percentage (70% initially). It preserves the same chat, recorded context and completed work, and continues a paused
  request on another available service after active work finishes. Works with manual models and Auto.
- **Context meter shortcut.** Click it for AI Usage; hover for tokens consumed and tokens in context / context capacity.
- **Tab Completion toggles with one click.** The status bar stays icon-only in every state; its hover links to settings.
- **Smaller AI Usage panel.** One summary per AI; other limits and token history expand under Details.
- **Multiple agents for ChatGPT and Gemini.** Kural manages project teams and discussions through separate Codex or
  Antigravity sessions, with roles, plan approval, shared reports, agent cards, Stop and a final summary.

- **No more VSCodium on the Welcome page.** It listed VSCodium's own **Get started with VSCodium** walkthrough and
  **VSCodium Announcements** (news about the VSCodium project, fetched from VSCodium's GitHub every time Welcome opened).
  Both are gone, and nothing is fetched from VSCodium any more; **Get started with Kural** is the first walkthrough.
  About a hundred of the editor's own texts that said VSCodium (menus, settings, "Please restart VSCodium…") say Kural,
  and **Help → Report Issue** and **View License** open Kural's GitHub instead of VSCodium's.
- **Send while it works.** Pressing Enter while an answer runs used to stop it. Now your message is queued (shown above
  the box) and the AI takes it in at its next step, after the command or edit it's doing, inside the same answer
  ("You added this while it worked", with what it did after that below it). If the answer ends first, your message is
  answered right after as your next one. Claude, ChatGPT (Codex) and models on your computer add it to the running
  answer; Google Gemini answers it next. **Stop** (or Esc) still stops the answer, and a queued message it hasn't read
  goes back into the box.
- **No more "All the agents you started have reported back…".** Kural took a long command (Claude Code reports it as a
  background task) for an agent and sent its team message a few seconds after the answer, so the AI answered once more
  about agents that never existed. Only real agents count now.
- **File links find the file.** A file named in an answer (`devices.test.js`, or a link to it) opens the project's file
  even when the answer gives only its name or a path from inside another folder; several with that name: you pick one.
  Before, Kural said it couldn't find it.
- **Ask uses the fastest model.** Search & Ask's Ask always uses the fastest model you have: Claude's Haiku, or the
  lightest Gemini or Codex model (your own model only when there's no cloud AI), whatever the chat uses.
- **An empty box shows no results.** Emptying the Search box clears the results at once (also with search-as-you-type
  off), and emptying Ask's question clears the old answer.
- **Model Router: a slider.** What reads your requests is now a slider from **Faster** to **Quality** with four steps
  (Native, MiniLM, Granite, Qwen3) instead of four names; the panel names the step and offers **Download** when needed.
- **The mode menu without radio buttons.** Agent / Auto / Plan / Ask: the mode you're in is the highlighted row.
- **Windows: "Windows protected your PC".** The install steps now say exactly what to click (the small **More info**
  link, then **Run anyway**) and why: the installer isn't code-signed yet. The Windows build is ready to be signed: as
  soon as a code signing certificate is added to the repository's secrets, Kural.exe, the installer and its
  uninstaller are signed (`scripts/sign-win.sh`, with jsign; every build checks the signing step with a throwaway
  certificate). See [docs/windows-signing.md](docs/windows-signing.md).
- **Fork a chat.** Hover any message in an idle chat: **Fork from here** opens a new chat with the conversation through
  that message (with its attached context and tool results), the same model, mode and other choices. The original chat
  stays available; when later answers changed files, Kural asks whether to restore those files too.
- **Welcome.** Kural opens VS Code's Welcome page (Start, Recent, Walkthroughs) with a **Get started with Kural**
  walkthrough: set up your AI, open a project, make your first change, pick a theme (**Kural: Welcome**).
- **The terminal's "Show suggestions" hint is hidden** by default; suggestions still work.
- **Notifications.** When an answer is done or needs you (a command or file to allow, a question, a plan to build, an
  error), Kural shows a system notification while you're not looking at that chat; click it to get there. Setting
  `kural.notifications`: when you're away (default), always, or off. On a Mac, macOS asks once whether Kural may send
  notifications (to change it later: System Settings > Notifications > Kural).
- **Did you know?** While the AI works, a short Kural tip or programming fact, with **Know more** to read further
  (setting `kural.chat.didYouKnow`).
- **Your own moods.** Next to Default, Explorer, Critic and Learn, add your own: **Add your own mood…** in the model
  menu, or Kural Settings → **Moods**, with tips on what works best and three examples to start from.
- **Fork from here asks about the code.** When answers after that message changed files, it asks whether the code goes
  back to how it was at that message too, like editing a message does.
- **"Files changed" shows only your project's files**, not notes the AI writes elsewhere (in /tmp or ~/.claude).
- **"Session" instead of "5h".** The 5-hour limit is called the Session everywhere. The status bar shows only the
  Session limit; hover for every limit of every AI. Weekly numbers stay in the hover even near their limit.
- **Your Claude Code setup sits next to Claude** in the model menu, without its own heading.
- **Auto leaves an AI that's near its limit.** From 80 % of a Session or Weekly limit, Auto picks another AI you have
  (Claude → ChatGPT first), also in long chats. When an answer hits a limit, Auto carries the same request on with
  another AI.
- **Switching AI keeps the whole conversation.** Switching the AI, the model or the account in the middle of a chat
  hands the conversation over with the plan, the to-do list, the changed files, answered questions and attachments,
  including pictures sent while it answered. A long chat gets an overview that fits the next model and a complete local
  record it can read to recover the details.
- **Mood and mode changes reach Claude mid-chat.** Claude ignored a new mood, mode or team after a chat's first
  message; now it applies from the next message.
- **Fixed: Kural Settings showed every usage bar as full.**
- **Tab Completion during local chat answers.** When Ollama is busy answering a chat, Claude helps with suggestions
  if it's set up, and the slower request stops. The first-chat freeze while checking Claude Code's options is fixed.
- **Renaming across files.** After you change a name, Kural offers to review or update its remaining uses in the
  project. **Review** opens Search & Ask with the old and new names; **Change all** is undoable.
- **Lower idle memory use.** Helpers start when needed and stop after idle minutes; idle chats off screen release
  their program while preserving the conversation. Running background commands keep their program. The measured test
  copy dropped from 1,268 MB to 1,078 MB at idle; the benchmark and longer-term plan are in
  [the memory report](docs/benchmarks/memory-2026-10-08.md).
- **A simpler window.** Tab Completion and Model Router have icons in the status bar; Tab's icon is crossed out when
  off. The router panel no longer has **Picks from** or **Last choice**. Run and Debug, Debug Console and Ports are
  hidden by default; `kural.showDebugViews` brings them back.
- **Updated README demonstrations.** Refreshed the chat, Tab Completion, inline edit, History, setup, Tab panel and
  terminal recordings, and added a recording of the rename offer.

## What's new in 1.1.0-alpha.6

- **Model Router like Cursor's Auto.** Pick **Auto → Balance**, **Cost** or **Intelligence** in the chat's model menu (the
  only place for it), and Auto picks the intensity too. The profile and the size of the task decide together: a quick
  question goes to a light model even under Intelligence, and complex work gets the most capable model even under Cost.
  Auto always picks from every cloud model of your Claude, Google Gemini and ChatGPT (Codex), and switches between those
  AIs with the conversation handed over; models on this computer are only picked by you, and there's no list of models
  to choose from. It leans away from an AI past half its usage limit and skips one at 98 %, keeps a long chat on its AI
  on close calls, reads what you attached (files, error output, a picked element), and learns from what you do after its
  answers (**Kural: Forget What Model Router Learned**). When a conversation is too big to hand over, it stays with the
  current AI instead of refusing. Hover over the model on an answer to see why it was chosen.
- **Auto reads requests much better.** Kural's own word classifier (trained on 270 labelled requests) replaces the
  keyword rules: 74 % of task sizes right instead of 53 %, with no download. Helper models through Ollama get more right:
  MiniLM 82 %, Granite 87 % (63 MB), Qwen3 Embedding 90 % (640 MB), all under 50 ms. Choose one in the Model Router panel
  (its info button explains each) and click **Download**. Small language models were measured too and were slower than
  the 200 ms budget.
- **The web in every mode.** Claude can now search the web and read pages in Plan and Ask too (before: only Agent and
  Auto), without asking. ChatGPT (Codex) uses live web search instead of its cached copy of the web; the commands it
  runs still have no internet. Google Gemini already searched the web with its own tools.
- **One dropdown for how the AI worked.** Its thoughts, reads, searches, commands and edits are one line above the
  answer ("Worked for 34 s · 2 thoughts, 3 reads, 1 command"; while it works, what it's doing now). Click it for every
  step. Permission cards, questions, agents and pictures stay in sight.
- **Edit an earlier message.** Hover a message you sent: **Edit** puts it back in the box; send it and it replaces that
  message and everything after it. If later answers changed files, Kural asks whether the code goes back too.
- **Restore code to any earlier message** (like Cursor's checkpoints): hover a message, **Restore code**, and every file
  the AI changed after it is put back. Kural keeps a checkpoint of each file before the AI changes it for 30 days, so
  this (and Undo) also works after a restart and after **Keep**.
- **Tokens and the context window.** A ring next to the send button shows how full the conversation's context window
  is; hover it for this chat's tokens read (and from the cache) and written. The AI Usage panel shows each AI's tokens
  per day: today, the last 7 and 30 days.
- **Move a dragged-out chat back to the Kural panel:** a button in its editor's title bar (and its tab's right-click
  menu).
- **Commit messages in Source Control.** The sparkle button in the commit message box writes one from your staged
  changes (or all changes), in the style of your recent commits.
- **Export and import your settings** (Kural Settings → Export settings / Import settings): Kural's settings, your
  editor settings, keyboard shortcuts, the list of extensions, the chat's defaults and your devices (never passwords or
  keys), in one file. On import you choose which parts.
- **Crash reports.** When Kural closed unexpectedly, the next start says so once and saves a report on your computer
  (macOS's crash report, VS Code's logs, the window that ended): **Show report** or **Report a bug** (copies it and opens
  the form). **Kural: Show Crash Reports** lists them. Nothing is sent unless you send it.
- **Fixed: after Check for Updates, Kural didn't start again or said it "quit unexpectedly".** The new version replaced
  the app while parts of the old one were still closing. The update now waits until every part of Kural has quit,
  swaps the app in one step (the old one comes back if that fails), writes `update.log`, and tells you at the next
  start if something went wrong. `./install.sh` waits for Kural to close instead of forcing it.
- **No coloured dot** next to Agent, Auto, Plan and Ask, and **no "Now connected" pop-ups** when Claude Code's setup
  changes.

## What's new in 1.1.0-alpha.5

- **A browser inside Kural, with Design Mode like Cursor.** Real web pages in a tab: your app on localhost or any
  website. **Every web link in a chat answer opens there** (not in your outside browser). Click the browser bar's inspect
  button (Cmd/Ctrl+Shift+C), click an element on the page, and it's added to your message with its HTML, size, computed
  CSS and a picture; **Comment on Elements** adds what you want changed ("make this bigger") as the start of your
  message. Kural finds the code behind the element and changes it; reload to see it. The dropdown also adds screenshots
  and the console logs. **+ → Pick from a browser** opens it for you.
- **Links to files in answers open them** (at the line), and a web link opens in Kural's browser tab. Before, only
  web links and `file:12` code were clickable; a link like `[install.sh](install.sh)` was plain text.
- **Click a picture in the chat** to see it full size in its own tab.
- **Terminal: plain words that end in a word work.** "i want to delete the file install.sh" now suggests
  `rm install.sh`, first in the list, so Tab takes it. VS Code only asked Kural at a space, so the whole sentence was
  never asked about; and Kural's suggestion sat under VS Code's own file matches.
- **The status bar shows whose account it is:** the name on the account the chat's AI uses (e.g. "Peasant Adithya")
  instead of the plan ("Team"). Kural Settings shows the name and email on each card.
- **A chat dragged into the editor area shows only that chat.** It used to show every chat's tab (so "New chat"
  appeared twice, and your other chats were there too); now its editor tab is its tab, and the side panel stops
  listing it until you close it.
- **Kural Settings, rearranged:** the version and Check for updates are in the header; your AIs come first, two
  cards to a row; the rest is a compact grid. Nothing wraps oddly in a narrow tab.
- **New tagline** on the chat's home screen: "A weapon, a voice for your ideas."
- **Search & Ask, one side bar with two tabs.** **Search** (Ctrl+Shift+F) finds and replaces in your files with
  everything VS Code's own Search had: Match Case, Whole Word, Regular Expression, Preserve Case, files to include and
  exclude, open editors only, results as you type, history, tree or list, Replace Preview, Replace All, dismiss,
  right-click Copy, F4 for the next result. **Ask** is the same as before. VS Code's own Search icon is gone.
- **Kural Settings.** The person icon in the status bar opens a tab instead of a long pop-up list: a card each for
  Claude, Google Gemini, ChatGPT (Codex) and your own model (who's logged in, plan, usage, switch account, log out), and
  Kural's version, updates and links.
- **No Output tab.** VS Code's Output tab at the bottom is gone; Kural's log opens with **Kural: Show Log** (or Kural
  Settings → Kural's log).
- **Ask's example** is now a general one ("where are the user's settings saved?").
- **Fixed:** Shift+Enter in the chat made a new line below the box's edge without scrolling to it.
- **Split a chat by dragging its tab.** Drag a chat tab out of the Kural panel into the editor area: it opens there,
  split like VS Code's editors (beside, above or below), and comes back after a restart. The split button is gone.
- **A tidier Kural panel title bar:** the Claude Code button and Check for Updates are gone from it (Claude Code:
  Ctrl+Esc; updates: Kural Settings, Help menu).
- **Fixed: icons off centre.** The round send buttons (chat, Ask) kept the browser's own button padding, which left too
  little room for the arrow, so it sat a few pixels right of the middle; Get started's check marks sat a little low.
- **Tab Completion: Set up installs Ollama for you.** Without Ollama, the Tab panel's Set up used to open ollama.com
  in the browser. Now one click does everything: Kural downloads Ollama (with a percent), installs it (with a percent),
  starts it, then downloads the model. Get started's and the chat's "Install Ollama" do the same, with a notification.
  On Ubuntu the system asks for your password (Ollama installs for the whole computer).

## What's new in 1.1.0-alpha.4

- **Tab Completion uses a model on your computer only after you chose one.** A model left over from an earlier install
  showed as "ready" although you never set it up. The panel now says "Not set up" with a **Set up** button until you
  pick it (or set up your own model in Get started).
- **Built from the code? Kural says so.** A Kural built with `./install.sh` shows "Unreleased version · main (commit)"
  instead of the release number, in the chat and the Account menu, so you know you're not on a release.
- **Fixed: logging in to Google Gemini on a Mac closed at once.** The login screen ran through a helper that quits on
  a Mac when it isn't started from a terminal. It now runs in a normal terminal: Antigravity opens Google's login page
  (or Kural does), and if Google shows a code, Kural asks for it in a pop-up and types it in. If the screen closes by
  itself, Kural says what it showed.
- **Fixed: Gemini logged out showed "Kural can't tell whether Gemini is logged in" and a failed test.** Antigravity
  says "authentication failed or timed out" when it isn't logged in; Kural now reads that as "not logged in" and shows
  the Log in step.
- **Fixed: logging out of Google Gemini didn't stick.** Antigravity keeps its Google login in your keychain, and a new
  Antigravity signed in with it by itself, even after logging out or reinstalling. **Log out** in the Account menu now
  removes that saved login too.
- **Fixed: after installing Claude Code, the Log in step got stuck.** It said "Finish logging in in your browser" but
  no login had started, and its Log in button was hidden. Now the Log in button shows once Claude Code is installed.
- **Kural asks before going outside your project, and never looks through your private folders.** On a Mac, an app
  that opens Desktop, Documents, Downloads, Music or Photos makes macOS ask "Kural would like to access…". Kural now
  stays inside your project: the AI reads and changes files there without asking, and anywhere else it asks you first
  (a "Read this file?" or "Change this file?" card; files you attach are fine). Kural never searches through those
  folders on its own (not when your home folder is open, not in the terminal's suggestions, not with no folder open).
- **Safer in folders you haven't trusted.** A downloaded project can't change which programs Kural runs or switch it
  to Auto, and its own Claude Code setup (hooks, MCP servers) isn't loaded until you trust the folder.
- **Other security fixes.** Updates are only installed from Kural's GitHub releases and checked against GitHub's
  checksum. A terminal suggestion that hides a key press is thrown away. Pasted pictures and Kural's short-lived files
  sit in a folder only you can open. A device's username can't sneak in an SSH option.
- **Themes like VS Code.** Kural Dark and Kural Light now look like VS Code's own: code in many colors (keywords,
  strings, functions, types each their own), easy to read. Purple, Kural's color, marks only buttons, the active tab,
  focus and links. Code in chat answers is colored the same way.
- **Gemini's thinking level is the intensity.** The model menu shows each Gemini model once (no more "(Low)",
  "(Medium)", "(High)" copies); Low, Medium, High and Max in the menu pick the level.
- **AI Usage panel.** At the bottom, next to Terminal: each limit in words, "5-hour limit 50% used, resets in 42 min",
  "Weekly limit 25% used, resets in 3 days 4 h", with a bar, for Claude, Gemini and Codex. The status bar shows the
  chat's AI the same way ("Claude 5h 50% · resets 42m | Weekly 25% · resets 3d 4h"); click it for the panel.

- **Google Gemini, with your Google account.** Kural runs Google's Gemini models through Google's **Antigravity CLI**,
  with your Google account (free, AI Pro or Ultra). Google stopped personal accounts in its older Gemini CLI on 26 Sept
  2026, so Kural uses Antigravity and calls it Google Gemini (Gemini CLI isn't offered any more). Get started installs it
  with Google's installer, logs in (Kural opens Google's login page, asks you for the code Google shows in a pop-up and types it into
  Antigravity's own login screen) and tests it; its models
  are in the model menu, its weekly limits in the status bar. It can't ask before acting, so in Agent mode it edits
  files but runs no commands (the answer says which it skipped); Auto runs them.
- **No more keychain password prompts on the Mac.** The prompt for "… Safe Storage" came from VS Code quietly looking
  for a GitHub login at every start (for Copilot, which Kural doesn't have) and, in projects cloned from GitHub, for
  branch protection and avatars. Kural turns those lookups off; pushing to GitHub from Source Control uses Git's own login, like in a terminal.
- **Devices log in with an SSH key; the password isn't saved.** The password is used once, when you add a device, to
  put Kural's own SSH key on it (like `ssh-copy-id`); after that Kural logs in with the key. Nothing goes into the
  keychain. **Set up again** puts the key back after reinstalling a device; **Remove** takes it off.
- **See what an install is doing.** While installing, the Get started page shows the command, how long it has run, its
  latest output, and a warning when it has printed nothing for a minute; **Stop** ends it. After 3 quiet minutes Kural
  asks whether to keep waiting.

- **Installing and logging in to Codex without a terminal.** **Install for me** uses whatever your computer has
  (Homebrew on a Mac, otherwise npm), runs in the background, and turns any question the installer asks into a pop-up.
  On a Mac without Homebrew or Node.js, Kural says so and opens Node.js's download page instead of failing in a
  terminal. **Log in** opens the login page in your browser directly.

- **Devices over SSH.** Working on a Raspberry Pi or a board computer? **+ → Link device** saves it once (name,
  address, username, password) and links it to the chat. The AI can then run commands and read and write files on it,
  asking you first in Agent mode. Click the device's chip for a terminal on it. The password is used once to set up
  Kural's SSH key on the device and is never saved or sent to an AI. **Kural: Devices** to set it up again, forget a device's
  key or remove it.

- **ChatGPT (Codex).** Use your ChatGPT plan (through OpenAI's Codex CLI), like Claude. Get started installs, logs in
  and tests it; its models are in the
  chat's model menu; the chat edits files, runs commands (asking first in Agent mode), and Undo works. Ask, Ctrl+K,
  commit messages and plain words in the terminal use it too. (Agent teams and Claude Code's connectors stay
  Claude-only.)
- **Usage meter in the status bar, back and better.** `Claude 45% · 24%` shows the 5-hour and weekly limits used,
  orange from 80 % and red from 95 %, with reset times on hover. It comes from Claude Code itself after every answer,
  so there are no Keychain prompts. Gemini and Codex show their limits the same way. The Account
  menu has a section for each provider (who's logged in, usage page, switch account, log out).
- **Thinking no longer jumps.** Thinking is one steady line ("Thinking…" with its latest thought, then "Thought for
  12 s"; click to read it all). Before, a box grew with each burst of thinking and collapsed afterwards, so the answer
  jumped around. New tool lines are added without redrawing the rest of the answer.
- **Change the mode while Kural answers.** Agent → Auto: the commands waiting for your OK run at once, and later ones
  don't ask. Auto → Agent: Kural asks before the next command.
- **Pictures, really.** "Show me @chart.png" now shows the picture: pictures you mention with @ appear in your message,
  and the model is told how to show one in its answer. Pictures from anywhere in your home folder can be shown.
- **A clear Back button** on the History and Models on this computer pages, and no emoji in model descriptions from
  ollama.com.
- **Fixed: the Linux build failed** (a test step looked for a file that moved).

- **Account menu** (person icon in the status bar). Shows who's logged in to Claude and your plan, opens your usage
  page, and lets you **switch account**, **log out** or **log in**. It replaces Claudemeter, which read your login from
  the macOS Keychain: the Mac asked for permission again after every update, and then it stopped working.
- **Updates are checked by themselves** once a day; a new version is offered in a small notification, never installed
  without asking. **Check for Updates** is also in the Chat panel's **…** menu and the Account menu, in case the Help
  menu doesn't show it (reported on the Mac). Setting `kural.updates.autoCheck`.
- **The Mac asks only for what Kural needs.** No more requests for Apple Music, Photos or other private folders: with no
  project open, Kural's AI works in its own folder instead of your home folder, and never looks through your Music,
  Pictures or Library folders. The Mac build no longer allows camera or microphone use at all.
- **Terminal: plain words become commands.** Type `push this code to fix/code-editor branch` or `commit with message
  added the low stock check`, and Kural suggests `git push origin HEAD:fix/code-editor` or
  `git commit -m "Added the low stock check"`. Tab puts it in place of your words; Enter runs it.
- **Learn mood** (replaces Teacher). It first asks which ideas behind your question you already know, explains only the
  others, answers the question, then checks you got it with a short question.
- **Pictures in the chat.** Pictures in answers show: from your project, ones the model read, ones an image model made.
  Pictures from the internet wait for a click (loading one would tell that website you read the answer). Images you
  attach show as thumbnails.
- **Smoother answers.** Thinking and text no longer jitter while they stream, and the chat doesn't pull you down while
  you're reading further up; **Latest** brings you back. The "See log" note during long thinking is gone.
- **Links in answers open** in your browser, and long addresses wrap instead of widening the chat.
- **Kural knows its own features.** Ask the chat "can Kural …?" or "how do I …?". If Kural can't do it, it says so and
  links to a feature request. Every feature is also explained in the new
  [Kural wiki](https://github.com/adithyakumarcr/kural/wiki).
- **One icon set, no emoji.** Every Kural panel uses VS Code's own icons (Codicons).
- **Tab Completion panel, simpler.** The speed check is gone; the panel shows how long the last suggestion took. It
  shows only the model choice for the engine you picked. Suggestions when you place the cursor, and learning from your
  work, are always on (no more switches).

- **Use Kural with your own model, without Claude.** Kural now runs models on your computer (Ollama) with its own
  engine, not through Claude Code: no Claude account, no subscription, no internet. It reads and edits files, searches
  your project, asks before running commands, and keeps or undoes each change, like with Claude. Before, local models
  still needed Claude Code, and Get started, Ask, Ctrl+K and commit messages needed Claude and the internet.
- **Ask, Ctrl+K, Apply and commit messages use the chat's model.** Pick a model once, in the chat. (Their separate
  model settings are gone.) Switch a chat between Claude and a local model and the conversation carries over.
- **Kural's own name.** The chat says "Ask Kural to change something…", Ask says "Kural searches your project", and
  Kural Tab is now **Tab Completion**. "Claude" appears where you pick Claude's models.
- **Get started.** Without Claude Code (or without a login) Kural used to show errors whenever you used the chat, Tab
  or Ctrl+K. Now a **Get started** page opens the first time and asks where Kural's AI comes from. **Claude**: it checks
  that Claude Code is installed (**Install for me** runs Anthropic's official installer), that you're logged in (**Log
  in** opens your browser), and sends one tiny test request. **Your own model**: Ollama, a model that fits your
  computer (pick or download one), and a test request. Either way unlocks Kural; until then nothing runs in the
  background, so there are no errors. Git and a Tab Completion model are shown as optional. If Claude Code breaks later (removed, logged out), the page opens again at that step. **Kural: Get Started**
  opens it any time.
- **Kural finds Claude Code in more places.** Opened from the Dock or a menu, Kural didn't get your terminal's PATH, so
  an install it doesn't know about (e.g. npm under nvm) wasn't found. Now it asks your login shell too, and Get started
  has **Choose the claude file…** (setting `kural.claudePath`).
- **Models on your computer in the chat (offline).** Besides Opus, Sonnet and Haiku, the model menu now lists
  **On this computer**: your Ollama models that can use tools. The chat works the same with them (it edits files,
  asks before commands), privately and without internet. **Find & download models…**
  searches Ollama's library, shows how much memory each size needs compared to your computer, downloads with a
  progress bar, and lets you use or delete installed models. Only models that can chat and run offline are shown
  (no cloud-only models, no models without tools). Needs Ollama 0.8 or newer.
- **New agent roles: a project team.** The lead is now the **Project Manager**: it gets the requirements from you
  and asks when something is unclear. **Researcher** (searches online, proposes a plan), **Architect** (studies your
  architecture, picks the solution), **Developers** (1–3, the PM decides) and **Tester** (checks every piece of code).
  With **Split the work**, the team runs as a project: plan, **your OK** on the plan, build, review, report. Pick any
  combination; with only a Researcher and/or Architect you get the plan. The old Debugger, Critic and Explorer roles
  are gone (the Critic and Explorer *moods* stay). **Discuss & decide** uses the new roles too.

## What's new in 1.1.0-alpha.3

- **Kural Light theme.** A light theme with the same look as Kural Dark. Every text color, in the code, the
  menus, the terminal and Kural's panels, has at least 4.5:1 contrast with its background, so it's easy to read. Tab's
  grey suggestions stay readable too. In the chat, code blocks use the normal text color. Pick it with
  *Preferences: Color Theme*; with *Auto Detect Color Scheme* on, Kural follows your computer's light/dark mode.
- **Full chat history, from every workspace.** The clock button lists all your chats (before: only this workspace's
  last 100, shortened). Search, filter *All workspaces / This workspace*, **pin** chats to the top, **delete** chats
  (it asks once). A chat from another workspace opens to read; **Open its folder** or **Continue here** (a new chat
  that knows the old conversation). Your existing closed chats move into History by themselves.
- **Two chats at once.** The split button in the Kural panel's title bar opens a second chat beside your code.
  Each one has its own tab, input and answer, and both can work at the same time. You can drag it anywhere,
  even to another screen. It comes back after a restart.
- **Tab in the terminal.** Type in Kural's terminal and Kural suggests the whole command line in the terminal's
  suggestion list; Tab fills it in, and you still press Enter yourself. Made for commit messages: for
  `git commit -m "` it reads your staged changes (or unstaged, if nothing is staged) and names the commit. It uses
  the same engine and model as Tab in the editor. Kural turns on the terminal's "suggest while typing" for this.
- **Tab learns from your work.** With each suggestion, Kural now tells the model what you've been doing in this
  workspace: what you asked the chat and which files it changed, Ctrl+K and Apply changes you accepted,
  suggestions you accepted, the file you just edited, and the commands you run. Suggestions fit your current task and
  style. Commit messages in the terminal say *why* you changed things, in the style of your earlier commits. It's kept
  only on this computer, per workspace; commands with passwords or tokens are never kept. The Tab panel shows what it
  has learned, with **Forget** and an off switch (also: **Kural: Forget What Tab Learned**).
- **Multiple agents no longer get stuck.** An agent waiting for a message from a teammate who had already
  finished used to wait forever, so the lead never gave the final answer. Now agents are told when a teammate
  has finished, stop waiting after two empty waits, and end with their final position. An agent that shows no
  sign of life for 6 minutes is stopped, and the lead answers with what it has. A **Finish now** button next to
  "Waiting for …" stops the agents still working and gets the answer right away.
- **Link a Jira ticket to a chat.** **+ → Link ticket** searches Jira (your recent tickets, a key like
  PROJ-123, or words) and links the epic, story or task to the chat. Every message then tells Claude which
  ticket you're working on, and Claude reads its details from Jira when it needs them. This uses your
  Atlassian connector; if that isn't connected, the menu shows ⚠ and how to connect it. Reading Jira doesn't
  ask for permission; writing to it (comments, status changes) still does. **+** is now a small menu: Add files,
  or Link ticket.
- **Help → Check for Updates…** Kural looks for the newest release on GitHub (also alpha, beta and rc test
  versions), and if there's a newer one, downloads it, installs it and restarts. On Ubuntu it asks for your
  password to install. On a Mac it replaces Kural.app; on Windows it runs the setup.
- **A simpler home screen.** Kural, *AI-powered code editor*, the tagline "Few words. Working code.", and three hints.
  Everything else is in the menus.
- **Ask only.** The left "Ask & Search" panel is now just **Ask** (find code by describing it). For plain text search,
  use VS Code's own search (Ctrl+Shift+F).
- **Ctrl+S (Cmd+S) always saves.** It no longer switches the model when the chat has focus; pick the model in the
  model menu.
- **"Your Claude Code setup" takes one line** in the model menu ("10 connectors · 3 need attention · 30 skills").
  Click it to see each connector.
- **Fixed:** Tab in the terminal now closes a commit message's quote when the model forgets to; the dot of the
  chosen model sat off-centre (it was a "●" text character, which fonts don't centre; now it's drawn as a circle).
- **New license: MIT with the Commons Clause.** Kural stays free to use and change, also at work, but nobody may sell
  it or a paid service built mainly on it. Earlier versions you already downloaded keep the plain MIT license.

## What's new in 1.1.0-alpha.2

- **See the agents' discussion as it happens.** Their messages to each other now appear in the answer, in order,
  right where you're reading. Before, they sat inside the agent cards above the lead's text, out of sight.
- **See the thinking.** Claude's thinking shows as a short summary ("Thought for 12 s", click to open). Each agent's
  card shows what it's doing right now, its thinking, and its notes. This needs a recent Claude Code; older versions
  simply don't show it.
- **Removed the separate "Attach files" area** under the chat. Attach with **+**, paste a screenshot, or hold
  **Shift** and drag files from Kural's file explorer into the chat.
- **Fixed: Kural quit right after opening on a Mac.** Electron finds its helper programs by the app's name. The app
  was renamed to Kural, but its helpers were still called "VSCodium Helper", so Electron stopped at launch. The
  helpers (and the program and the `kural` command) are now renamed too. Every release is now opened for real on
  macOS, Ubuntu and Windows before it's published.

## What's new in 1.1.0-alpha.1

The first public version.

- **ClaudeX is now Kural Code Editor** (by Adithya Chinnakkonda): new name, `{K}` logo, `kural` command, settings
  under `kural.*`. Installing it on Ubuntu replaces ClaudeX. It keeps its own settings and chats, separate from ClaudeX's.
- **Fixed: Ctrl+K could break indentation.** The first line of an edit sometimes came back one space short (4 spaces
  became 3), because spaces at the very start of Claude's reply can get lost. Claude now wraps the code in
  `<code>…</code>`, and the spaces inside are kept.
- **Mac `.dmg`** besides the `.zip`.
- **Releases are built and checked automatically**: pushing a `v*` tag builds all three, installs and starts the
  Ubuntu package on 22.04 and 24.04, checks the Mac signature, installs the Windows setup, then publishes the release.

## What's new in 1.0.8

- **Fixed: local Tab model showed nothing.** An empty answer was silently dropped, and on a computer without a fast
  GPU the model could take longer than Kural waited (each key you typed cancelled it again). Now: shorter context and
  shorter answers for the local model; **Auto races both engines** (local gets a head start, Claude takes over if it's
  slow or empty), so Auto is never slower than Claude alone; every local result is logged.
- **Speed check** in the Tab panel: "Test local model" runs one real completion and shows the time and the answer,
  or exactly what went wrong.

## What's new in 1.0.7

- **Local Tab model for speed (like Cursor).** Tab can use a small code model on your own computer through
  [Ollama](https://ollama.com): `qwen2.5-coder` (0.5B / 1.5B / 3B), which fills in code between what's before and
  after the cursor. Expect roughly 150–300 ms on Apple Silicon or a GPU (CPU-only computers are slower; try 0.5B).
  The Tab panel installs Ollama and downloads the model for you. Engine **Auto** uses it when it's ready and Claude
  otherwise; Claude still does chat, Ctrl+K and agents.

## What's new in 1.0.6

- **Tab panel with a real slider.** Click **Tab** in the status bar: a panel at the bottom with an on/off switch, a
  speed slider you can drag, the model, and how fast recent suggestions came.
- **Agents do their roles.** Each role has real duties (the Critic must raise concrete objections before agreeing,
  the Tester runs tests, the Researcher brings evidence…). In discussions everyone forms their own view first and
  agreement must be earned; in split work, results are handed to the right teammate and reviewed before anyone is done.
  The final answer shows each agent's position and any remaining disagreement.

## What's new in 1.0.5

- **Agent discussions hold until they conclude.** The answer stays open (with "Waiting for Rachel and Ross to
  finish…") until every agent has reported, and the conclusion always comes back to you. Nothing restarts Claude
  while agents are still working; only Stop ends it early.

## What's new in 1.0.4

- **Drag & drop fixed.** Drop files on **Attach files** under the chat, straight from your file manager.
- **Moods**: Explorer, Critic, Teacher (model menu).
- **Agent roles**: Developer, Tester, Researcher, Debugger, Critic, Explorer, any combination.
- **Discuss & decide**: agents with roles talk it through and agree on a decision; you get the decision,
  the reasons and any disagreement.

## What's new in 1.0.3

- **Chat keeps up with your Claude Code setup.** Connectors, MCP servers, plugins and skills are loaded, and
  when you add one (`claude mcp add`, a plugin, a connector on claude.ai) the open chat reloads it in the same
  conversation. The model menu shows what's connected, with a Reload button.
- **Switch models mid-answer.** The next step already uses the new model.
- **Faster tab completion**, **Ctrl+Alt+Space** to turn it on/off, and a **speed slider** when you hover
  **Tab** in the status bar.

## What's new in 1.0.2

- **Agents talk to each other.** A team's agents are named after the Friends cast (Rachel, Ross, Monica, …) and can
  message each other; their messages show on their cards.
- **Attach anything**: the **+** button, paste a screenshot, or hold Shift and drop files. Claude sees images and PDFs.
- **Claude asks you questions with options** when a choice is yours.
- **All workspace folders** work: add a folder to the workspace and Claude can use it.
- **Chat shortcuts**: Ctrl+S next model, Ctrl+M / H / O intensity, Ctrl+P Plan mode.
- **Bigger text** in menus, side bar and chat (same as the code), and the **Kural logo** instead of VSCodium's.
- Fixed: **Stop** didn't work while agents were running (the button stayed stuck).

## What's new in 1.0.1

- **Purple theme** (VS Code grey + purple, Obsidian-style) and VS Code's normal left side bar.
- **Tab completion** works mid-line, shows a suggestion when you place the cursor, and turns a comment into code.
- **Chat**: Agent / Auto / Plan / Ask modes, **Build it** under a plan, proper tables, rename a tab by double-clicking,
  clock button with all old chats, new chats remember your last model, intensity and mode.
- **Multiple agents**: pick a model and 2–5 agents; they split the task and work at the same time.

## Kural 2: downloads

| Your computer | File |
|---|---|
| **Mac with Apple Silicon** (M1 or newer) | `Kural-…-macos-arm64.dmg` |
| **Ubuntu 22.04 / 24.04** (x64) | `kural_…_amd64.deb` |
| **Windows 10 / 11** (x64) | `Kural-…-windows-x64-setup.exe` |

Close Kural first. You need Claude Code or Codex, logged in; Kural helps with both at the first start.

### Mac
1. Open the `.dmg` and drag **Kural** into **Applications**. It replaces Kural 1.x there.
2. Kural has no paid Apple signature, so allow it once, in the Terminal:
   `xattr -dr com.apple.quarantine /Applications/Kural.app`
   (or open it, then System Settings > Privacy & Security > **Open Anyway**).

### Ubuntu
`sudo apt install ./kural_*_amd64.deb`

To go back to 1.x: see below.

### Windows
If you don't have it yet, install [Git for Windows](https://git-scm.com/download/win) first: Claude Code runs its commands in
its bash. Then run the setup; it needs no administrator. Windows will probably say **"Windows protected your PC"**, because the setup isn't
signed: click **More info**, then **Run anyway**.

### Going back to 1.x
Get the last 1.x from [1.3.0-beta.1](https://github.com/adithyakumarcr/kural/releases/tag/v1.3.0-beta.1), **close Kural 2**, then:

- **Mac:** open the 1.x `.dmg` and drag **Kural** into **Applications**. Choose **Replace**, and allow it once as above.
- **Ubuntu:** `sudo apt install --allow-downgrades ./kural_1…_amd64.deb`
- **Windows:** run the 1.x setup. It installs over Kural 2.

Your 1.x chats and settings are as you left them. What you did in Kural 2 stays in its own folders, for when you come back.

### Is the file the real one?
`SHA256SUMS` lists every file, and `SHA256SUMS.sig` is its signature.

## Downloads

| Your computer | File |
|---|---|
| **Mac with Apple Silicon** (M1–M5) | `Kural-…-macos-arm64.dmg` (or the `.zip`) |
| **Ubuntu 22.04 / 24.04** (x64) | `kural_…_amd64.deb` |
| **Windows 10 / 11** (x64) | `Kural-…-windows-x64-setup.exe` (or the portable `.zip`) |

The first time you open Kural, its **Get started** page sets up the AI you pick: **Claude** (Claude Code), **Google
Gemini** (Antigravity), **ChatGPT** (Codex) or **your own model** (Ollama, offline). It installs what's missing and
helps you log in. One is enough.

### Mac
1. Open the `.dmg` (or unzip the `.zip`) and drag **Kural** into **Applications**.
2. Kural isn't signed with a paid Apple developer ID, so allow it once in Terminal:
   `xattr -dr com.apple.quarantine /Applications/Kural.app`
   (or open it, then System Settings → Privacy & Security → **Open Anyway**).

### Ubuntu
`sudo apt install ./kural_*_amd64.deb`

### Windows
Run the setup (installs for your user; no admin rights needed). Windows will probably say **"Windows protected your
PC"** with only a **Don't run** button, because Kural's installer isn't code-signed yet:
1. Click **More info** (the small underlined link under the text).
2. Click **Run anyway** (the publisher shows as "Unknown publisher").

Kural's own updates don't show this again.
