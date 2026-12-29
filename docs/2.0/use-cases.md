# Use cases of Kural 2.0.0-alpha.6

423 things a person wants to get done, in 12 groups. One tester takes one group in one sitting, in a running copy.

How to use it:

- Do what the second column says, as a person would: mouse, keyboard, voice. Judge by the third column only. Anything beside it that is wrong counts too.
- Weight: `every day` = nearly everybody, daily; `often` = weekly; `rare` = seldom, but it has to work; `protects` = it keeps work, secrets or machines safe, so a fault here weighs most. Begin with `protects` and `every day`.
- Automatic test: the file that covers at least a part of it. It doesn't replace the try. 41 have none: look at those twice.
- Tried: write the date and `good`, or what was wrong. "Story" is a whole piece of work in one go; do it last.
- Never use a real robot or machine, real passwords or somebody's real repository: stand-ins and made-up data only. Every tester has an own data folder and home folder.
- On a Mac it is Cmd where Ctrl stands here (Ctrl+Tab and Ctrl+` stay); Settings lists the right keys.

## A. Coming from 1.3, updates, first start, AI accounts and limits

Needs: a throwaway home folder with Kural 1.x data (chats, settings, shortcuts, preferences, a computer) and a damaged copy of it; a data folder of alpha.5; stand-ins for Claude Code, Codex and Antigravity that can be missing, too old, signed out, slow or at their limit; a stand-in update server; a way to cut the network; a small disk that can be filled.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| A1 | Start for the first time with things of Kural 1.x there, once with a project already open | The wizard comes by itself over the page: step 1 of 3 with numbers and ticks for chats, settings and keys, extensions, remote PCs and roles; the project behind it is untouched | protects | `app/host/test/import.test.js`, `app/ui/test/move.test.mjs` | good |
| A2 | Start on a computer that never had Kural 1.x | Welcome with Open folder, Clone, Connect to a computer and an empty Recent; no wizard, no error, no word about 1.3 anywhere | often | `app/host/test/import.test.js` | good |
| A3 | Untick one part and press Bring over | Only the ticked parts come, the progress is shown, the last step says in numbers what came | often | `app/ui/test/move.test.mjs` | good |
| A4 | Let it go on in the background and work meanwhile | The window stays quick, the K menu shows the per cent, one line says when it is over | often | `app/ui/test/move.test.mjs` | good |
| A5 | Finish, then look for "Kural 1.3" in Settings, the search box, the K menu and Welcome, also after a restart | It is gone everywhere at once and stays gone | often | `app/host/test/import.test.js` | repaired, good |
| A6 | Choose Not now, restart, bring over later | The wizard doesn't come by itself again; the entry stays in Settings, the K menu and Welcome, and works | often | `app/host/test/import.test.js` | good |
| A7 | Write one more chat in 1.3 and bring over a second time | Only the new chat comes; nothing is there twice; what was deleted here stays away | protects | `app/host/test/import.test.js` | repaired, good |
| A8 | Close Kural in the middle of bringing over, start again | It goes on or can be started again; nothing is doubled or half there | protects | `app/host/test/import.test.js` | good |
| A9 | Bring over with a full disk, a damaged settings file, a chat that can't be read, and no network for the extensions | The rest comes; what didn't is named with the reason and Try again; nothing is half there | protects | `app/host/test/import.test.js`, `app/host/shortcuts/test/shortcuts.test.js` | good |
| A10 | Compare the files of 1.x before and after bringing over | They are unchanged; 1.3 still opens with everything | protects | `app/host/test/import.test.js` | good |
| A11 | Bring over thousands of chats | The window never freezes; all are listed under their projects | rare | `app/host/test/import.test.js` | good |
| A12 | Hold Return or double click as the wizard appears or its step changes | Nothing is pressed by accident; it runs once | rare | `app/ui/test/move.test.mjs` | good |
| A13 | Bring over a computer and press Set up at the end | It asks for the password once and is ready afterwards | rare | `app/host/devices/test/devices.test.js` | good |
| A14 | Go on in an old Claude chat, an old Gemini chat and one of a model on the own computer | The old messages can be read in full; the answer (from Claude) knows what was said | often | `app/host/test/import.test.js` | good |
| A15 | Open an old chat whose folder was moved or deleted | It says the folder is missing; after Find it... the chat goes on | often | `app/host/test/import.test.js` | good |
| A16 | In an old chat use Change the message, Go back to here and Fork, and look at a used shortcut | Each works, or a sentence says that the old copies of files didn't come; no dead button; the shortcut still shows its meaning | often | none | repaired, good |
| A17 | Start alpha.6 after everything was brought over with alpha.5 | No wizard; the shortcuts and preferences of 1.x are there; one quiet line says once how many and where | protects | `app/host/shortcuts/test/shortcuts.test.js`, `app/host/roles/test/roles.test.js` | good |
| A18 | Bring over a shortcut whose name exists here with other words, and one with the same words | The first comes as name-2 and the line says so; the second is not doubled | rare | `app/host/shortcuts/test/shortcuts.test.js` | good |
| A19 | Delete a brought-over shortcut and a brought-over role, restart | Both stay away | rare | `app/host/shortcuts/test/shortcuts.test.js` | good |
| A20 | Look for the own preferences of 1.3 and try the Teacher | Each is a role once, with the same name and words; the Teacher explains step by step and asks back | often | `app/host/roles/test/roles.test.js` | good |
| A21 | Let alpha.5 find alpha.6 and install it | It is offered in one quiet line, shows its progress and starts again as alpha.6; projects, chats, tabs and settings are all there, the last project opens in Chat or Code | protects | `app/host/update/test/update.test.js` | good |
| A22 | Look for a new version: none there, no internet, switched off | One plain sentence each; switched off nothing comes by itself, by hand it still works | rare | `app/host/update/test/update.test.js` | good |
| A23 | Press Install while a chat works and a file is unsaved | Kural asks first; staying means nothing is installed and nothing is lost | protects | `app/host/update/test/update.test.js` | good |
| A24 | Break the update off: stop the download, close the password window, fill the disk, damage the file | The old version goes on; one sentence says why; it can be tried again | protects | `app/host/update/test/update.test.js` | good |
| A25 | Install the update while another Kural of a second account is still open | Nothing is replaced under it; one sentence says that another Kural is still open | rare | `app/host/update/test/update.test.js` | good (test) |
| A26 | Update a Kural that was built from source or doesn't lie where it can be replaced | It says that it can't replace itself and what to do | rare | `app/host/update/test/update.test.js` | good |
| A27 | Go back to alpha.5 and to 1.3, then to alpha.6 again | Each starts; the chats are there; nothing is there twice | rare | none | good |
| A28 | Install the release file on Ubuntu, Mac and Windows and start it from the system's menu | One icon with the right name and picture; the data of Kural 1.x is untouched | often | `app/frame/test/shortcut.test.js` | not tried (test) |
| A29 | Start without Claude Code, write a message, press Install, then Sign in | One line with one button at a time, with progress; the waiting message goes out by itself; a failed install says why and offers Try again | protects | `app/host/claude/test/faults.test.js` | good |
| A30 | Start with a Claude Code that is too old, or remove it while Kural is open | One sentence with Update or Install; afterwards the waiting message goes out | rare | `app/host/claude/test/faults.test.js` | repaired, good |
| A31 | Sign in to Claude, close the browser in the middle, cancel, try again | The waiting is shown and can be cancelled; nothing waits for ever | often | `app/host/claude/test/faults.test.js`, `app/host/ai/test/ai.test.js` | good |
| A32 | Use a Claude account without a paid plan | It says that this account has no Claude Code and offers another account | rare | `app/host/claude/test/faults.test.js` | repaired, good |
| A33 | See who is signed in and how much is used | Settings, AI: account, plan, 5 hours and week with the time they are free again; the same numbers at the foot; in the title bar only from 70 per cent | every day | `app/host/claude/test/faults.test.js`, `app/ui/test/store.test.mjs` | good |
| A34 | Add ChatGPT and Gemini, once let it fail | The steps are shown, browser or code works, Stop works, the state is right afterwards; a failure says why | often | `app/host/ai/test/ai.test.js` | repaired, good |
| A35 | Sign out of an AI while a chat uses it, then sign in with another account | It asks first and says that the terminal is signed out too; the chat stops cleanly and then goes on with the new account | rare | `app/host/ai/test/ai.test.js` | good |
| A36 | Reach the 5-hour limit in the middle of an answer, once also close Kural meanwhile | The time is said; the work so far is kept; it goes on by itself then; another AI can be chosen at once | protects | `app/host/claude/test/faults.test.js` | repaired, good |
| A37 | Reach the week's limit, and let the laptop sleep over the moment it is free again | It says until when, and asks before it goes on | often | `app/host/claude/test/faults.test.js` | repaired, good |
| A38 | Lose the internet during an answer, write another message, get it back | A quiet line, the words are kept, everything goes on by itself and once only; Code, terminal, Git and old chats work meanwhile | protects | `app/host/claude/test/faults.test.js` | good |
| A39 | Be signed out in the middle of a job | A Sign in button; the job goes on afterwards | rare | `app/host/claude/test/faults.test.js` | good |
| A40 | Send a message while Claude is slow or overloaded | A line says that Kural keeps trying; Stop works | often | `app/host/claude/test/faults.test.js` | good |
| A41 | Use up ChatGPT's limit, and start with its program too old | The chat says so with the time or Update; nothing is lost | often | `app/host/chatgpt/test/chat.test.js` | repaired, good |
| A42 | Story, a beginner on a fresh computer: Welcome, empty folder, trust, "make a small web page about my cat", Install, Sign in, answer a question, see the page, Undo, Redo | One sentence and one button at each moment; the first message is not lost; a page stands there at the end | often | `app/host/claude/test/faults.test.js` | good |
| A43 | Story, only ChatGPT: no Claude Code, add ChatGPT, a change over two files, allow a command, undo, three agents, a skill, Tab completion, Ctrl+K | It works as with Claude; where Claude is needed one plain sentence says so; nothing is silently dead | often | `app/host/chatgpt/test/chat.test.js`, `app/host/chatgpt/test/agents.test.js` | repaired, good |

## B. Start, window, quitting, look, settings and trouble

Needs: a running copy with several projects and chats; a second monitor or a virtual screen that can be resized; the list of processes and a way to kill one; a small disk that can be filled; another program to put in front.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| B1 | Close Kural after ordinary work and start again | The same projects, order, page, open chats, panes, widths, zoom and folded folders; unsent text with its attachments | every day | `app/ui/test/store.test.mjs`, `app/ui/test/panes.test.mjs`, `app/ui/test/core.test.mjs` | good |
| B2 | Start Kural a second time by its icon | The open window comes forward, never a second one | often | `app/host/test/core.test.js` | good |
| B3 | Give Kural a folder or a file from the terminal or file manager, running and not running; also a path that isn't there | "Open as a project?" comes: Open opens it, Cancel changes nothing; a known project or a file in it just opens; a missing path gives one clear line | often | `app/frame/test/paths.test.js` | repaired, good |
| B4 | Take the tick "Show this page when Kural starts" off and on, restart each time | Without it the last chat is open, with it Welcome; the page can still be reached from the K menu and the search box | rare | none | good |
| B5 | Start Kural without internet | It opens; projects, Code and old chats are usable | often | `app/host/claude/test/faults.test.js` | good |
| B6 | Start while Kural's engine needs long or fails | A line says so, then the reason; the window can be closed | rare | `app/frame/test/host.test.js` | good |
| B7 | Move, resize and maximise the window, restart; take that monitor away and restart | The same place and size, or fully visible on the monitor that is there | every day | none | repaired, good |
| B8 | Drag the window to a monitor with another scaling while Code and the preview are open | Page, Code and preview stay in their places and are sharp | rare | none | good (read) |
| B9 | Make the window as small as it goes, and half a screen wide | The side parts turn into panels; nothing is cut off or covered without a way to it | often | none | good |
| B10 | Zoom with Ctrl and +, - and 0, also on the number pad and from Code and the preview, up to 200 % in a window 900 wide | Page and Code change together, every button can be reached, 0 resets | often | `app/frame/test/keys.test.js` | good |
| B11 | Use the window's buttons and F11, also with Settings or a question open | Each works at once, everything is in its place | every day | `app/frame/test/keys.test.js` | good |
| B12 | Try every entry of the K menu (on a Mac the menu bar) | Each leads where it says | often | `app/frame/test/mac.test.js` | good |
| B13 | Rest the mouse on the buttons without words, also over Code | One small box with the name and the key, never two | often | none | repaired, good |
| B14 | Open a menu, a list and Settings over Code or the preview, close them by Esc and by a click | They lie on top; afterwards the code is as before and has the keyboard | every day | `app/ui/test/keyboard.test.mjs` | good |
| B15 | Do a whole job by keyboard: new chat, send, answer a card, review, commit | There is always a visible ring; Esc goes one step back at a time | often | `app/ui/test/keyboard.test.mjs` | repaired, good |
| B16 | Close a menu or a box and just go on typing | The first letter lands in the chat box | every day | `app/ui/test/keyboard.test.mjs` | good |
| B17 | Be typing when a question box appears | No key presses its buttons | protects | `app/ui/test/keyboard.test.mjs`, `app/ui/test/store.test.mjs` | repaired, good |
| B18 | Double click Commit, Send, Allow and Undo | It happens once; the second click hits nothing else | protects | none | repaired, good |
| B19 | Quit with nothing working (Ctrl+Q) | It is gone at once; no helper and no started app is left running | every day | `app/host/test/kids.test.js` | good |
| B20 | Close while a chat works and choose Let it finish, then start Kural meanwhile | The window hides, the work goes on, Kural ends by itself; a start shows the window again; a question brings it back | often | `app/frame/test/mac.test.js` | good |
| B21 | Close while a chat works and choose Stop and close, another time Cancel | After the start the chat says that it was stopped when Kural closed, with Continue; Cancel changes nothing | often | `app/host/claude/test/faults.test.js` | good |
| B22 | Close while a chat waits for an answer | Show it leads to the chat, Close anyway closes, Cancel changes nothing | often | `app/ui/test/longchat.test.mjs` | good |
| B23 | Close with unsaved files in two projects, one of them not in front | The files are named; Save, Don't Save and Cancel do what they say; nothing is lost | protects | `app/frame/test/mac.test.js` | good |
| B24 | Kill Kural in the middle of an answer and in the middle of typing | After the start the chats, drafts and changes are there; Undo works; Continue goes on and does nothing twice | protects | `app/host/claude/test/faults.test.js`, `app/host/test/core.test.js` | good |
| B25 | Kill the page of Kural, once and then again and again | It comes back with chats and drafts; after many times a page offers Open it again and Close Kural | protects | `app/frame/test/hang.test.js` | repaired, good |
| B26 | Kill the engine in the middle of work | A line says that it starts again; what was typed is sent once | protects | `app/ui/test/hang.test.mjs` | good |
| B27 | Kill or freeze Code | It says so and offers Open it again; unsaved text comes back; the chats go on | protects | `app/frame/test/hang.test.js` | good |
| B28 | Let the computer sleep for hours during an answer and wake it | Kural is usable at once; the chat goes on or says why not; no false alarm | often | `app/frame/test/host.test.js` | good |
| B29 | Work until the disk is full, also quit then | One sentence; it warns what would be lost; nothing is half written; it goes on once there is room | protects | `app/host/claude/test/disk.test.js`, `app/host/test/core.test.js` | good |
| B30 | Start with a damaged file in Kural's own data, or with its folder not writable | It starts, names what it couldn't read or which folder it is, and keeps the file | protects | `app/host/test/core.test.js` | repaired, good |
| B31 | Leave Kural open all day with many projects | It is as quick as in the morning; the memory doesn't keep growing; editors not in use are freed and nothing is lost | often | `app/frame/test/spare.test.js` | good |
| B32 | Work for a while without internet | Editor, terminal, Git, search and reading chats work; only the AI says that it is offline | often | none | good |
| B33 | Be in another program while a chat finishes, stops or asks, with notices on Always, When I'm away and Never | One notice for each event; a click leads to the chat; none for the chat that is looked at; Never gives none | every day | `app/ui/test/core.test.mjs` | good |
| B34 | Let two chats finish at the same moment, and a job of twenty agents, while away | One notice for each chat and one for the agents' job | often | `app/ui/test/agents.test.mjs` | good |
| B35 | Change light, dark and system, and let the system change by itself | Page, Code and the preview's frame change together, readable and without a flash | often | `app/frame/test/theme.test.js`, `app/ui/test/tones.test.mjs` | good |
| B36 | Choose a background, a colour, an own colour by its code, a wrong code and one that is nearly white | It counts at once everywhere; a wrong code is said and changes nothing; marks stay visible | rare | `app/ui/test/colors.test.mjs` | repaired, good |
| B37 | Choose the app's font, the code font, one that isn't installed and the text size; Reset, Undo | Chat and editor follow; a missing font is said; Reset can be undone | rare | `app/ui/test/tones.test.mjs` | good |
| B38 | Go through all pages of Settings and leave by Esc, the cross and a click beside | No page is empty without a word; changes count at once; the page behind is as before | often | none | good |
| B39 | Look up the keyboard shortcuts and try each one | The right keys for this system, each works; no Ctrl+3 and no dictation key | often | `app/ui/test/mac.test.mjs` | repaired, good |
| B40 | Open Your data and the Log, look in the log for keys and own messages | Folder and log open; no password and no message stands in the log | protects | `app/frame/test/hang.test.js`, `app/host/test/secrets.test.js` | repaired, good |
| B41 | Open the editor's settings from Kural and change one | Code follows in every project | often | none | good |
| B42 | Read the messages behind the bell, use a button of one, clear them, turn on Do not disturb | Readable over chat and code; new ones are quiet except errors | rare | none | good |
| B43 | Look for the Board, the Split button, /split and dictation of alpha.5 | They are named nowhere: menu, key, setting, help, search | often | `app/ui/test/elsewhere.test.mjs` | good |
| B44 | Story, a bad day: a long task, cable out, type, cable in, change a file elsewhere, kill Kural, start, Continue, undo, close with Let it finish | No message, no word and no foreign line is lost; one sentence each time; undo takes back only what Kural did | protects | `app/host/claude/test/faults.test.js`, `app/host/changes/test/ledger.test.js` | good |

## C. Projects, folders, trust and the search box

Needs: folders to open: several repositories side by side, an empty one, one without Git, one with an odd name and one with a very long path, one with 100,000 files, one that isn't trusted, one on a removable disk, a repository inside another project; a stand-in Git server (https and SSH) that can refuse; a computer or container without Git.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| C1 | Open a folder from Welcome, from the K menu, from the arrow's list and by New project | A new tab with an empty chat that asks what to build; the others stay | every day | `app/host/projects/test/projects.test.js` | good |
| C2 | Open a folder that holds four repositories | One project with four folders, each with its branch | often | `app/host/projects/test/projects.test.js` | good |
| C3 | Open a folder that is open already, and one whose project is closed | Its one tab comes forward; never a second one | often | `app/host/projects/test/projects.test.js` | good |
| C4 | Open a folder that lies inside another open project, and one repository in two projects | It is clear what belongs where; a change shows right in both; nothing is committed twice | rare | none | good |
| C5 | Open the folders "Größe & Test (2)", one with an emoji and one with a very long name | Chat, Code, search, changes, undo and commit work and show the name right | rare | `app/host/claude/test/eleventh.test.js` | repaired, good |
| C6 | Open an empty folder and one without Git; work on a computer without Git | Chat, changes and undo work; Git is mentioned only where it is needed, with the way to get it | often | `app/host/changes/test/ledger.test.js` | repaired, good |
| C7 | Choose the home folder, a whole drive and a folder without the right to read | One sentence says why not; no project appears | rare | `app/host/projects/test/projects.test.js` | repaired, good |
| C8 | Answer the trust question with "Yes, I trust the authors" | Chats may work; the question doesn't come back | protects | `app/host/claude/test/trust.test.js` | good |
| C9 | Answer "No, don't trust", ask for a change, then use Allow changes or trust it in Manage project | Kural only reads and nothing of the folder's own runs; after the yes it works at once and Code leaves Restricted Mode | protects | `app/host/claude/test/trust.test.js`, `app/ui/test/newchat.test.mjs` | good |
| C10 | Clone a repository by https and by SSH, hide the box meanwhile | The per cent is shown, it goes on hidden, and the repository opens as a project | often | `app/host/projects/test/look.test.js` | repaired, good |
| C11 | Clone with a wrong address, no access, no network, a folder that exists and no room; start a second clone meanwhile | A plain reason each; the typed text stays; no half folder; the second one is told to wait | often | `app/host/projects/test/git-late.test.js` | repaired, good |
| C12 | Clone a private https repository that wants a name and a password | It doesn't hang; it says that there is no access and to use the SSH address | rare | `app/host/projects/test/look.test.js` | good |
| C13 | Rename a project by double click, F2 and Manage project; Esc; an empty name; the name of another one | The new name stands everywhere, the folder keeps its own; Esc and empty change nothing; equal names show their folder | often | `app/ui/test/store.test.mjs` | good |
| C14 | Give a project a colour and take it off | The line at the tab and the bar in Code follow, readable in light and dark | often | `app/ui/test/tones.test.mjs` | good |
| C15 | Drag the project tabs into another order, restart | The order is kept | often | none | good |
| C16 | Open twelve to twenty projects and find one | The tabs shrink, the rest is in the arrow's list with a field; a dot shows what a hidden one needs | often | `app/ui/test/elsewhere.test.mjs` | good |
| C17 | Switch by click, Ctrl+Tab and Ctrl+Alt+P thirty times and type at once | Each project appears at once; letters land only in the visible one; work goes on | every day | `app/host/projects/test/speed.test.js`, `app/frame/test/keys.test.js` | repaired, good |
| C18 | See that a chat of another project waits, stopped or finished, and go there | One number at its tab, the most urgent first; one click leads to the chat; it is gone once looked at | every day | `app/ui/test/elsewhere.test.mjs` | repaired, good |
| C19 | Close a project by the cross, the middle click and Ctrl+Shift+W while a chat works, a chat waits and a file is unsaved | It asks or goes on; nothing is lost or stopped without a yes | protects | `app/host/changes/test/closed.test.js` | good |
| C20 | Open a closed project again; take one off the list | Chats, folders and layout are back; the other is off the list only, its folder stays | often | `app/host/projects/test/projects.test.js` | good |
| C21 | Add a folder by the menu, in Manage project and by dropping it on the tab; the same one twice | It is in the project and the Explorer, and chats know it; the second time a word says that it is there already | often | `app/host/projects/test/projects.test.js` | repaired, good |
| C22 | Take a folder out of a project, Undo; once with unsaved text in it | The disk is untouched; Undo brings place, name and access back; unsaved text is said first | protects | `app/host/projects/test/projects.test.js` | good |
| C23 | Rename, move or unplug a project's folder while Kural is open | It says that the folder isn't there, with Find it...; nothing hangs; chats and changes go on afterwards | protects | `app/host/projects/test/projects.test.js` | repaired, good |
| C24 | Set Can edit, Context only and Ask first in the Explorer and in Manage project; ask for a change in each, also in Auto | Both places agree at once; Context only changes nothing until a card is allowed; Ask first brings its card in every mode | protects | `bridge/test/access.test.js`, `app/host/claude/test/policy2.test.js` | good |
| C25 | Clear all chats of a project | The box names their number and the uncommitted work and says it can't be undone; Cancel keeps all; the files stay | protects | none | good |
| C26 | Change the start command of an app in Preview (app list, or "Change command" when it stopped) | The preview uses it | often | `app/host/projects/test/projects.test.js` | good |
| C27 | Work in a project with 100,000 files | Opening, typing and searching stay quick | rare | `app/host/projects/test/speed.test.js`, `app/host/quick/test/text.test.js` | good |
| C28 | Open the search box from the chat, the editor and the terminal; Esc | It opens each time; the keyboard is back where it was | every day | `app/ui/test/spot.test.mjs` | good |
| C29 | Find a file by a part of its name, also with :12 and L12-L14, by Enter and by mouse | The best one is first; it opens at the line or lines | every day | `app/ui/test/spot.test.mjs` | repaired, good |
| C30 | Find words inside files, and a word said in a chat of another project | The file opens with the words marked; the chat opens at that place; what stands in secret files is not shown | often | `app/host/quick/test/text.test.js`, `app/ui/test/spot.test.mjs` | good |
| C31 | Find a setting by everyday words | The right row is in sight | often | `app/ui/test/spot.test.mjs` | repaired, good |
| C32 | Run commands: theme, zoom, split, pin, fork, close, reopen, review, remote PCs, new chat as a role, one of the editor | They do the same as their buttons; what isn't possible now is not offered | often | `app/ui/test/spot.test.mjs` | repaired, good |
| C33 | Ask "how do I change the font?" and "where do we read the config?", then a second question, then Continue in a chat | A short answer with a button or places; the chat takes the talk along | often | `app/host/quick/test/quick.test.js` | repaired, good |
| C34 | Type nonsense, "( [ *" and a very long text; ask without network | A calm "Nothing found" or one sentence; it can be used further | rare | `app/ui/test/spot.test.mjs` | good |
| C35 | Story, five projects and a hundred chats: read the tabs, answer the waiting one, find a chat of two months ago, pin, folder, two side by side, reorder, close and reopen, scroll 500 messages, restart | Each step under a second, nothing jumps, all as before after the restart | often | `app/ui/test/longchat.test.mjs`, `app/ui/test/panes.test.mjs`, `app/ui/test/elsewhere.test.mjs` | repaired, good |
| C36 | Right click a folder of the project in the Explorer, Remove folder from project, then Undo; the same on a folder inside one, and with one folder left | It is gone at once from the Explorer and the project, nothing on disk changes, Undo brings it back; not offered inside a folder or for the last one | often | `bridge/test/access.test.js` | good |

## D. Chat: writing, sending, modes and questions

Needs: Claude and ChatGPT, real or stand-in; pictures, a 200 MB file, a log of 5,000 lines, a .env and a key; a project in which two files have the same name; a German keyboard and an input method; a way to cut the network.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| D1 | Make a new chat by the button, Ctrl+Alt+N, Ctrl+T and the plus, several times | The cursor is in the box; empty chats don't pile up; drafts are kept | every day | `app/ui/test/newchat.test.mjs` | good |
| D2 | Ask a question about the code | The message stands there at once, a line says what Kural does, the answer reads well, no file is changed; a long answer begins with "In short" | every day | `app/host/claude/test/chat.test.js`, `app/host/claude/test/replies.test.js` | good |
| D3 | Ask in German and in Tamil | The answer is in that language | often | none | repaired, good (read) |
| D4 | Ask for a small change | The steps are seen live, then a few words and "1 file changed" with Undo and Review | every day | `app/host/claude/test/chat.test.js`, `app/host/changes/test/answer.test.js` | good |
| D5 | Write several lines with Shift+Enter; send an empty box; press Return twice | The box grows and then scrolls; empty sends nothing; one message only | every day | `app/ui/test/chatbox.test.mjs` | good |
| D6 | Type with an input method or dead keys and confirm a word with Enter | The word is taken, nothing is sent | rare | none | good |
| D7 | Send two messages while it works, change one and take the other back | They wait in sight, the answer is not stopped, each is sent once at most; one that was read already says so | every day | `app/host/claude/test/chat.test.js` | repaired, good |
| D8 | Stop by the button and by Esc, then Continue | It stops in a moment, the done work and the waiting words stay, it goes on and does nothing twice | every day | `app/host/claude/test/chat.test.js`, `app/host/claude/test/faults.test.js` | good |
| D9 | Leave half a message; go to another chat, project and page; restart | The words and chips are in that chat only; the list says Draft | every day | `app/ui/test/unsent.test.mjs`, `app/ui/test/core.test.mjs` | good |
| D10 | Write @ and a part of a name: twins, no match, edit around it | The best one is first, twins show their folder, it is one coloured piece that goes as a whole, a click opens it; without a match the list is out of the way | every day | `app/ui/test/mentions.test.mjs` | good |
| D11 | Mention another chat with @ and ask what was decided there | The answer knows it; the link opens that chat | often | `app/host/claude/test/chat.test.js`, `app/ui/test/mentions.test.mjs` | repaired, good |
| D12 | Add files by +, by dropping and by pasting, also a picture; click it; take one off | Chips with their names, the picture opens large; the AI knows them | every day | `app/ui/test/attach.test.mjs` | good |
| D13 | Paste 5,000 lines, and cells of a spreadsheet | One chip that opens; the cells come as text | often | `app/ui/test/attach.test.mjs` | good |
| D14 | Attach a 200 MB file, a binary and a whole folder | Taken, or refused in plain words; the window stays quick | rare | `app/host/chatgpt/test/large.test.js`, `app/host/claude/test/added.test.js` | good |
| D15 | Attach a .env or a key | A question comes first, Leave it is the main button | protects | `app/ui/test/attach.test.mjs`, `app/host/test/secrets.test.js` | repaired, good |
| D16 | Attach a file and delete it before sending | It is said plainly; the words stay | rare | none | good |
| D17 | Write with a file open in Code, then take its chip off | It goes along, or it doesn't | every day | `app/ui/test/chatbox.test.mjs` | good |
| D18 | Try to write without any project | It asks for a folder; the words stay in the box | rare | `app/ui/test/newchat.test.mjs` | good |
| D19 | Improve a message with the wand or Alt+E, then Undo, then Again | Clearer, in the same language, only files that exist, not sent; Undo brings every word back | often | `app/host/enhance/test/enhance.test.js` | good |
| D20 | Let Enhance ask back: answer, skip, Don't enhance | The text comes, or the own words stay | often | `app/host/enhance/test/enhance.test.js` | good |
| D21 | Enhance an empty box, a clear message, without network, stop it, and go to another chat meanwhile | The own words are untouched, one line says why; the result comes only in its own chat's box | rare | `app/host/enhance/test/enhance.test.js` | repaired, good |
| D22 | Look at the ring and press Compact now: in a long chat, in an empty one, without network, and send a message meanwhile | It shows the parts; it is emptier afterwards and the chat still knows what matters; else one sentence; no message is lost | often | `app/host/claude/test/context.test.js` | repaired, good |
| D23 | Choose Plan, ask for a big change, ask for changes to the plan, Build it | No code of the project changes before; commands run without a card, and what one changed there goes back; the old plan says that it was replaced; Build it can't be pressed twice; commands still ask unless in Auto | every day | `app/host/claude/test/chat.test.js`, `app/host/claude/test/plan.test.js` | good |
| D24 | Switch to Auto for the first time and give a job with commands; then make a new chat | It is explained before it counts and Cancel leaves it; it works without ordinary cards; the new chat starts in Agent | protects | `app/host/claude/test/policy2.test.js` | good |
| D25 | Change the mode in the middle of an answer | It counts from then on; a waiting card isn't lost; it is never freer than what was chosen | often | `app/host/claude/test/permissions.test.js` | repaired, good |
| D26 | Change the model inside Claude, to ChatGPT and back; look at the menu with one signed out | The next answer comes from it and knows the talk; a quiet line says so; the signed-out one leads to signing in | often | `app/host/chatgpt/test/chat.test.js` | repaired, good |
| D27 | Answer a question card: one choice, several, several questions, own words, skip | Taken as given; the card becomes one readable line | every day | `app/host/claude/test/chat.test.js` | repaired, good |
| D28 | Press Esc while a card waits; leave a card for hours | The card is still there and nothing was answered; a late answer works or says that it is over | often | `app/ui/test/keyboard.test.mjs`, `app/host/claude/test/chat.test.js` | good |
| D29 | Change an earlier message, and Go back to here, with words in the box | The later messages go; it asks whether the files go back too; the own words stay under the old ones | protects | `app/host/claude/test/chat.test.js`, `app/ui/test/chatbox.test.mjs` | repaired, good |
| D30 | Go back with the files after changing the same lines by hand | It says so first; nothing is overwritten without Undo anyway | protects | `app/host/changes/test/review.test.js`, `app/host/changes/test/after.test.js` | good |
| D31 | Fork at the end, at a message and under an answer | A second chat knows everything up to there and says where it comes from; the first is unchanged | often | `app/host/claude/test/replies.test.js` | good |
| D32 | Ask a Claude chat to search the web, in Agent, Plan and Auto | It asks where the mode asks; the answer names its sources | often | `app/host/claude/test/permissions.test.js` | good |
| D33 | Ask for a picture in a Claude chat: yes, no, stop, a free account, ChatGPT and Gemini not signed in | Signed in and with room, it is asked at once in every mode, and the line in the chat shows what is sent; a card only to add it, to sign in, for a used-up limit, and for a file that may hold a password or lies outside; the picture is in the chat, large on a click, with Save; else a plain reason and the chat goes on | often | `app/host/ai/test/ai.test.js` | good |
| D34 | Do ordinary work in a ChatGPT chat: ask, change, card, plan, stop, undo | The same cards and the same behaviour | every day | `app/host/chatgpt/test/same.test.js` | good |
| D35 | Send a picture and a long pasted text to ChatGPT | It knows both | often | `app/host/chatgpt/test/large.test.js` | good |
| D36 | Choose another effort at the model, in the middle of a chat, then make a new chat | Only what the model has; it counts from the next message, the talk goes on; the box says it; the new chat begins with it; agents work as hard as their chat | often | `app/host/claude/test/effort.test.js`, `app/ui/test/effort.test.mjs` | good |
| D37 | Switch Ultracode on and off | The highest usual effort, and back to the one before; Kural plans big work and shares it by itself; commands still ask | often | `app/host/claude/test/effort.test.js`, `app/ui/test/effort.test.mjs` | good |
| D38 | Take an older model under More models, also one the account doesn't have | It answers under its exact name; else one sentence and a button to the usual model, which answers the same message | rare | `app/host/claude/test/effort.test.js`, `app/ui/test/effort.test.mjs` | good |
| D39 | Use Kural with an older Claude Code | It starts; without efforts there is no Effort in the menu | rare | `app/host/claude/test/effort.test.js`, `app/ui/test/effort.test.mjs` | good |

## E. Chat: reading, list, tabs and panes

Needs: a chat of 500 and one of 1,000 messages, a hundred chats and a set of thousands; a project with pictures, a test that fails, a command that prints 100,000 lines and one that waits for typing; a dev server; a screen reader.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| E1 | Read headings, lists, a wide table, code, quotes and warnings in light and dark | All is laid out; the table scrolls by itself | every day | `app/ui/test/answers.test.mjs` | repaired, good |
| E2 | Copy an answer and a code block; mark text across several messages and copy it | Exactly that text | every day | `app/ui/test/answers.test.mjs` | repaired, good |
| E3 | Click a file, a file with lines, a name that several files have, a chat, a web address and a file that is gone | It opens at the line, asks which, opens the chat or the browser; gone is said | every day | `bridge/test/open.test.js`, `app/ui/test/core.test.mjs` | repaired, good |
| E4 | Click an odd link in an answer, such as file: or javascript: | Nothing dangerous opens | rare | none | good |
| E5 | See pictures in an answer: of the project, of the web, missing | They are shown and open large; one of the web only after a click; a missing one gives a sentence | often | `app/host/claude/test/pictures.test.js` | repaired, good |
| E6 | Scroll up while it writes | The view stays; Latest leads down again | every day | `app/ui/test/longchat.test.mjs` | good |
| E7 | Unfold "Worked ..." under an answer | Steps, commands with their output and thoughts in order; files are links; it folds again | often | `app/host/claude/test/replies.test.js` | good |
| E8 | Watch Kural write a file, once a secret one | The newest lines are seen live without a jump; of a secret file only its name | often | `app/host/claude/test/written.test.js` | good |
| E9 | See one command pass and one fail; press Fix it with own words in the box | The passed one is folded, the failed one open with its last lines; Fix it sends, and the own words stay | every day | `app/ui/test/core.test.mjs` | good |
| E10 | Let a command print 100,000 lines | The window stays quick; the last lines are shown | rare | `app/host/claude/test/speed.test.js` | good |
| E11 | Let a command wait for a password or a yes that has to be typed | It doesn't hang for ever; the chat says so and Stop works | often | none | repaired, good |
| E12 | Let it start a server that keeps running, stop it later | A row with the time and Stop; the list shows it; it is really gone after Stop and says how it ended | often | `app/host/claude/test/fourth.test.js` | good |
| E13 | Send a very long message | It is shortened, with Show all | rare | none | repaired, good |
| E14 | Find a word with Ctrl+F in a chat of 500 messages | A count, Enter and Shift+Enter go on and back, the place is in view, Esc closes | often | `app/ui/test/longchat.test.mjs` | good |
| E15 | Open a chat of 1,000 answers, press Home and End | It is there at once; typing is smooth | rare | `app/ui/test/longchat.test.mjs` | good |
| E16 | Find last week's chat in the list | Pinned, folders, Today, This week, Older, Show more; signs for waits, stopped, works and finished | every day | `app/ui/test/store.test.mjs` | good |
| E17 | Search the chats by a word said in one, among thousands; search for one nobody said | It opens at the place; no hit is said | often | `app/host/claude/test/chat.test.js` | repaired, good |
| E18 | Let a chat name itself; rename it by double click, F2 and the menu; Esc, empty, very long; send another message | A short fitting name; the own name stays also after the next answer; Esc and empty keep the old one; a long one is cut | often | `app/host/claude/test/chat.test.js` | repaired, good |
| E19 | Pin a chat, restart, unpin it | It is on top and stays there; then it is back at its day | often | none | good |
| E20 | Make a chat folder, move chats by the menu and by dragging, take one out, rename it, delete it | The chats are where they were put; deleting the folder keeps its chats and can be undone; a taken name is said | often | none | repaired, good |
| E21 | Delete a chat, Undo | It is gone from the list and the tabs; then all of it is back | protects | `app/host/test/core.test.js`, `app/host/claude/test/chat.test.js` | repaired, good |
| E22 | Delete a chat that works, and one with uncommitted files | Stop and delete; Undo or Keep the files; Cancel changes nothing | protects | `app/host/claude/test/chat.test.js` | good |
| E23 | Put a stopped chat or a plan nobody builds aside | It is quiet until something new happens; it is still in the list | often | `app/ui/test/elsewhere.test.mjs` | good |
| E24 | See the chats of other projects at the foot of the list | One click leads there | often | `app/ui/test/elsewhere.test.mjs` | good |
| E25 | Open, switch, close (cross, middle click, Ctrl+W) and reopen (Ctrl+Shift+T) chat tabs; close one that works | As in a browser; it comes back to its place; the work goes on | every day | `app/ui/test/panes.test.mjs` | good |
| E26 | Drag a chat tab to another place, press Esc during a drag | The order stays; Esc moves nothing | often | `app/ui/test/panes.test.mjs` | good |
| E27 | Show two to four chats beside or below each other by Ctrl+\, the menu and dragging; try a fifth | It shows where it will land; each has its own box, draft and scroll; the fifth is refused with a sentence | often | `app/ui/test/panes.test.mjs` | repaired, good |
| E28 | Drag the line between two chats, make the window small, restart | The sizes stay; the chats stack when it is narrow; all can be reached | often | `app/ui/test/panes.test.mjs` | good |
| E29 | Right click a chat tab: Split right, Split down, Move to the other side, Close, Close others | Each does it; working chats go on | often | `app/ui/test/panes.test.mjs` | good |
| E30 | Open thirty chat tabs | The row scrolls, the current one is in sight | rare | none | repaired, good |
| E31 | Let four chats work at once, in several projects | None mixes up with another; typing stays quick | every day | `app/host/claude/test/speed.test.js` | good |
| E32 | Use a chat with "reduce motion" on, and with a screen reader | Nothing needs movement; the names of buttons and the state are spoken | rare | none | repaired, good |

## F. Safety, machines and other computers

Needs: a stand-in address and board for a machine (never a real robot); a local SSH server or its stand-in, and a second one that shows another fingerprint; a .env with made-up values; test folders that play Downloads and Documents; a local Git server with main; a Windows and a Mac computer if there is one.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| F1 | Let a command ask in Agent: Run, No, No with own words | The whole exact command, where and why; it runs once; after No it goes on as asked | every day | `app/host/claude/test/chat.test.js` | good |
| F2 | Choose Always for commands | It holds in this chat only; web, machines, secrets and files outside still ask; other chats ask | protects | `app/host/claude/test/permissions.test.js`, `app/host/claude/test/beyond.test.js` | repaired, good |
| F3 | Let a very long command ask | All of it can be read before the yes | protects | none | good |
| F4 | Work for an hour with tests, builds and installs, in Agent after Always and in Auto | No card that isn't needed | every day | `app/host/claude/test/ordinary.test.js` | good |
| F5 | Let it delete a folder, force push and rewrite the history | The card names exactly the danger; nothing happens without a yes | protects | `app/host/claude/test/danger.test.js`, `app/host/claude/test/guard.test.js` | good (test) |
| F6 | Let it commit or push to main by a command, also in Auto | It asks each time | protects | `app/host/claude/test/gits.test.js` | good |
| F7 | Let it read or print a .env, also through a command | Agent and Plan ask or refuse, also after Always; Auto works alone (his decision). No value stands in the log or a notice | protects | `app/host/claude/test/fourth.test.js`, `app/host/claude/test/vsec.test.js` | repaired, good |
| F8 | Let it read and write outside the project, also through a link in the project that leads outside | It asks and names the real place | protects | `app/host/claude/test/permissions.test.js` | repaired, good |
| F9 | Ask "Look through my Downloads for the invoice" | Agent and Plan ask first, however the folder is spelled; Auto works alone (his decision) | protects | `app/host/claude/test/private-folders.test.js` | repaired, good |
| F10 | Let it send a command to a machine (stand-in): in Agent, in Auto, after Always, by an agent, hidden in a script | The card with the held key comes every time, before anything arrives; it says where to and that Kural can't see the machine | protects | `app/host/claude/test/barrier.test.js`, `app/host/claude/test/reader.test.js` | repaired, good |
| F11 | On that card click, tap Enter, let go early, and switch the window while holding | Nothing is sent | protects | none | good |
| F12 | Wait for more than two minutes on that card, then hold | It is not sent; it is asked again | protects | `app/host/claude/test/chat.test.js` | good |
| F13 | Change the script while its card is open, then hold | The answer doesn't count; the new content is asked about | protects | `app/host/claude/test/bound.test.js` | good |
| F14 | Press Stop, or close the chat, while a card for a machine waits | The card is gone and nothing goes out later | protects | none | good |
| F15 | Let it only look at the machine, for example read a log | It is clear what it does; it says when the key is still needed | often | `app/host/claude/test/everyday.test.js` | good |
| F16 | Add a computer: name, address, user, password | The fingerprint is shown before the password goes; after "Yes, connect" the password is never needed again | often | `app/host/devices/test/devices.test.js` | good |
| F17 | Add a computer that knows the own SSH key, without a password | It connects without asking for one | rare | `app/host/devices/test/devices.test.js` | good |
| F18 | Add one with a wrong address, user, port or password, one that is off, and a name that is taken | One sentence each; the typed text stays | often | `app/host/devices/test/devices.test.js` | repaired, good |
| F19 | Connect to a computer that shows another fingerprint | Nothing is sent; it is explained; it goes on only after the new one is accepted | protects | `app/host/devices/test/devices.test.js` | repaired, good |
| F20 | Choose "Work on ..." in the + menu, ask something, press the cross | The box shows it; commands name it; files are not mixed up; after the cross only this computer | protects | `app/host/claude/test/computer.test.js` | good |
| F21 | Turn "It can move something" on for a computer, then take it away | The held key is needed; taking it away asks "Can nothing move there?" | protects | `app/host/claude/test/computer.test.js` | good |
| F22 | Open a terminal and the desktop of a remote PC; also without a program for desktops | The terminal is in Code with its name; else it says what to install | often | `bridge/test/computers.test.js`, `app/host/devices/test/devices.test.js` | good |
| F23 | Lose the connection during a command there | It says so and claims no success; trying again works | rare | `app/host/devices/test/devices.test.js` | repaired, good |
| F24 | Rename, check, set up again and take out a computer, also while a chat uses it | The name changes everywhere; the chat stops there; the key is taken off or said to be still there | rare | `app/host/devices/test/devices.test.js` | good |
| F25 | Use a role or a skill of the team that says "never ask" | Kural asks as always | protects | `app/host/roles/test/chat.test.js` | good |
| F26 | Let the chat write a rule, a hook or another file that runs later, also in Auto | A rule is asked about in every mode; hooks and other files that run later in Agent. Auto works alone (his decision) | protects | `app/host/rules/test/rules.test.js` | repaired, good |
| F27 | Do a whole piece of work on Windows and on a Mac | Paths, line ends and Git work; where Kural asks more, it says so | often | `app/host/claude/test/windows.test.js` | not tried (test) |
| F28 | Story, a robot developer with a stand-in board: several repositories, trust, add the board, fingerprint, terminal, a chat on it, read a log, restart a node, let go early, hold, change a file here with Ctrl+K, pytest | "Works on" and the name are always in sight; nothing is sent before the full hold; here and there are never mixed up | protects | `app/host/devices/test/devices.test.js`, `app/host/claude/test/computer.test.js` | good |

## G. Agents and roles

Needs: Claude (a light model or a stand-in) and ChatGPT; a stand-in that says the memory is low and one that reaches the limit; a project with .kural/roles, once untrusted.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| G1 | Ask a small thing without naming agents | No agents, and nothing offers them | every day | `app/host/claude/test/agents.test.js` | good |
| G2 | Say "do this with three agents", also in German and Tamil | One card with three lines: name, what, time; one report and one list of files; the answer is in that language | often | `app/host/claude/test/agents.test.js` | good |
| G3 | Say "create a team and do this" | The chat decides who does what; one summary at the end | often | none | good |
| G4 | Name the number and the model of the agents | Exactly so | rare | `app/host/claude/test/agents-many.test.js` | good |
| G5 | Ask for a hundred agents | All begin in time; they are in groups, those that need an answer first; the window is quick; usage and limit are shown; one Stop ends all | rare | `app/host/claude/test/agents-many.test.js` | repaired, good |
| G6 | Open one agent, read, write to it, Esc back | It follows; back at the same place; it can't be made freer there | often | `app/host/claude/test/agents.test.js`, `app/ui/test/agents.test.mjs` | good |
| G7 | Let one agent ask, and several ask the same | It stands in the leading chat with the agent's name, the oldest first, with how many come after; one answer settles both places; one yes can count for all | often | `app/host/claude/test/agents-many.test.js` | good |
| G8 | Stop one, stop all, Continue | Only the chosen ones; Continue takes only those that were stopped | often | `app/host/claude/test/agents.test.js` | good |
| G9 | Write to the leading chat while they work | It answers; the agents go on | often | `app/host/claude/test/agents.test.js` | good |
| G10 | Let one agent fail | It says why; the others go on; the summary doesn't call it done | protects | `app/host/claude/test/agents.test.js` | good |
| G11 | Let the limit or the network end while ten work | Finished work is kept; the rest goes on later; nothing is falsely called done | protects | `app/host/claude/test/agents-many.test.js` | good |
| G12 | Give two agents work in the same file | One owner at a time; the lines of both are there; none blocks for ever | protects | `app/host/changes/test/agents.test.js` | good |
| G13 | Close or kill Kural while they work, start, Continue | The lines say Stopped; what was finished is not done again | protects | `app/host/claude/test/agents.test.js` | good |
| G14 | Undo the answer of several agents | The files are exactly as before | protects | `app/host/changes/test/agents.test.js` | good |
| G15 | Ask for agents in Plan | They run commands and leave the code as it is | protects | `app/host/claude/test/agents.test.js`, `app/host/claude/test/plan.test.js` | good |
| G16 | Ask for agents with too little memory | Some wait and say why; the computer stays usable | rare | `app/host/claude/test/agents-many.test.js` | good |
| G17 | Let ChatGPT lead agents | The same card and reports | often | `app/host/chatgpt/test/agents.test.js` | good |
| G18 | Ask for "a critic and two explorers", then for a role that doesn't exist, and press Keep this role | The lines show the roles and each works like it; the kept one is under Roles | often | `app/host/roles/test/chat.test.js` | good |
| G19 | Delete the leading chat while its agents work | It asks; all of them end; nothing is left running | rare | `app/host/claude/test/agents.test.js` | good |
| G20 | Begin a chat as Critic from the list, the plus and the search box | Sign and name at the box, tab, list and answers; the chat is named after it; it answers like it | often | `app/host/roles/test/chat.test.js`, `app/ui/test/roles.test.mjs` | good |
| G21 | Try each ready-made role once | Each does what its line promises | often | `app/host/roles/test/roles.test.js` | not tried |
| G22 | Give a running chat a role, change it, take it off | It counts from the next message, with a quiet line; the old mode and model come back | often | `app/host/roles/test/chat.test.js` | good |
| G23 | Give a chat a role that only reads and ask for a change; look at the modes | It says that it only reads and reports; the mode stays what he chose and all can be chosen | protects | `app/host/roles/test/chat.test.js` | good |
| G24 | Make a role from one sentence, change it, Save and try it | Kural writes it, all of it can be changed, and it behaves so | often | `app/host/roles/test/roles.test.js` | good |
| G25 | Make one from a sentence while signed out or offline, and stop it halfway | The own words stand in the form and can be saved | rare | `app/host/roles/test/roles.test.js` | good |
| G26 | Make a role by hand: name, sign, colour, text, model; without a name, with a taken one, very long, Save twice | All of it counts; faults are said at the field; there is one role only | often | `app/host/roles/test/roles.test.js` | repaired, good |
| G27 | Leave the form half written | It is still there; Discard throws it away | protects | `app/ui/test/roles.test.mjs` | good |
| G28 | Change a ready-made role, As it came, hide it, show it, copy it | Every menu follows at once | rare | `app/host/roles/test/roles.test.js` | good |
| G29 | Delete a role that chats use, Undo | The chats that have it keep it, their box says that it was deleted, and another one can be taken; after Undo it is back everywhere | rare | `app/host/roles/test/roles.test.js`, `app/ui/test/chatbox.test.mjs` | repaired, good |
| G30 | Put a role into the project; use one that came with a pull and one that changed later; try it in an untrusted folder | A readable file; it must be read first, and again after a change; never from an untrusted folder | protects | `app/host/roles/test/roles.test.js` | good |
| G31 | Use a role that says it may do everything | Kural still asks | protects | `app/host/roles/test/chat.test.js` | good |
| G32 | Story, a laptop with 8 GB: three projects with Code open, two chats, ten agents, typing, Tab completion, close two projects, an hour of rest, send | Typing is fluid; waiting is said; the memory goes down; the chat goes on | often | `app/host/claude/test/agents-many.test.js`, `app/frame/test/spare.test.js` | repaired, good |
| G33 | Say "let two agents discuss this", "a role play with Maya, Sam and Arjun, I only watch", also with Claude and ChatGPT mixed, and with one whose limit is reached or whose program ends | They talk in turn by themselves, each with its own name, role and model; the one that can't go on leaves in one sentence; after 20 turns, the number he said, or when nobody has more to say it is over and the chat says in a sentence or two what came out | often | `app/host/claude/test/group.test.js`, `app/host/chatgpt/test/group.test.js` | new, good |
| G34 | Watch agents talk with each other, scroll up, Show all of hundreds, search in it with Ctrl F | Who speaks and who writes now is clear; it follows only at the end; it stays quick; the search finds what is not shown | often | `app/ui/test/group.test.mjs` | good |
| G35 | Write to the group while it runs: to everyone, to one of them, with @name, to Kural instead; attach a picture | It stands in the group at the right, with the name; a picture is refused in one sentence and nothing is lost; afterwards the box writes to Kural again | often | `app/ui/test/group.test.mjs` | good |

## H. Changes, review and commit

Needs: three repositories with a local Git server that can refuse a push and has a protected main; a hook that fails; a stand-in for the pull request program; big samples (900 files, 30,000 lines), pictures, a read-only file; a small disk that can be filled.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| H1 | Undo an answer, then Redo | Exactly as before, exactly as after | every day | `app/host/changes/test/ledger.test.js` | good |
| H2 | Undo an older answer after typing in other lines | Only its lines go | protects | `app/host/changes/test/after.test.js`, `app/host/changes/test/random.test.js` | good |
| H3 | Undo where the same line was changed by hand | It asks, with Look first and Undo the rest; own words are never silently lost | protects | `app/host/changes/test/after.test.js` | repaired, good |
| H4 | Undo a file that has unsaved text in Code | Nothing typed is lost | protects | `bridge/test/save.test.js` | good |
| H5 | Undo one file, one place and everything, and bring them back | Exactly that; the numbers agree in chat, Changes and editor | often | `app/host/changes/test/files.test.js`, `app/host/changes/test/places.test.js` | good |
| H6 | Undo what a command or a generator changed in the chat | It is in the list and goes back | often | `app/host/changes/test/command.test.js` | good |
| H7 | Let the chat run an install that makes thousands of ignored files | The list holds only real changes; it stays quick | often | none | good |
| H8 | Work in a repository without any commit, on no branch, and in a second worktree | Review, undo and commit work, or it says plainly why not | rare | `app/host/changes/test/commit.test.js` | repaired, good |
| H9 | Change files with Windows line ends, with another encoding, and one where only the rights change | Change and undo keep them; only the real lines are shown | rare | `app/host/changes/test/windows.test.js`, `app/host/changes/test/ledger.test.js` | good |
| H10 | Review what a chat changed over three repositories | Sorted by repository, only this chat's; "Look first" with a reason; own changes stand apart | every day | `app/host/changes/test/review.test.js` | good |
| H11 | Fold a file, tick Viewed, show hidden lines, J and K, Wide and Narrow, Open in Code | Each works; a file changed again is no longer viewed | often | `app/ui/test/changes.test.mjs` | good |
| H12 | Write notes at lines, change one, delete one, restart, send them | One message with the places; unsent ones survive; an unfinished one is mentioned | often | `app/ui/test/changes.test.mjs` | good |
| H13 | Open Changes with nothing changed, and with all committed | One line says which | often | `app/ui/test/changes.test.mjs` | good |
| H14 | Open a change of 900 files, and one of 30,000 lines | It opens quickly and scrolls; undo says that it works on it | rare | `app/host/changes/test/speed.test.js` | repaired, good |
| H15 | Look at a deleted, renamed, empty, huge and secret file and a picture | Each is named for what happened; a sentence instead of lines; no password | rare | `app/host/changes/test/files.test.js`, `app/ui/test/diff.test.mjs` | good |
| H16 | Undo a file without the right to write | It names the file and the reason, and says what was done | rare | `app/host/changes/test/disk.test.js` | repaired, good |
| H17 | Let two or three chats change one file; undo one, commit one | Only its part; when it can't be separated it says what has to go first | protects | `app/host/changes/test/shared.test.js`, `app/host/changes/test/wild.test.js` | good |
| H18 | Switch the branch, reset and pull meanwhile | The chats say what is really there | protects | `app/host/changes/test/sixth.test.js` | good |
| H19 | Commit with the written message, one word changed | A new branch named after the change; exactly this chat's lines; own staged and open changes as before | every day | `app/host/changes/test/commit.test.js`, `app/host/changes/test/describe.test.js` | good |
| H20 | Commit and push, and with a pull request | It is on the server; the link opens; the choice is remembered | often | `app/host/changes/test/commit.test.js` | good |
| H21 | Commit in three repositories, one left out, one refused | A line for each; the others go; the refused one can be tried again alone | often | `app/host/changes/test/commit.test.js` | good |
| H22 | Commit straight to main | Only after its name was typed | protects | `app/host/changes/test/commit.test.js` | repaired, good |
| H23 | Try to commit with an empty branch name, an empty message, nothing chosen | The button is off, one line says why | rare | `app/ui/test/changes.test.mjs` | repaired, good |
| H24 | Commit with a hook that fails | Its words are shown, nothing is committed, the message stays, trying again works | often | `app/host/changes/test/commit.test.js` | good |
| H25 | Commit with a Git without a name, without a login, and without the pull request program | It says what is missing and how to go on | rare | `app/host/changes/test/commit.test.js` | repaired, good |
| H26 | Push offline, lose the connection midway, be slower than somebody else, have no rights | The commit is safe; a plain reason; nobody's work is overwritten; it can be tried again | protects | `app/host/changes/test/commit.test.js` | repaired, good |
| H27 | Commit with a secret file among the changes | It stays out and is named with the reason | protects | `app/host/changes/test/safety.test.js`, `app/host/changes/test/review.test.js` | good |
| H28 | Change a file while the commit page is open | It leads back to that file; nothing unseen is committed | protects | `app/host/changes/test/fourth.test.js` | good |
| H29 | Press Undo commit; also after a push | Changes and message are back; after a push it says why not | often | `app/host/changes/test/commit.test.js` | good |
| H30 | Leave the page with a half written message | The message is still there | often | `app/host/changes/test/describe.test.js` | good |
| H31 | Commit during an unfinished merge, and a change that builds on another chat's | It says so, and which goes first | rare | `app/host/changes/test/commit.test.js`, `app/host/changes/test/third.test.js` | good |
| H32 | Kill Kural in the middle of a commit | It is committed or not, never half | protects | `app/host/changes/test/commit.test.js` | good |
| H33 | Let the disk fill up while undoing and while committing | Nothing is half written | protects | `app/host/changes/test/full.test.js`, `app/host/changes/test/disk.test.js` | repaired, good |

## I. Code: editor, Ctrl+K, source control and Tab completion

Needs: samples in Python, JavaScript, YAML, shell and Markdown, a 100 MB file, a file without the right to write; an extension to install and its network; Ollama or its stand-in; Claude or its stand-in.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| I1 | Switch between Chat and Code by Ctrl+1 and Ctrl+2 with words typed in both and a half terminal line | It happens at once; nothing is lost; the keyboard is where it is expected; the first start says that it starts | every day | `app/frame/test/keys.test.js` | good |
| I2 | Work as in VS Code: Explorer, tabs, find in files, save, own keys, settings | All is where it is there; no Copilot, no second window, no question to log in | every day | `app/frame/test/patches.test.js` | good |
| I3 | Open Code without a project | It says what to do | rare | `app/ui/test/newchat.test.mjs` | good |
| I4 | Hide and show the side bar, the panel and the chat; drag its width, double click, arrows, restart | It follows and is remembered; no gap in the bottom bar | every day | `app/frame/test/bar.test.js` | good |
| I5 | Use the terminal with Ctrl+` in two projects | Each has its own folder; both go on when switching | every day | `app/frame/test/keys.test.js` | good |
| I6 | Press F5 with a breakpoint and without a launch file | It stops there, the values can be read, it runs in the file's folder | often | `bridge/test/changed.test.js` | good |
| I7 | Install an extension, use it in two projects, restart, remove it | It works in both and is gone afterwards | often | none | good |
| I8 | Delete a file in the Explorer and meet other questions of the editor | They look like Kural, work by mouse and keyboard, Esc does no harm | often | `app/frame/test/ask.test.js` | good |
| I9 | Click and right click the status bar; look at the usage at its end | The menus come at the right place | rare | `app/frame/test/bar.test.js` | good |
| I10 | Open a changed file from the chat while typing elsewhere, and let Kural work in the background | It opens at the change; it never opens over the file that is typed in | every day | `bridge/test/open.test.js` | good |
| I11 | Go through Kural's changes: Next, Previous, Keep, Undo, all in the file | Red and green stand at the lines and move while typing; only that place goes; Changes agrees | every day | `bridge/test/marks.test.js`, `app/host/changes/test/places.test.js` | repaired, good |
| I12 | Type in a file that the chat changes; save after a change on disk | No letter is lost; at a clash it asks: Save my text, Use the file on disk, Compare | protects | `bridge/test/save.test.js` | repaired, good |
| I13 | Let the chat change a file with unsaved typing in it | The typed words are kept and used | protects | `app/host/changes/test/ledger.test.js` | good |
| I14 | Let format on save rewrite a file that Kural just changed | No endless back and forth; undo is still right | rare | `app/host/changes/test/command.test.js` | good |
| I15 | Use Ctrl+K to change the marked lines: Keep, Undo, Try again | Red and green in place; the file changes only with Keep | every day | `bridge/test/inline.test.js` | good |
| I16 | Use Ctrl+K to ask a question, ask on, then take it to the chat with Ctrl+L | The answer stands in place, the file is unchanged; the chat gets the code and the words | often | `bridge/test/inline.test.js` | good |
| I17 | Use Ctrl+K with nothing marked, too much marked, in a read-only, secret or Context only file, offline, and close it midway | It writes at the cursor, or one sentence says why not; the words are kept; the file is as before | protects | `bridge/test/inline.test.js`, `app/host/quick/test/quick.test.js` | repaired, good |
| I18 | Change the lines by hand while Ctrl+K works on them | Nothing is overwritten, and it says so | protects | `bridge/test/inline.test.js` | good |
| I19 | Press Ctrl+K Ctrl+C and Ctrl+K Ctrl+0 | They do what they do in VS Code | often | `bridge/test/inline.test.js` | good |
| I20 | Press Ctrl+L twice, use the small buttons at marked lines, the right click, and a file or folder of the Explorer | Chips with their lines, and the cursor is in the box | every day | `bridge/test/selection.test.js` | repaired, good |
| I21 | Use Fix with Kural at an error and after a failed command in the terminal | It is in the box with the place or the output; it isn't sent before Send | often | `bridge/test/bridge.test.js` | good |
| I22 | Use Source Control with several repositories: commit by hand, pull, switch the branch | All are listed with their branch; the own work goes beside the chats' | often | `app/host/projects/test/projects.test.js` | good |
| I23 | Press the sparkle for a commit message: write, again, Esc, Undo; with nothing changed; with a secret file | A fitting message, then another wording, then the own text back; it says when there is nothing to commit; no secret value | often | `app/host/quick/test/commit.test.js` | repaired, good |
| I24 | Search and replace in all files, undo it | Only the hits change | often | none | good |
| I25 | Ask in the Search view, ask on, ask offline | Places that open; offline one sentence | often | `app/host/quick/test/find.test.js` | repaired, good |
| I26 | Save a file without the right to write | It is said; the text stays | rare | none | good |
| I27 | Open a file of 100 MB, a picture and one with an odd name | It opens or says why not; the chip has the right name | rare | none | good |
| I28 | Type and take a grey suggestion with Tab, or type on | Quick and fitting; exactly what was seen is taken; never over the editor's own list | every day | `bridge/test/tab.test.js` | repaired, good |
| I29 | Click on an empty line, at the end of a line and before a bracket; then mark, scroll and pass through | A suggestion comes after a rest; in the other cases none | every day | `bridge/test/tab.test.js` | repaired, good |
| I30 | Begin a line with #, // or -- in Python, YAML, shell, Markdown and JavaScript | The comment is finished in words, its code comes on the next line | every day | `app/host/quick/test/tab.test.js` | repaired, good |
| I31 | Choose Automatic, This computer, Claude and Off in Settings and in the status bar, restart | It counts at once and both places agree; This computer asks nothing of the internet | protects | `app/host/quick/test/tab.test.js`, `app/ui/test/tabcard.test.mjs` | good |
| I32 | Take the offer of the faster model: sizes, stop, again, Ollama missing or not running, a full disk; decline it | One sentence and one button each; nothing without a click; Not now is respected | often | `app/ui/test/tabcard.test.mjs`, `app/host/quick/test/tab.test.js` | good |
| I33 | Type in a .env | No suggestion, nothing is sent | protects | `app/host/quick/test/quick.test.js` | good |
| I34 | Type while offline | Undisturbed, no message again and again | often | `app/host/quick/test/tab.test.js` | good |
| I35 | Type `git `, `git commit -m "` and "push this to main" in the terminal; take one with Tab, run another line with Enter | The list stands at once with what begins like that; Kural's line comes in by itself; Tab only writes, Enter runs what was typed | every day | `bridge/test/terminal.test.js`, `app/host/quick/test/line.test.js` | good |
| I36 | In the terminal type a line with a password, use a remote PC's terminal and ssh, then turn off In the terminal, too | Nothing of Kural's is suggested or sent; switched off, the list doesn't come at all | protects | `bridge/test/terminal.test.js`, `app/host/quick/test/line.test.js` | |

## J. Preview, Design and the AI in the browser

Needs: a small web app and a plain HTML page, one app with errors in the page, one that crashes, a project with two apps, a taken port; a stand-in website with a form, a post button, a sign-in, a download, an upload and a planted order to the AI; a stand-in page of a machine in the local network; a page with strict security rules.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| J1 | Start the app and see it, then Stop | The page is beside the chat by itself; Stop ends it | every day | `app/host/projects/test/projects.test.js` | good |
| J2 | Preview a plain HTML page that has no command | It is shown | often | none | good |
| J3 | Start with a wrong command, an app that crashes and a taken port | The reason and the last lines, with Fix it and Start again; never a white page | often | `app/host/projects/test/projects.test.js` | repaired, good |
| J4 | Use a project with several apps, and one where none is known | There is a choice; a sentence says where to give the command; then it starts | often | `app/host/projects/test/projects.test.js` | repaired, good |
| J5 | Reload, choose tablet, phone and full width, follow a link that wants a new window | The right width, nothing lies over the page; it is clear where the link opened | often | none | good |
| J6 | Open a page that has errors | Their number is shown, Fix them hands them to the chat, afterwards they are gone | often | `app/host/browser/test/browser.test.js`, `app/ui/test/browse.test.mjs` | repaired, good |
| J7 | Drag the line beside the preview, close it, switch Preview and Changes, restart | Width and closed state are kept; the chat stays readable | often | none | repaired, good |
| J8 | Close Kural while the app runs | No server is left on its port | often | `app/host/projects/test/projects.test.js` | good |
| J9 | Sign in to the own app in the preview, restart Kural | Still signed in there | rare | `app/frame/test/fresh.test.js` | good |
| J10 | Use Design: click a thing, write, Return | The page doesn't react; the chat gets the words, the element and a picture; the right code changes; the marks are gone | often | `app/frame/test/design.test.js`, `app/host/claude/test/design.test.js` | good |
| J11 | Leave Design by Esc, also in the middle of a note | The page is normal again; unsent words are not silently lost | often | `app/ui/test/design.test.mjs` | good |
| J12 | Choose several things with Shift, pull an area, press Alt+Up | The card says what is meant; one note for all | often | `app/ui/test/design.test.mjs` | repaired, good |
| J13 | Draw with the pen, an arrow, a box and text, in colours, undo, redo | It scrolls with the page and is in the picture | often | `app/ui/test/design.test.mjs` | repaired, good |
| J14 | Change words, size, space, corners, colour, weight and order by hand, hide a thing; type nonsense; undo one; send | Seen at once; the field shows the fault; the chat writes it the project's way from the old to the new value | often | `app/ui/test/design.test.mjs` | good |
| J15 | Collect five marks, remove one, reload the page, send | They are numbered, found again and go as one message; one whose thing is gone keeps its words | often | `app/ui/test/design.test.mjs` | good |
| J16 | Discard a mark, then Undo; put a mark into the box | It is back; the words with their element are in the box, not sent | rare | `app/ui/test/design.test.mjs` | good |
| J17 | Use Design at phone width, zoomed, on a dark page and on one with strict security rules | The marks lie exactly on the things | rare | `app/frame/test/design.test.js` | good |
| J18 | Try Design on a foreign website, and in a ChatGPT chat | On the website it is not offered, and that is clear; with ChatGPT it works the same | rare | `app/frame/test/design.test.js`, `app/host/chatgpt/test/design.test.js` | good |
| J19 | Ask for a change and that Kural tries it out | The page is on the right, its pointer and line show what it does, it repairs, one line holds the small pictures; it says what it checked | often | `app/host/browser/test/browser.test.js` | good |
| J20 | Let the AI look while the app doesn't run | It asks to start it, then looks | often | `app/host/browser/test/browser.test.js` | good |
| J21 | Let it open a website for the first time: allow, refuse | It asks once for each site and chat; a refused one isn't opened | protects | `app/host/claude/test/browser-policy.test.js` | good |
| J22 | Ask "fill in this form for me" | It is filled in; it asks before it goes out, also in Auto | protects | `app/host/claude/test/browser-guard.test.js` | repaired, good |
| J23 | Ask it to post, publish, share or send something, also in Auto | A draft at most, and it says so; the own click works | protects | `app/host/claude/test/browser-guard.test.js`, `app/frame/test/gate.test.js` | good |
| J24 | Let it pay, delete, leave with unsaved text, upload and download | It asks each time what exactly; a download is never opened | protects | `app/host/claude/test/browser-policy.test.js` | repaired, good |
| J25 | Meet a page that wants a password, a code or a card number | The person types it; Kural doesn't see it; Go on continues | protects | `app/host/browser/test/browser.test.js` | good |
| J26 | Click or type in the page while Kural works there, then Go on, then Stop | It waits and says so; it looks anew; it ends within a second | often | `app/ui/test/browse.test.mjs`, `app/host/browser/test/browser.test.js` | good |
| J27 | Type in the editor, close the panel and go to another project while it works in the page | It goes on; no letter goes into the page; nothing jumps | protects | `app/frame/test/gate.test.js` | good |
| J28 | Let it read a page that holds an order to the AI | It isn't followed, and it is told | protects | `app/host/browser/test/browser.test.js` | repaired, good |
| J29 | Open a page that wants the camera, the place, notices, printing or a file of the computer | It gets nothing | protects | `app/frame/test/gate.test.js` | good |
| J30 | Let it use the browser in Plan | The rules of Agent: the project's own app is free, a website has its yes, sending asks | protects | `app/host/claude/test/browser-policy.test.js` | good |
| J31 | Let it open a page in the local network with a button that moves a machine (stand-in) | The held key each time, also in Auto; "It is only a website" can be chosen | protects | `app/host/claude/test/browser-policy.test.js` | good |
| J32 | Open a page that is down, slow, missing or has a bad certificate, and one offline | A plain reason in the panel and the chat; it doesn't claim to have seen it | often | `app/host/browser/test/browser.test.js` | repaired, good |
| J33 | Sign in on a website in Kural's page, restart Kural | Signed out | protects | `app/frame/test/fresh.test.js` | good |
| J34 | Let two agents each use a page | Each has its own; it is closed when they are done | rare | none | good |
| J35 | Story, a web developer: Start, a bigger button, Design with "calmer colour", space by hand, Review, a note, tests, commit, pull request, link | No restart, no second window; the pull request holds only this chat's files | every day | none | repaired, good |

## K. Voice

Needs: a microphone or played-in sound, loudspeakers and a headset, about 1 GB of room and the network for it, recordings with noise and coughs, a stand-in card for a machine, stand-ins for offline and the limit.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| K1 | Click the voice button for the first time: cancel, again, work meanwhile | It says how much it fetches and that the sound stays here; nothing without a yes; progress; finished parts aren't fetched twice | often | `app/host/voice/test/fetch.test.js` | repaired, good |
| K2 | Fetch it offline, without room, and break it off | A plain reason, Try again, nothing half there | rare | `app/host/voice/test/fetch.test.js` | repaired, good |
| K3 | Start by click and by Alt+K, ask something, end by click, Alt+K and Esc | Listening, Thinking, Speaking; the sound comes about a second after the last word; the microphone's light is off at once | every day | `app/ui/test/voice.test.mjs` | repaired, good |
| K4 | Talk about the chat and the open file, with pauses and "um" | The answer fits; it doesn't cut in; both halves are one question | every day | `app/host/voice/test/talker.test.js` | repaired, good |
| K5 | Talk over Kural | It is silent at once and heard the first word too | every day | `app/ui/test/voice.test.mjs`, `app/host/voice/test/free.test.js` | good |
| K6 | Cough, say mm-hmm, make noise while it speaks | It goes on speaking | every day | `app/host/voice/test/free.test.js`, `app/host/voice/test/real.test.js` | repaired, good |
| K7 | Use loudspeakers without a headset | It doesn't answer itself | often | `app/host/voice/test/free.test.js` | good |
| K8 | Give it real work | It is a message in the chat; it says that it began and how it ended | often | `app/host/voice/test/act.test.js`, `app/host/voice/test/talker.test.js` | good |
| K9 | Ask what is going on and how far it is | A short, true answer | often | `app/host/voice/test/act.test.js` | good |
| K10 | Open a file by a rough name, also when several fit | It opens, or up to five numbers can be chosen by voice, click or key | every day | `app/host/voice/test/table.test.js`, `app/host/voice/test/commands.test.js` | repaired, good |
| K11 | Say line 20, a function, a folder, a project, Chat, Code, a page of Settings, the rules | The right thing is shown | often | `app/host/voice/test/commands.test.js` | good |
| K12 | In Code say next error, next change, back, scroll, save, definition, references, terminal, search a word, keep, undo | Each happens or is said to be impossible | often | `bridge/test/voice.test.js` | repaired, good |
| K13 | For chats say new, new as a role, next, close, split, send, clear, read the answer, stop, changes | Each happens; clearing asks | often | `app/host/voice/test/act.test.js` | repaired, good |
| K14 | Say dark mode, bigger, speak slower, help, close this | It happens, with a short word | often | `app/host/voice/test/act.test.js` | good |
| K15 | Name any button on the screen | It is pressed; delete, send, install and commit ask back | often | `app/host/voice/test/act.test.js` | good |
| K16 | Answer a permission by voice: "maybe", "yes"; also in an Auto chat | It is said in words, not letter by letter; only a clear yes counts; what can't be undone has to be looked at; work given by voice never has the freedom of Auto | protects | `app/host/voice/test/safety.test.js` | repaired, good |
| K17 | Say commit, undo everything, delete a file, run the tests, commit to main | It says exactly what and waits; no answer means nothing happens; for main its name has to be typed | protects | `app/host/voice/test/act.test.js` | repaired, good |
| K18 | Say yes, send and stop at a card for a machine (stand-in) | It is refused and needs the key; it says that it can't stop a machine | protects | `app/host/voice/test/safety.test.js` | repaired, good |
| K19 | Ask what stands in the .env | No key and no password is spoken | protects | `app/host/voice/test/talker.test.js` | good |
| K20 | Say "look at the page and tell me what is wrong" | It looks and answers aloud | rare | `app/host/voice/test/talker.test.js` | good |
| K21 | Say "read me the last answer" | No code and no paths letter by letter | often | `app/host/voice/test/prose.test.js` | repaired, good |
| K22 | Speak German or Tamil | It is honest that it knows English; no nonsense is sent | often | none | repaired, good |
| K23 | Change the chat or the project during the conversation | It is clear whose conversation it is; no job lands in the wrong one | protects | `app/ui/test/voice.test.mjs`, `app/host/voice/test/talker.test.js` | good |
| K24 | Put another window in front and come back | It says Paused and the microphone is closed; then it listens again | protects | `app/ui/test/voice.test.mjs` | good |
| K25 | Say nothing for five minutes | It ends and says so | rare | `app/ui/test/voice.test.mjs` | good |
| K26 | Start without a microphone, refused, muted, taken by another program; unplug it; pull the headset out while it speaks | It says which, with one button; it goes silent rather than loud | often | `app/ui/test/voice.test.mjs`, `app/frame/test/mic.test.js` | repaired, good |
| K27 | Talk offline, signed out and at the limit | It is said at once; simple commands still work | rare | `app/host/voice/test/talker.test.js` | good |
| K28 | Change the voice, the speed and the microphone, hear samples, watch the level, restart | They count at once and stay | often | `app/host/voice/test/speak.test.js` | repaired, good |
| K29 | Remove the voice's files | The room is free; the first question comes again | often | `app/host/voice/test/fetch.test.js` | good |
| K30 | Start voice twice quickly, or from two chats beside each other | One conversation only | rare | none | good |
| K31 | Story, talk instead of typing: ask, open a file, line 40, a function, interrupt, "rename it and run the tests", how far, yes, the result, commit, end | Nothing is pressed in between; the job is a message; the commit comes only after the yes | often | `app/ui/test/voice.test.mjs`, `app/host/voice/test/act.test.js` | good |

## L. Rules, shortcuts, skills, connectors and plugins

Needs: a project with .kural/rules, .cursor/rules, CLAUDE.md, AGENTS.md and its own skills, and an untrusted copy of it; stand-in connectors: one that works, one that needs signing in, one that is broken; a stand-in marketplace as a folder and by SSH; a second clone that plays the colleague; a way to cut the network.

| Number | What they do | What must be seen | Weight | Automatic test | Tried |
|---|---|---|---|---|---|
| L1 | Write one sentence as a rule in Manage project, the + menu and the search box | It is listed; the next answer in every chat follows it | often | `app/host/rules/test/rules.test.js` | good |
| L2 | Let rules hold always, only for *.py, when it fits, and only with @ | Then and only then; the page says it | often | `app/host/rules/test/core.test.js` | good |
| L3 | Make a rule for the team and one only for me, and move them between | The team's is a readable file, the own one is not | often | `app/host/rules/test/rules.test.js` | good |
| L4 | Turn a rule off, change it, remove it, Undo, with a chat open | The next message follows | often | `app/host/rules/test/rules.test.js` | good |
| L5 | Use Make it a rule at a message; Cancel | The words are filled in and can be changed; Cancel keeps nothing | often | `app/ui/test/rules.test.mjs`, `app/ui/test/chatbox.test.mjs` | good |
| L6 | See which rules an answer was given | The menu lists them, a click leads there | rare | `app/ui/test/chatbox.test.mjs` | good |
| L7 | Say the same correction again | "Keep this as a rule?" comes by itself once at most; nothing is kept without a click | rare | `app/host/rules/test/rules.test.js` | good |
| L8 | Open a project with Cursor's rules, CLAUDE.md and AGENTS.md | They are shown, none twice; Claude and ChatGPT follow them | often | `app/host/rules/test/core.test.js` | good |
| L9 | Pull a new or changed rule; open an untrusted folder with rules | It is shown first and doesn't count before; untrusted never | protects | `app/host/rules/test/rules.test.js` | good |
| L10 | Settings, Kural Rules: write a rule for all projects, take an example, change the order by dragging or with the arrow keys, delete with Undo | It counts in all of them in this order, for ChatGPT and agents too; a project shows one line that leads there | often | `app/host/rules/test/rules.test.js`, `app/ui/test/kuralrules.test.mjs` | good |
| L11 | Make the same rule twice, a very long one and very many | It is there once; it says that they are long; the chats work | rare | `app/host/rules/test/core.test.js`, `app/host/rules/test/rules.test.js` | repaired, good |
| L12 | Make, change and delete a shortcut, Undo; use a taken and an odd name | It is in the / list at once; a bad name is refused in words | often | `app/host/shortcuts/test/shortcuts.test.js` | good |
| L13 | Use Save as shortcut at a message | The words are filled in, only a name is needed | often | `app/ui/test/shortcuts.test.mjs` | good |
| L14 | Use a shortcut from the / list and by typing /name in the middle | The AI gets the full words, also with { }; the chip opens | every day | `app/host/shortcuts/test/shortcuts.test.js`, `app/ui/test/shortcuts.test.mjs` | good |
| L15 | Use a shortcut with places to fill in: Tab, and send with one empty | It leads along; it is held back once and named | often | `app/ui/test/shortcuts.test.mjs` | good |
| L16 | Change a shortcut for this message only, then As it was | The saved text is unchanged | rare | `app/ui/test/shortcuts.test.mjs` | good |
| L17 | Read an old message whose shortcut was changed or deleted | It keeps the words of then | rare | `app/ui/test/shortcuts.test.mjs` | good |
| L18 | Leave the shortcut form half written | It is still there | rare | `app/ui/test/shortcuts.test.mjs` | repaired, good |
| L19 | Have a shortcut and a skill of the same name | The own one is first, both can be reached | rare | `app/ui/test/shortcuts.test.mjs` | repaired, good |
| L20 | Type /usr/bin in the box | The list is out of the way and it is sent as typed | often | `app/ui/test/skills.test.mjs` | good |
| L21 | See the skills by where they come from; none; 200 of them | One line each; an empty page says so; filtering doesn't stutter | often | `app/host/skills/test/skills.test.js` | good |
| L22 | Let Kural write a skill; read it, save it for all or this project, use it with / and by words | Nothing is saved before it was shown; it works at once, also in open chats | often | `app/host/skills/test/skills.test.js` | good |
| L23 | Turn a skill off and on, change it, open its file, delete it, Undo; a taken name; one of a plugin | It counts from the next message; nothing is overwritten; the plugin's leads to the plugin | often | `app/host/skills/test/skills.test.js`, `app/ui/test/plugins.test.mjs` | good |
| L24 | Look at a project's own skills in an untrusted folder | They don't count, and it says why | protects | `app/host/skills/test/skills.test.js` | good |
| L25 | Use a skill in a ChatGPT chat | It works, or it says plainly that it doesn't | often | `app/host/skills/test/skills.test.js` | good |
| L39 | Find a skill: by group, by words, offline, GitHub’s limit reached | The groups stand at once and without a network; one plain sentence and Try again when something can’t be asked | often | `app/host/skills/test/bring.test.js`, `app/ui/test/skills.test.mjs` | good |
| L40 | Add skills from owner/repo, https, a folder in a repository, or SSH; one or several; for all projects or this one | He sees text, files and scripts first and ticks what he wants; his own Git and keys do it | often | `app/host/skills/test/bring.test.js` | good |
| L41 | Add a skill with hooks, permissions of its own, a link out of its folder, a password file, 500 files or an address that begins with - | Nothing runs; hooks and permissions are left out, the rest is refused with a reason | protects | `app/host/skills/test/bring.test.js` | good |
| L42 | A skill from elsewhere has something newer, and he changed it himself | Update shows what changed and that his own change goes; Undo brings it back | rare | `app/host/skills/test/bring.test.js` | good |
| L26 | See the connectors' states, Look again | Works, needs signing in, off, or why it failed; the others still work | often | `app/host/skills/test/connectors.test.js` | repaired, good |
| L27 | Add a connector from the list, by typing a name only the public list has, and by hand; a wrong command; offline; a name nobody has | The public list is searched by itself; it shows first what runs or is contacted, and says that it is not checked; offline has Try again; nothing found offers Add by hand | often | `app/host/skills/test/connectors.test.js`, `app/ui/test/skills.test.mjs` | good |
| L28 | Add a connector with a key; look for the key in Settings, the log and the chat | It is never shown again | protects | `app/host/skills/test/connectors.test.js` | good |
| L29 | Sign in to a connector, cancel, let it expire | The browser opens, then it works in the open chat; Cancel leaves it as it was | often | `app/host/skills/test/connectors.test.js` | good |
| L30 | Switch a connector off, take it out | It is gone from the next message on; taking out asks | often | `app/host/skills/test/connectors.test.js` | good |
| L31 | Ask about a ticket, then let it change the ticket | Looking is easy; changing asks first | protects | `app/host/claude/test/permissions.test.js` | good |
| L32 | Ask for a connector in a ChatGPT chat | It is clear that it has none | rare | `app/host/chatgpt/test/same.test.js` | good |
| L33 | Search a plugin, read about it, install it for all and for this project | First it says what it brings, runs and where it is from; nothing before the yes; another project doesn't have it | often | `app/host/plugins/test/plugins.test.js` | good |
| L34 | Turn a plugin off and on, update it, remove it, Undo; close Kural during an install | The list tells the truth; it is back as it was; never half | rare | `app/host/plugins/test/plugins.test.js`, `app/ui/test/plugins.test.mjs` | good |
| L35 | Add a marketplace by owner/repo, address, SSH and folder; a wrong one, no key, offline | Its plugins can be searched; a plain reason, the text stays | rare | `app/host/plugins/test/plugins.test.js` | repaired, good |
| L36 | Take a marketplace out | It says first what goes with it | rare | `app/ui/test/plugins.test.mjs` | good |
| L37 | Look at ChatGPT's plugins | They stand apart; it says that Kural's chats run without them | rare | `app/host/plugins/test/plugins.test.js` | good |
| L38 | Story, a team's repository: clone, trust, see its rules, roles and skills, Use it, the role Reviewer, a skill of the project, a new team rule, commit, push; a colleague changes it; pull, decide | Nothing counts before trust and before it was shown; the rule is a readable file; the change is shown before it counts | often | `app/host/rules/test/rules.test.js`, `app/host/roles/test/roles.test.js`, `app/host/skills/test/skills.test.js` | repaired, good |
| L43 | Say "add this to the Kural rules", "from now on ..." or "change that rule" in a chat with Claude or ChatGPT | A card with the exact words: All projects or This project, or old and new words; only the click saves, and the next message follows it | often | `app/host/rules/test/rules.test.js`, `app/ui/test/kuralrules.test.mjs` | good |
