# Projects, Chat, chat list, preview: first principles review (24 Dec 2026)

Reviewed on 24 December 2026 against the second version of the demo, Kural 1.3 and other tools. Older than `decisions.md`, `final-design.md` and `demo/`: where they differ, those win. Names of pictures (`crit/…`, `team/…`) point to files that are not in this repository.

## 1. The area in seven lines
1. There are two nouns: **project** (repos that belong together) and **chat** (one goal). Folder, save point, home, history and task are not nouns a user must learn.
2. A person does four things here: say it, watch it, check it, come back to it. Anything on screen that serves none of the four goes.
3. Chat and Code show **the same chat**. The switch moves the view, never the work.
4. Kural may do what **both** the mode (how much) and the repo (where) allow. The stricter one wins.
5. Nothing he wrote gets lost: not by switching, Stop, Esc, a limit, no internet, or a restart.
6. One way back: his own messages. One quick undo: on the answer.
7. The right side is empty until there is something to see.

**The numbers behind "cluttered".** The Chat page shows **49 controls** at rest and **60** after one job (counted by script at 1440 x 860). Target: under 30 with eight chats in the list.

## 2. Verdicts
Use: **U** = evidence, **A** = assumed.

### Projects
| Feature | Job in one sentence | Use | Verdict |
|---|---|---|---|
| Project with several repos | "Change the panel, the API and the module in one go" | U: he asked for it; the 1.x Projects bar lived 24 Oct to 4 Dec, then "remove concepts of Project completely" | **KEEP**, as a name and a list of repos, nothing more |
| Project home page | "Start something here" | A | **CUT as its own page.** Home and the empty chat do the same job. They become one: *New chat* |
| Project page (repos, rules, memory) | "Tell Kural what belongs together and how we work" | U: his round 3 | **KEEP, merge**: one page with Repos, Rules, Memory. Today spread over home and rules |
| Project switcher | "Go to my other work without losing this" | U: "very important ... like switching tabs in a browser" (T3, 25 Oct) | **SIMPLIFY**: one line per project; no number boxes, no strokes. Order stays by name (his own rule, 25 Oct) |
| Other projects inside the chat list | "See that another project needs me" | A | **CUT**: the switcher and the Board already say it |
| New project form (name, colour, "Make this project") | "Start with these folders" | A | **SIMPLIFY**: opening a folder *is* making a project. Name from the folder, colour by itself, both changeable later |
| Open folder, Clone, Start empty | same job, three sources | U: File > Open is the 1.3 way; SSH for Azure DevOps was added on 25 Oct | **KEEP** in one dialog. The app has **no clone at all** after setup (the menu has none) |
| Access: edit, context only, ask first | "Don't touch the controller repo" | U: his decision | **KEEP** on the Project page. **CUT the chip row in every chat** |
| Another project as context | "Look how we did it in Line scanner" | U: his decision | **KEEP**: a read only row on the Project page, or `@Line scanner` for one chat |
| Take a project out of Kural | "This is over" | A | **HIDE**: "..." on the Project page. Files stay |

### Chat box
| Feature | Job | Use | Verdict |
|---|---|---|---|
| Text box, Enter sends, Shift+Enter new line | say it | U | **KEEP** |
| Draft | "I was in the middle of a sentence" | U: 1.x fix, 27 Oct ("text no longer comes along into the other chat's box") | **KEEP, broken in the demo** (section 5) |
| `+` | "Look at this picture, log, PDF" | U: but he removed the drop area as "useless" and Link ticket from `+` | **SIMPLIFY**: `+` opens the file picker at once, no menu. Paste and drop work too |
| `@` | "I mean this file" | U: 1.x, Claude, Grok, Codex | **KEEP**: files, folders, chats, other projects, devices in one list |
| `/` | "Do it the way our team does" | U: like Claude's (20 Oct), own shortcuts (issue #107); his team keeps a skills repo | **KEEP, missing in the demo** |
| Live search results while typing in the chat box | none: two normal words open a list of five code lines | A | **CUT**. Lists open only for `@` and `/`. Search as you type is Ctrl+P. A question such as "where does the gas valve open?" is still answered in the chat, so Search & Ask stays merged |
| Mode | "Only think" or "just do it" | U: 12 commits on the policy, 12 on the prompts | **SIMPLIFY 4 to 3**: Agent, Plan, Auto. Ask and Plan both change nothing. **Missing in the demo** |
| Model | "Use the strong one" | U: "Opus does everything" | **SIMPLIFY**: a small menu for this chat (Opus, Sonnet, Haiku, ChatGPT if set up; effort below). Today the click throws him into Settings |
| Microphone | talk | fixed | **KEEP**, small |
| Enhance prompt | "Make my rough text clear" | A: one commit, never touched again | **HIDE** as `/improve`. Plan asks when something is unclear |
| Preferences (Explorer, Critic, Learn) | "Talk to me like ..." | A | **HIDE**: skills (`/learn`) or one line in the personal rules |
| Context ring | "Is this chat full?" | A | **HIDE** until 80 %, then one line above the box |
| "Current file" chip in Code | none; 1.x says the opposite: "opening it does not attach it" | U | **CUT**. A selection plus Ctrl+L adds a chip |
| Example sentences on home and in empty chats | help for the demo, not for work ("Go to line 10") | A | **CUT from the app**, keep in the demo strip |

### Conversation
| Feature | Job | Use | Verdict |
|---|---|---|---|
| Write while it works | "One more thing" | U: "Enter never stops an answer (Adithya: it did)" | **KEEP**, exactly the 1.x behaviour. Missing in the demo |
| Stop | "Wrong way" | U | **KEEP**: Stop button or Esc |
| Edit a sent message | "I said it badly" | U: 7 Oct | **KEEP**, on hover. Missing |
| Go back to here | "That was a wrong turn" | U: checkpoints, 8 commits | **KEEP**, same hover |
| Fork | "Try it another way as well" | U: 3 commits, 7 to 8 Oct | **KEEP**, same hover. **CUT Duplicate** (it is a fork from the end) |
| Save point rows in the talk | same job a third time | A | **CUT**. Undo on the answer and "go back" cover it |
| Undo of one answer | "Not that" | U; audit D1: the old Undo can delete later work | **KEEP**, and ask if the file changed since |
| Steps (read, searched, ran) | "Is it on the right track?" | U: #104, folds when done | **SIMPLIFY**: live while it works, then one line "Worked 41 s" |
| Long answers | "Understand it quickly" | U: "hardest to read today: long explanations and plans" | **KEEP** calm reading from 1.x. The demo has no heading, list, table or code block |
| Commands in the chat | "Stop going back and forth" | U: his decision | **KEEP, SIMPLIFY**: success folds to one line, failure stays open with *Fix it* |
| Questions from Kural | "Decide this for me" | U: pick, then Send (21 Oct) | **KEEP**, two kinds only: allow, and choose |
| Enter on an empty box says yes | speed | A | **CUT**. A stray Enter must not change an ask first repo |
| Quick commands ("open preflow, line 28") | fast moves | U: voice idea | **KEEP**, they leave no trace in the chat |
| Side question under an answer | "What does that word mean?" | A: 2 commits | **LATER**: select text, then *Ask* |
| Chats side by side, tabs | two at once | U in October, but a source of bugs | **CUT in Chat**. Later: open a chat as an editor tab in Code |

### Chat list
| Feature | Job | Use | Verdict |
|---|---|---|---|
| List by time | "What I did yesterday" | U | **KEEP**, one line per chat |
| Mark: works, needs you, new answer | "Where am I needed?" | U: spinner, orange dot, blue dot agreed on 25 Oct | **KEEP**; "new answer" is missing. An idle chat gets no icon |
| Pin | "I need this all month" | U: 1.x History | **KEEP** |
| Folders | "Order my ideas" | A: no request in the 1.x history. He wants chats "organised", and project, pin and search already do that | **HIDE**: only through "Move to folder" in the menu. No starter folder, no "New folder" row, no "Drag a chat here" |
| Search | "Where did we talk about the 300 ms?" | U: 1.x History search | **KEEP, missing**: a field on top of the list that also searches inside chats |
| All chats page | "I don't know which project it was" | A | **CUT**: the search shows this project first, then the others |
| Rename, delete | tidy | U: "deleted chats stay deleted" | **KEEP**. Name comes by itself. Delete has Undo; a working chat asks first |

### Preview and the way to Code
| Feature | Job | Use | Verdict |
|---|---|---|---|
| Preview beside the chat | "See what I just said" | U: browser, 10 commits | **KEEP, closed until useful** |
| Pick an element | "This one, bigger" | U: 28 Oct, "like Cursor's" | **KEEP**: click, Shift+click for more. Draw, ellipse, CSS editing, batch: **LATER** (built in one day, not touched since) |
| Changes tab | "What did it do?" | U | **KEEP**, the same view as Review, not a second one |
| Files tab | none: the chat names the files, Code has the explorer | A | **CUT** |
| "Go on in Code" button | same as the Chat/Code switch 200 px above it | A | **CUT the button, KEEP the job** in the switch |

## 3. Scenarios, one level deeper
Real? = does it happen in his work: **yes / some / rare**.

### 3.1 Projects
| Scenario | Real? | What Kural shows |
|---|---|---|
| First time, nothing there | yes, once | "Open a folder", "Clone", "Start with an idea" |
| 50th start | daily | No home. The last project, chat and form, as he left them |
| Folder that holds several repos | yes, his normal case | "4 repos in here." [Take all as one project] [Choose] |
| Folder already belongs to a project | yes | Opens that project, no copy |
| Folder moved or drive gone | some (USB, network) | Row on the Project page: "cell-panel is not where it was." [Find it] [Take it out]. 1.x hangs in "running" (audit D5) |
| Clone from Azure DevOps by SSH | yes | Progress, then open. Refused: "The server refused your SSH key." [Copy the test command] [Try again] |
| Clone target exists | yes | "You have this repo already." [Open it] [Clone again beside it] |
| 10 or more projects | rare | The switcher gets a filter field from 9 on |
| Switch while chats work | daily | Nothing stops. The project name carries a small mark if one of the others needs him |
| Add a repo while a chat works | some | The chat goes on; next message: "cell-docs is new here. I can use it." |
| Same repo in two projects, two chats write | some | See "two at once" below |
| Windows and Ubuntu | yes | Windows: `C:\Code\App` and `c:\code\app` are one project (1.x rule). Ubuntu: drop from the file manager works now, in 1.x it did not |

### 3.2 Mode and access: one table, no exceptions
| | Edit | Ask first | Context only | Robot |
|---|---|---|---|---|
| **Plan** | reads | reads | reads | nothing |
| **Agent** (default) | changes; asks before commands | **one** card per answer with all changes | reads. Needs a change: card | only his key |
| **Auto** (amber word) | changes and runs | still one card | the same card | only his key |

- "Ask first" must not mean ten cards for ten files. One card, all lines, one yes.
- Context only card: "This needs a change in cell-api. It is context only." [Allow in this chat] [Leave it]. The project rule stays as it is.
- Auto ends with the chat. In 1.x it follows into every new chat (audit D13).

### 3.3 Writing and sending
| Scenario | Real? | What Kural shows |
|---|---|---|
| Half a sentence, then another chat, Code, Esc or a restart | daily | The draft stays **with its chat**. The list shows "Draft" in grey |
| Pastes a robot log of 400 lines | yes | Chip "Pasted text, 400 lines", click to read. The box stays small |
| Pastes a screenshot of the panel | yes | Small picture chip, click to see it big |
| Attaches `.env` or a key | some | "This file may hold a password." [Add anyway] [Leave it] |
| Writes while Kural works | daily | Pale bubble at the end: "Kural reads this at its next step", with edit and x. After Stop the words are back in the box |
| Limit reached | yes: it ended his Kural Core run in October | Line above the box: "Your 5 hours are used up. Back at 14:20." [Go on then] [Go on with ChatGPT] |
| No internet | yes: a laptop on a robot's network often has none | "No internet. Your message goes out when it is back." |
| Logged out | some | "Claude is logged out." [Log in] |
| Same place for these three | | One line above the box, at most two buttons, the message stays |

How others do it: Claude Code queues on Enter and hands the message over after the running step; VS Code steers by default and hides "Add to queue" and "Stop and send" in a drop-down; Grok Build queues until the end and needs a second key to send now, and its forum complains ("Every agent message gets queued and required me to click Send Now", title only). **Decision: one behaviour, no choice.** Enter joins the running work, Esc stops it.

### 3.4 Reading and going back
| Scenario | Real? | What Kural shows |
|---|---|---|
| Long explanation or plan | yes | The point first, headings, lists, tables, code with *Copy*. "Worked 41 s, 6 files read, tests passed" folded above |
| Scrolls up while it writes | yes | The page stays; a small "Latest" button |
| Wants message 3 again, differently | yes | Hover: *Edit*, *Go back to here*, *Fork*. Later messages turn pale. "2 files changed after this." [Put them back] [Leave them] |
| Undo on an old answer, file changed since | yes, loses work in 1.x | "You changed WeldSettings.vue after this." [Undo anyway] [Look first] |
| A command made the change | some | "Files made by commands stay." Claude Code has the same limit |
| Chat nearly full | some | "This chat is nearly full." [Go on in a new one, with a summary] |
| Kural closed or crashed while it worked | yes | On return: "Stopped when Kural closed." [Go on] |

### 3.5 Questions
| Kind | Example | How |
|---|---|---|
| Allow | "Run `npm install` in cell-panel?" | One click: [Run] [Always in this chat] [Skip] |
| Choose | "USB or Ethernet?" | Pick one or more, add a note in the box, Send |

Typing is always allowed. An answer in his own words counts; a question back ("why does it wait 300 ms?") is answered, and the card stays open. That replaces the extra "Ask about this question" box. Answered cards shrink to one line: "You chose Ethernet". Three questions: one card, "1 of 3".

### 3.6 Two at once
| Scenario | What Kural shows |
|---|---|
| Two chats, different repos | Nothing. Both work |
| Two chats want the same repo | Before the second one writes: "Fix login on tablet is changing cell-panel right now." [Work in its own copy] [Wait] |
| Delete a working chat | "It is still working." [Stop and delete] [Keep] |
| Close the window | "2 chats are working." [Let them finish] [Stop them] |

### 3.7 Finding a chat (214 came along from 1.3)
Groups: Pinned, Today, This week, Older (first 20, then "Show more"). Folders stand above the groups, only if he made one. Search "300 ms" finds the title **or** the words inside and shows the line it stands in; a click opens the chat at that place. Nothing found here: "2 in Line scanner". Ctrl+F searches in the open chat.

### 3.8 Preview
| Scenario | Real? | What Kural shows |
|---|---|---|
| Chat about Python, no page | daily | No preview. The demo shows the operator panel beside "Arc start is slow" |
| Nothing runs yet | daily | "cell-panel is not running." `npm run dev` [Start]. Reads `.claude/launch.json` if there is one, else package.json or compose. His answer is remembered |
| Several apps | yes: panel, API, compose | The address is a drop-down: name, port, running or not, start and stop |
| Port taken | yes | "5173 is taken. Running on 5174." |
| App crashed | yes | Last lines of the output, [Fix it] [Start again] |
| Errors on the console | yes | Only then: "2 errors". Click: the two lines and [Fix them] |
| Pick while he has a draft | yes | A chip "Current slider x" is **added**. No words are put in his mouth |
| Pick on a page of a context only repo | some | The card from 3.2 |
| Panel for a tablet | yes | Width: full, tablet, phone |

### 3.9 Chat to Code and back
- The same chat, scroll place, draft, waiting messages and open card.
- To Code: opens the file he looked at in Changes, else the one this chat changed last, at the first changed line. No new changes: his tabs and cursor stay untouched.
- Back to Chat: the preview is open only if it was open.
- Preview in Code is an editor tab, as the 1.3 browser is. In the demo it can't be reached from Code.
- In Code, the clock button opens the **same** list with the same search.

## 4. The pages that remain
```
TITLE BAR   K  Weld cell v            [ Chat | Code ]            search  Board 2  usage  settings
CHAT        + New chat     |  Gas pre-flow time                  Split  Preview  ...
            Search chats   |
            Pinned         |                 [your message]
            Today          |  Worked 41 s >
            Gas pre-flow . |  The arc now waits until ...
            This week      |  7 files changed        Undo   Review
            Older          |  +  Agent  Opus                     mic  send
NEW CHAT    the same page: "What do you want to build in Weld cell?", the box, and one quiet line:
            "weld-module, cell-api, cell-panel, cell-deploy" (opens the Project page)
PROJECT     Repos (name, branch, access, [Add]) / Rules (files, summary) / Memory (one box)
```
- Four pages (home, empty chat, rules, all chats) become two (New chat, Project).
- Chat header: title, Split, Preview, "...". Out: folder chip, access chips, Rules, Go on in Code.
- The box has five things: `+`, mode, model, microphone, send. While it works, send turns to Stop; with text in the box both are there.
- [Add] on the Project page: "Folder", "Clone", "Another project, read only". One button instead of two.

## 5. Wrong in the demo today (all seen by clicking)
| # | What | Proof |
|---|---|---|
| 1 | **"Context only" is not obeyed.** cell-panel set to context only, "Make the handles bigger": Kural changes the file | `ech-29-context-violated.png` |
| 2 | **Drafts get lost.** Chat to Code and back: empty. Esc: empty. Another chat: the draft moves along into it | probe 1 and 4 |
| 3 | **Empty Enter accepts** the ask first card for cell-deploy | probe 4 |
| 4 | The access chip in one chat changes the whole project | probe 3 |
| 5 | A message during work gets "This demo has no AI inside" at once, while it still says Working | `ech-05-busy-sent.png` |
| 6 | Pick, then "Make this handle round and red": answer "Bigger handles, for gloves", 0 lines changed | `ech-10-picked-sent.png` |
| 7 | Pick writes "Make this handle" into the box and replaces what stood there | `ech-09-picked.png`, Panel.vue |
| 8 | `/` does nothing. `+` types an `@` and shows a hint; there is no file picker | `ech-01-slash.png` |
| 9 | Two words in the chat box open a list of code lines | `ech-03-rows.png` |
| 10 | Click on the model leaves the chat for Settings | probe 1 |
| 11 | "Go on in Code" does not look at the chat: "Panel for the operator" (WeldSettings.vue) opens preflow.py | `ech-19-code.png` |
| 12 | Deleting a working chat asks nothing | `ech-30-longpaste.png` (note at the bottom) |
| 13 | A question typed to an open card is not understood as one | probe 3 |
| 14 | The preview says localhost:5173 and is live although nothing was started | every Chat picture |
| 15 | New project: "Open readme", "Go to line 10" in a project without files | `ech-15-emptychat.png` |

## 6. What the final demo must show
The demo pretends, but each row must work by hand. **Any other sentence** gets a neutral run (step, 2 s, one grey line: "Demo: here Claude would answer. See Things to try."), never four big buttons in the talk.

### Must
| # | State | Clicks to judge it |
|---|---|---|
| M1 | Draft belongs to its chat | Type half a sentence, open another chat, go to Code, come back: still there, "Draft" in the list. Esc keeps it |
| M2 | `/` list | `/`: Team skills (prd, review, code-debug), Yours (pr-summary), Kural (plan, improve). Enter puts it in |
| M3 | `+`, `@`, paste, drop | `+` opens the real picker. A picture shows small. A paste over 20 lines becomes a chip. `@pre` gives a chip |
| M4 | Mode and model | Two small menus. Plan: "Let the operator set a gas pre-flow time" gives a plan with [Build it] and no changed file. Auto is amber |
| M5 | Write while it works | During the pre-flow job type "also in German": pale bubble, read at the next step, German text appears. Stop first: words back in the box |
| M6 | Edit, go back, fork | Hover a message, Edit, "2 files changed after this", Put them back: preview goes back too. Fork makes a second chat |
| M7 | One long answer | "Explain the weld cycle": folded steps, headings, a table, one code block with Copy, "Latest" when scrolled up |
| M8 | Undo on an answer | Change the file by hand, then Undo on the older answer: Kural asks |
| M9 | Access that holds | cell-panel to context only, ask for bigger handles: card, no change. cell-deploy: one card with all lines |
| M10 | Can't send | Switch in the demo strip: Normal, Limit reached, No internet, Logged out. Same line, same place |
| M11 | Preview states | Not running, Start, running; two apps in the drop-down; "2 errors" and Fix; crashed; no page at all for a Python chat |
| M12 | Pick | Chip beside the draft; Shift+click adds a second; both named in the sent message |
| M13 | One dialog for a project | Folder (also one with several repos), Clone with progress and a refused key, Start empty. No form |
| M14 | Chat list | 30 or more chats, one line each, search in titles and words, new answer mark, Show more, delete a working chat asks |
| M15 | Chat to Code and back | Same chat and place; opens the changed file at the change |

### Should
- Choose card with several picks, own words, "1 of 3". Typing a question to an open card.
- Two chats in one repo: own copy or wait.
- Close the window while chats work; "Stopped when Kural closed. Go on".
- Folder gone, folder already known, clone target exists.
- Preview as a tab in Code; width full, tablet, phone.
- Commands with `$`: success folded, failure open, "Open in terminal" for programs that need a keyboard.
- Chat nearly full. Ctrl+F in the chat. Warning before a secret file is attached.
### Later
Side question on selected text; chat as an editor tab; drawing, CSS and batch in the preview; Mermaid full size; reorder waiting messages; jump between my messages; robot web pages through SSH.

## 7. Words to use
| Place | Text |
|---|---|
| Box, new chat | What do you want to build? |
| Box, in a chat | Ask, or say what to change. @ file, / skill |
| Modes | **Agent** Changes files, asks before commands. **Plan** Reads and answers, changes nothing. **Auto** Works without asking |
| After work | 7 files changed. Undo, Review |
| Waiting message | Kural reads this at its next step |
| Go back | 2 files changed after this. Put them back, Leave them |
| Preview off | cell-panel is not running. Start |
| No result | Nothing here. 2 in Line scanner |

## 8. Doubts
- **Ask and Plan as one mode**: colleagues may have a habit. Chats that were in Ask open in Plan. If two people miss it, it comes back as a fourth line in the same menu.
- **Folders**: he may want them on screen after all ("chats organised"). The menu keeps them alive; if he makes three in the first week, show the "New folder" row.
- **Rules, memory and repos on one page**: he asked for a simple page of rules and memory. Repos on top make it longer. If it feels full, Repos moves behind the project name.
- **Always closed preview**: for people who mostly build pages it should open by itself after the first change; that rule needs a test by hand.

## Sources
[Claude Code Desktop](https://code.claude.com/docs/en/desktop), [checkpointing](https://code.claude.com/docs/en/checkpointing), [interactive mode](https://code.claude.com/docs/en/interactive-mode), [new look in Claude](https://support.claude.com/en/articles/18694317-get-started-with-the-new-look-in-claude), [Grok Build agent](https://docs.grok.com/build/agents-window/agent/overview), [Design Mode](https://docs.grok.com/build/agents-window/agent/design-mode.md), [forum on queueing](https://forum.cursor.com/t/every-agent-message-gets-queued-and-required-me-to-click-send-now/169100) (title only), [VS Code chat](https://code.visualstudio.com/docs/chat/chat-overview), [VS Code sessions](https://code.visualstudio.com/docs/agents/run/sessions/manage-sessions.md), [Codex browser](https://learn.chatgpt.com/docs/browser).
From memory, not from the repo: the team's skill names (prd, review, code-debug), and that robot controllers are often offline. That a laptop on such a network has no internet is my conclusion.
