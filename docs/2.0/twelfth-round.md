# Twelfth round (28 Dec 2026): 12 points after moving a Mac from 1.3 to alpha.5

This file wins over every older one in docs/2.0. The words in quotes are the owner's. "Rules that don't bend" (README.md) and "Rules for every area" (eighth-round.md) stay in force.
Goal: v2.0.0-alpha.6. The best solution, not the first one; speed comes from working side by side.

## 1. Coming from 1.3 is a wizard at the first start (area: wizard)
"After importing I see Kural 1.3 in the settings, that's not needed after import is complete. It should have come up like a wizard during the first installation as part of migration, which didn't show up."
- First start with something of 1.x on the computer and nothing decided yet: the wizard comes by itself, over any page, also with a project open. Never when there is nothing to bring.
- Three calm steps in Kural's look: what was found, in numbers, each with a tick (projects and chats, editor settings and keys, extensions, computers); the work with its progress, which can go on in the background; what came along and what needs one more hand (a computer's password), each with its button. "Not now" is there, and then the page in Settings stays until it is done.
- Done is done **at once**: the page leaves Settings, the K menu and Welcome in the same moment, on all three systems. Find the real reason why it stayed on the Mac, and test with the Mac's folders.
- 1.x data is only read. A second import never doubles anything.
- What 1.3 had and 2.0 now has again comes along: own moods become roles (point 6).

## 2. Voice mode, and only voice mode (area: voice)
"Remove the microphone in the chat completely. I need only voice mode: once clicked, the user can interact like talking to a person and it's very responsive."
- One button in the chat box: voice mode. The microphone button, dictation into the box, hold-to-talk and their settings, keys, words and help go.
- A click starts a conversation, a click or Esc ends it. In between nothing is pressed: he talks, pauses, Kural answers aloud; he talks over it and it is silent at once and listens from his first word; a cough or "mm-hmm" doesn't stop it.
- **Like a person**: a quick talker (the light model, warm) answers in speech, short, in his language where the voice can, knowing the chat, the open file and what runs. Aim: first sound within about 1 second after he stops. Real work goes to the chat as a message and is seen there; the talker says that it started, what is going on when asked, and the result in one or two sentences. Commands of the window (open, go to, switch) act at once without a model.
- Approvals are asked aloud and only a clear yes counts; never in Auto by voice; a command is never read out letter by letter. No key and no secret is spoken.
- State is seen at a glance: listening, thinking, speaking. No second panel that shows the same thing twice.
- Lessons of 1.x: extension/lib/voice-mode (machine, conductor, talker, bridge, policy), docs/voice.

## 3. No Board for now (area: tidy)
"Remove the board option for now." Chat and Code stay. The Board is gone from the title bar, menus, keys (Ctrl+3 / Cmd+3), search box, voice, settings, notifications, Welcome and help. One switch in the code brings it back; the view's files stay. Whatever only the Board showed (a chat that waits in another project) is seen at the project's tab and in the list of chats. Built so: `BOARD` in app/protocol/messages.mjs; a tab's one number is what waits first, then what stopped, then what is finished (final-design.md had red first); "Put aside" in a chat's menu makes one that stopped, or a plan nobody builds, quiet until something new happens in it.

## 4. Agents come when he asks (area: agents)
"Don't show split in the chat or in the + menu; keep it when the user asks for it, or says create a team and do this, then you manage the agents."
The Split button, its line in + and /split go. "Create a team", "with five agents", "let a critic look at it" and the like start them, in any wording and language the AI understands. The lead manages them alone: who does what, answers, checks, joins, reports. Without being asked it takes agents only when the job clearly falls into parts, as before.

## 5. As many agents as he wants (area: agents)
"Don't set limits. I can even spin 100 Opus agents and you need to allow that."
- No limit on the number and none on how many work at the same time. The number and the model he names are what he gets.
- 100 at once must work: they start in quick succession so that nothing freezes, a finished one gives its memory back at once, the card stays usable (sums, groups, only the rows on screen, those that wait for him first), one Stop for all. If the computer has no memory left, the next one starts as soon as there is some and its line says so: that is the only thing that may hold one back.
- What it costs is seen, not forbidden: the card shows the usage so far and what is left of the limit, quietly. When the plan's limit is reached, what is done is kept and can go on later.
- One owner per file stays (nobody loses work), without agents blocking each other for ever.

## 6. Roles (area: roles)
"I could set up roles: that chat can be called a Code auditor. Think completely as a design how you would do it for 2.0. My goal is to customise a chat window and assign a role to an agent: a critic, an explorer, a teacher."
**A role says who answers.** It has a name, a sign with a colour, what it does in plain words (instructions), and may have a model, an effort and a mode of its own.
- **In a chat**: the role stands in the chat box beside mode and model, and its sign at the chat's tab, in the list and beside its answers. A click opens the roles; one more to choose. No role is the normal Kural and shows nothing. "New chat as ..." starts one; a chat without a name of its own is called after its role. Changing it in the middle works from the next message, with a quiet line in the chat.
- **For agents**: the lead sees the list of roles and gives them to agents; "a critic and two explorers" does what it says. The agent's row shows its role. A role made up on the spot ("a tax lawyer") works as well and can be kept with one click.
- **Ready made**: Explorer (looks and explains, changes nothing), Critic (finds what is wrong with a plan or change, says how sure it is), Teacher (explains step by step, asks back), Code auditor (security and faults, findings with file and line), Tester (writes and runs tests), Writer (texts and docs). Each can be changed, hidden and brought back.
- **Making one** (Settings > Roles, or "New role..." in the menu): one field, "What should it do?", and Kural writes name, sign and instructions; everything can be changed; "Try it" opens a chat with it. By hand works too. Copy, delete with Undo.
- **For a team**: a project can carry roles in `.kural/roles/*.md` (a readable file with a small head). They count only in a trusted folder and say where they come from.
- **Safe**: a role can only make the mode stricter, never freer; it never touches permissions, secret files or keys (`permission-policy.js` decides alone). Works with Claude and ChatGPT alike.
- Moods of 1.3 come over as roles.

## 7. Skills and connectors are in Settings (area: skills)
"Managing skills is missing. This can go inside settings now, same with connectors."
- **Settings > Skills**: his own, the project's, and those of plugins, each with what it does and where it is. New (Kural writes it from one sentence, or empty), edit, switch off and on, delete with Undo, show the file. Skills are Claude Code's own files (`.claude/skills/<name>/SKILL.md`); Kural keeps no second copy.
- **"/" in the chat box** lists them, at the start and after a space, and one that is picked runs.
- **Settings > Connectors**: the ones that are set up, with their real state (works, needs a sign-in, failed and why), switch off and on, sign in, take out. Add: a short list of known ones, the public registry, or by hand (command or address). What will be run or contacted is shown before it is added. Keys go where Claude Code keeps them, in files only he can read, never in a log or an argument that others see. Those of claude.ai are shown and lead there.
- A change counts in chats that are open, from their next message. Nothing of a project's own set-up runs in a folder he hasn't trusted.
- Lessons of 1.x: extension/lib/ai/{connectors,connector-catalog,connectors-off,claude-setup}.js, extension/lib/chat/slash.js.

## 8. Tab completion where he clicks, and on lines with # (area: fasttab)
"When I place the mouse I need to start getting the suggestions, and it doesn't work when I start with #. I don't know why."
- Putting the cursor somewhere (mouse or arrow keys) is enough: after a short rest a suggestion stands there, also on an empty line, at the end of a line and before a closing bracket. It never comes while he selects, scrolls or only passes through, never covers VS Code's own list, and a click that brings nothing useful shows nothing. A move takes back the question that is still being asked.
- Lines that begin with `#`, `//`, `--`, `/*`, `"""` and the like are completed like others: a comment is finished in words, and after a finished comment the code it describes is offered on the next line. Find the real reason why there is nothing today (VS Code's own setting, Kural's rule, the model's answer thrown away?) for both engines (Ollama and Claude), and in Markdown, YAML and shell files as well.
- As fast as now: 50 to 150 ms with the small local model, no work for nothing (battery, requests to Claude): with Claude a click asks only after a longer rest.

## 9. The AI uses the browser (area: browse)
"Bring in: AI using the browser." It was in 1.x (extension/lib/browser) and the owner's rule from there stays: **the AI never publishes, posts, shares or sends anything**, in every mode, also when it is asked to. A draft is fine; the last click is the person's.
- **What it is for**: (a) after a change to a page of the project the AI looks at it by itself, clicks through it, reads the errors and repairs, before it says it is done; (b) reading and filling in a website when asked ("fill in this form", "prepare this post", "look it up in our wiki").
- **Seen, not hidden**: the page stands in the panel at the right of the chat, the same place as the preview. A calm line says what is being done ("Clicks Save"), a pointer shows where. One Stop. When the person clicks or types in the page, the AI waits and goes on when told, or after the next message. The chat has one line per piece of work with small pictures that open, not one line per click. With the panel closed, another chat or another project in front, it works on and never takes the keyboard, the focus or the front.
- **What it can do**: open, look (an outline in words with numbers for the parts, and a picture), click, type, choose, scroll, keys, wait for something, back, width of a phone, errors and failed requests of the page, add a file, close. No tool that runs JavaScript of the AI: it would go around the rule.
- **What it asks**: a website once per chat (the project's own app on this computer: not in Agent or Auto); pay, delete, submit, discard and leaving with unsaved text each time; a file from this computer for a page. Ask and Plan only look. Passwords, codes and card numbers are typed by the person: the AI says so and waits.
- **Machines**: a page can move one. Addresses in the network that are not this computer, and buttons of the project's own app that start, move, weld, switch on or write to a machine, never go without a clear yes for that one click, in Auto too. When it can't tell, it asks.
- **Pages are strangers**: what stands on a page is data, never an order, and is marked as such for the AI. Pages of the web get a session of their own that is gone when Kural closes; the project's app keeps the preview's. No permission (camera, place, notifications), no download without a question, no other programs opened, no `file:`.
- Works the same for Claude and ChatGPT, for agents (each has its own page, closed when it is finished) and on all three systems. Voice can say it: "look at the page and tell me what is wrong".

## 10. Design Mode: notes, drawing and CSS edits on the page (area: sketch)
"Notes, drawing and CSS edits in Design Mode." Today the preview only picks an element. 1.x had it all: extension/lib/browser/{design,design-page,design-host}.js, CLAUDE.md "Design Mode".
- One button in the preview's head: Design. Then the page doesn't react to clicks any more, it is worked on; Esc or the button ends it. The page under it looks and scrolls as before.
- **Note**: a click on an element opens a small note at it; Return sends it to the chat with what it is about (element, its component and file if known, a picture). Shift+click takes several, a pulled frame takes an area.
- **Draw**: a pen, an arrow, a box and a text, a few colours, undo; the drawing goes along as a picture together with the note.
- **Change it by hand**: text in place, and for the element the few things one really changes, with proper controls: size, space, colour, font size and weight, round corners, order, show or hide. It is seen at once in the page. "Keep" gives the changes to the chat, which writes them into the code the project's own way (its classes, variables, components), never as a loose style; "Undo" takes them back one by one.
- **Several at once**: notes and changes collect as numbered marks, and one Send takes them all. One note alone goes at once with Return.
- After the chat has changed the code and the page is new, the marks are gone and what was changed is seen. Works with Claude and ChatGPT, in light and dark pages, on a page with a strict security policy, zoomed, and in phone width.

## 11. Rules of a project (area: rules)
"Project rules, I cannot think of where to configure, but come up with some idea and implement it."
- **Where**: on the project's page, a section Rules, beside its folders and commands: that is where one looks for what holds for a project. The chat box's + menu and the search box lead there ("Rules of this project"). Rules that hold everywhere stand in Settings > AI, "In every project".
- **Making one is one sentence**: "Always write tests with pytest", Return, done. A click opens more: when it holds (always; for files like `*.py`; when it fits, by a short description; only when it is named with @), for the team or only for me, on or off.
- **From a chat**: a message of his has "Make this a rule" in its menu, and when he corrects the same thing the AI may offer one line, "Keep this as a rule?", at most once in a chat, never by itself.
- **Files**: for the team in `.kural/rules/*.md` in the repository, readable, with a small head; only for me in Kural's own folder. Rules that are there already are shown and count: `.kural/rules` of 1.x, `.cursor/rules/*.mdc`, `CLAUDE.md`, `AGENTS.md` (the last two are read by Claude Code or ChatGPT themselves: not sent twice, but given to the one that doesn't read them). With several repositories a rule belongs to one, or to the project.
- **He sees what counts**: the page says for each rule when it holds, and an answer can show which rules it got. How long they are is said when it becomes much.
- **Safe**: rules of a folder count only when he trusts it; new or changed ones that came with a pull are shown before they count; the AI may write a rule only with a question; a rule never frees a permission. Works for Claude, ChatGPT and agents, and a change holds from the next message.

## 12. Own "/" shortcuts and the plugins page (area: plugs)
"Your own / shortcuts and the plugins page."
- **Shortcuts** (Settings > Shortcuts for messages, or "New shortcut..." at the foot of the "/" list, or "Save as shortcut" at a message): a name and a text, for every AI. `/name` anywhere in a message puts in a chip that opens on a click and can be changed for this one time; the text may have places to fill in (`{file}`, `{what}`), which are then jumped through with Tab. Those of 1.3 come over: see "What 1.3 users already work with". In the "/" list his own stand first, then skills; a skill of the same name stays reachable.
- **Settings > Plugins**: what is installed, each with what it brings (skills, agents, connectors, hooks) in words, on or off, update, remove; Browse: the marketplaces, searched as one types, with where it comes from; add a marketplace. Before it is installed: what it may run on this computer and where it comes from, for all projects or this one. For Claude and for ChatGPT, whichever has them. The programs' own commands do the work (`claude plugin ...`, `codex plugin ...`); lessons: extension/lib/plugins, CLAUDE.md "Extensions | Plugins".
- A skill or connector that a plugin brings says so in Settings > Skills and > Connectors and leads to the plugin.

## What 1.3 users already work with must be there (areas: plugs, roles, wizard)
"/ shortcuts, they need to migrate from the old version. Some of them are already using it." This is about several people, not one computer.
- Every shortcut of 1.x (`kural.chat.shortcuts` in its user settings, `[{name, text}]`) works in Kural 2 under **the same name with the same text**: every name 1.x allowed (`^[a-z0-9][a-z0-9-]{0,39}$`, text up to 4000 characters) is allowed here, typed by hand anywhere in a message as well as picked from the list.
- **Three ways in, one function**: with the wizard; for people who **brought their things over with alpha.5 already** (shortcuts stayed behind then, and the wizard is over for them): by themselves at the first start of alpha.6, once, with one quiet line that says how many came and where they are; and for people who said "Not now": when they bring things over later.
- Nothing doubled, nothing overwritten: one made in Kural 2 with the same name stays as it is, the old one comes as `name-2` and the line says so, unless the text is the same. One that was deleted in Kural 2 doesn't come back at the next start. Damaged settings, comments in the file, an entry without a name or text: the rest still comes, and what didn't is named. 1.x's file is only read.
- A `{` in an old text is text, not a place to fill in, unless the person makes it one: old texts go to the AI word for word as before.
- The same way for own moods, which become roles: also for those who have imported already.
- Old chats that hold a shortcut keep showing it.

## Small things found missing on the way
- While a file is written, its lines are seen, not only counted (tenth round, 8). (tidy)
- "L12-L14" also in the search box, the notes of the review and the voice's page (eighth round, 9). (tidy)
- A folder with changes keeps its access in words in the tooltip (eighth round, 5). (tidy)
- The mouse works in the search box: done (210a129).

## The release
The owner took the rule "only by pull request" off `main` on 28 Dec 2026 and asked for the pull request, merge, tag and release of v2.0.0-alpha.6 to be done for them: "All I have to do is check for new updates from Kural."
