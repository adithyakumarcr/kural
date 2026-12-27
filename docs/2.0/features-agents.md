# Agents and their results: first principles review
24 Dec 2026. Area: split, side by side, Board, questions, one agent, stop, failure, clash, limit, Review, commit, push, pull request, pipeline, robot card.

Reviewed on 24 December 2026 against the second version of the demo, Kural 1.3 and other tools. Older than `decisions.md`, `final-design.md` and `demo/`: where they differ, those win. Names of pictures (`crit/…`, `team/…`) point to files that are not in this repository.

## 1. The area in one minute
The person has three jobs, and only three:

| Moment | The sentence | Where it belongs |
|---|---|---|
| Start | "Do this, with more hands if it is big" | The chat box |
| Steer | "Who needs me, what goes wrong, stop that" | The chat of that job. The Board when there are many |
| Finish | "Is it right? Then send it to the team" | Review, and Commit inside it |

The demo has **eleven** places for this: chat header button, Board, plan dialog, agent panel, talk box at the top of the window, result dialog, clash dialog, Changes tab, Review page, commit dialog, robot dialog. Most of the clutter in my area comes from that, not from the styling.

**Proposal: one job is one chat. Three surfaces: chat, Board, Review.** Everything else becomes a state of one of them. No dialogs in this area.

## 2. What is really used
| Part | Evidence | Verdict |
|---|---|---|
| Several agents on one job | Built and thrown away again and again: 2 to 5 agents (1.0.1), roles and discussions (1.0.4), project team (1.1.0-alpha.4), Codex and Gemini teams (8 Oct), "off since 1.1", parallel agents (24 Oct), multi-agent branch (12 Dec, not merged). The fixes were about agents that hang, a Stop that does not stop, and cost | He wants it most. **No version has stuck yet.** The benchmark exists and has not been run |
| Several jobs at the same time | Chats side by side came on 15 Oct, up to four. On 10 Oct he merged four agent worktrees in one commit. On 25 Oct five agents worked in five copies | **Used.** This is how he already builds Kural |
| Usage limit | 25 Oct: five agents emptied a Session in about 35 minutes and Kural Core was stopped. Switching AI near a limit was worked on many times | **Real, and it hurts** |
| Files changed, Keep, Undo | In 1.x under every answer. Stop and restore were fixed often | **Used daily** |
| Commit message | 1.x, 4 commits, small and finished | **Used** |
| Agent Review | Two commits, both on 24 Oct, then nothing | Assumed |
| Pull requests | 107 merged pull requests in the log, 105 of them in October. At work with Azure DevOps. Kural 1.x has nothing for it | **Used every day, outside Kural** |
| Pipelines | He reads and fixes CI failures (Windows tests on 25 and 28 Oct) | Used, outside Kural |
| Devices over SSH | 10 commits, 4 to 14 Oct, then stable | Used by him, rare for colleagues |
| "Machine" and the robot card | New in 2.0 | Assumed, but safety, so it stays |
| Board | New. He loves it | Assumed. It pays off from about 3 running jobs |

## 3. Verdicts
| Feature | Verdict | Reason in one line |
|---|---|---|
| Jobs side by side | **KEEP, first** | Used today. The demo does not show it properly |
| Own copy for the second job in a repo | **KEEP, automatic** | Without it, side by side breaks files. No question, one line in the chat |
| Split into agents | **SIMPLIFY** | From a page and three dialogs to a card in the chat |
| Plan: agreement, parts, number, estimate | **SIMPLIFY** | Parts, one line of agreement, number, one estimate. The rest under "Details" |
| Lane chart, usage bar, check column, 8 slashes in settings | **CUT** | Nobody decides anything with them |
| Settings: number of agents, pause at 20%, "show the plan" | **CUT** | 3 is the start, the plan always shows, Kural asks at twice the estimate |
| Pause | **CUT, merged into Stop** | Stop keeps the work and offers "Go on". One button instead of two everywhere |
| Message to an agent | **SIMPLIFY** | The normal chat box in the agent's own view |
| Agent's own view | **SIMPLIFY** | It is a chat. Same component, one line back to the job |
| Board, four columns | **KEEP, SIMPLIFY** | He loves it. From 27 controls to about 10 |
| Needs-you questions | **KEEP** | The best part of the Board. Group equal questions |
| Clash page | **CUT as a page** | Rare by design. Two versions inside Review, in VS Code's words |
| Result dialog | **CUT** | It says "Keep all" to 25 files without showing one line. Use Review |
| Review over several repos | **KEEP, SIMPLIFY** | Three columns become two, grouped by repo |
| Notes on lines | **KEEP** | Every rival has it. Send button in the header |
| "Seen" counter, J/K footer, Whole files switch | **CUT** | Keep folds the file. That is the counter |
| Commit dialog | **SIMPLIFY** | A part of Review, not a window over it |
| Push and pull request | **KEEP, raise to must** | Their daily end of work, and the demo stops just before it |
| Reviewers, work items, auto-complete, merge | **HIDE** (in the browser) | Branch policies do this. Kural never merges |
| Pipeline result | **KEEP, small** | One word on the card. Red brings the card back to "Needs you" |
| Robot card | **KEEP, make stricter** | See 5.9. Today it promises things Kural can't know |

## 4. Faults I found by clicking
| # | Fault | Why it matters |
|---|---|---|
| F1 | "Split" in any chat opens the same translation job, throws you onto the Board, puts a dialog over it, and says "tell me what to change" while no box is on screen | He pressed a button in *his* chat (`eag-01`) |
| F2 | "State names waits for the glossary" is only true with 3 agents. With 4 it starts at once. If you stop *another* part, it starts although the glossary is not done (checked in the state: glossary 0.5 of 2, State names running) | A dependency belongs to the work, not to the number of agents |
| F3 | The result says "All checks again, passed" while one line still has two versions | Can't be true. The parts are not together yet (`eag-04`) |
| F4 | "Stop all: what the agents have done so far is lost" | Breaks our own rule that work is never thrown away |
| F5 | "Keep all" moves the card to Done. Nothing is in Git, nothing in Review | Done must mean done |
| F6 | "Talk to it" opens the search box at the top of the window | He fixed: the chat box belongs in the chat (`eag-03`) |
| F7 | In Code, split is hidden in the "…" menu, and pressing it leaves Code | Code is the form for agentic coding |
| F8 | "Split" already means "a chat beside this one" in 1.x, and the demo uses the split editor icon | Colleagues will press it for the wrong thing |
| F9 | Nothing ever fails: no failed agent, no limit, no offline, no refused push | He can't judge the hard half |
| F10 | On the Board and in Review neither Chat nor Code is marked, so you are nowhere | "Back to work" buttons exist only because of this |
| F11 | In a 900 px window a written note can't be sent until you open "Checks" | He sees the demo in that size |
| F12 | Commit with push and pull request ends in "this demo has no Git server" | The most used flow can't be tried (`eag-10`) |
| F13 | One tap on Enter sends the robot command, about half a second after the card appears (tried, `eag-19`) | See 5.9 |
| F14 | The robot card shows green ticks "Arc is off", "Robot stands still", "read 3 s ago" | Kural has no way to know this. False safety |
| F15 | Review shows every changed file of the project under the title of one chat | Your own edits and a second chat would be committed with it |
| F16 | "of your 5 hours" | 1.x renamed this to "Session" everywhere on 8 Oct |
| F17 | Enter in an **empty** chat box answers the open question with yes. It changed the ask-first repo `cell-deploy` (tried, `eag-18`) | An Enter too many must never give permission |

## 5. Feature by feature

### 5.1 Jobs side by side
**Job:** "While Kural works on one thing, I start the next one."

| Scenario | Happens? | What Kural shows |
|---|---|---|
| Second job, other repo | daily | Nothing special |
| Second job, same repo | daily | One quiet line: "Works in its own copy, because Fix login is changing cell-panel." Link: "Use my files instead" |
| I edit the same file myself | weekly | Kural merges. If it can't, the file is in "Look first" with "you changed this too" |
| First time a copy is needed | once per repo | In the chat, once: "How do I prepare a copy of cell-panel?" `npm ci` filled in, tick "copy .env". Saved in the project |
| No Git in the folder | sometimes | "Two jobs in one folder need Git. Turn on Git" or "Wait until the first is done" |
| Both need port 5173, Docker or a device | often at work | A copy starts no server, no compose, no device. The check that needs one runs alone, at the end |
| 50th time, disk full | yes: the October copies were 28 GB | Copies without open work go away by themselves. Copies with work stay on their card, with size |
| Window closed, reboot | daily | They go on when only the window closes. After a reboot: "Stopped by the restart. Go on" |

An own copy finishes in Review with two buttons: **Commit** (goes to its branch, your files stay untouched) and **Put into my files** (to try it by hand). Words: "own copy", never "worktree".

### 5.2 Split into agents
**Job:** "This is big. Do the parts at the same time, and give me one result."

**Where the button is.** In the chat box beside Send, in Chat and in Code, called **Split into agents**, with the slash strokes as its icon. It sends your words, planned as parts. With an empty box it takes what the chat has agreed so far. In an empty chat it is off: "Write what you want first".

**The plan is a card in the chat,** the answer to your message. To change it, you write below it, as in 1.x.

> **Translate the panel texts to German.** 4 parts, 3 repos
> All use: `page.name` for keys, formal German
> / Panel texts, cell-panel
> / Error messages, cell-api
> / Glossary, cell-panel
> / State names, weld-module, after Glossary
> 3 agents (− +), about 10 to 15 min, 10 to 20% of your Session
> [Go] [Not now] Details

"Details" opens files, check commands and one model for all agents (default: the model of the chat).

| Scenario | What Kural shows |
|---|---|
| The job is small | "This is one piece of work, I do it alone." No plan, no agents |
| More agents than useful | "+" stops at the number of parts that can run together. No explaining text |
| A part must wait | "after Glossary". Always, with any number of agents |
| Ask-first repo | Not a part. The lead does it last and asks. Context repos are never a part |
| First time, no numbers yet | A range. After some runs it gets narrower. In October one Sonnet agent used 0.4 to 0.45% of the Session per minute, so 3 agents for 12 minutes are about 15% before the lead's own work. "11%" is too exact and too low |
| Not enough left in the Session | "You have 22% left. This may stop in the middle. Resets at 14:30." [Go] [Start at 14:30] |
| Uses twice the estimate | It stops and asks once |
| Split pressed while one runs | A normal second job. The demo refuses it today |
| He changes his mind after Go | Write in the chat: the lead tells the agents |

**While it works,** the same card turns into the live view: one line per part, a slash, the name, one word ("working", "asks", "done", "check failed"). No file bars, no icons, no meter. Above: "7 min, 6% of your Session" and **Stop**. Click a line and you are in that agent's chat.

**Prove it.** Nobody has measured that a split is faster. The gate from the product doc stays: 5 real past jobs both ways, at least 25% faster at equal quality. Until then side by side is the main feature and the split card says "New". The demo's translation job is a good example: he does exactly such a job across several repos at work.

### 5.3 One agent, message, stop
**Job:** "What is this one doing, and can I correct it?"
The view is a normal chat. On top: "Translate the panel / Panel texts" (click the first part to go back). Below: the normal box, "Tell this agent something". A message is read after the current step: "It reads this after this step." The agent answers there, like any chat.

**Stop replaces Pause and Stop.** First principles: he presses it because it goes wrong or because he wants to wait. In both cases the work so far must stay. After Stop: **Go on**, **Throw away**. 1.x never had a Pause. Kural uses the same state itself at a limit.

| Scenario | Shown |
|---|---|
| Stop one part | "Stopped. The others go on." Parts that wait for it: "waits for Glossary, which is stopped" |
| Stop all | "3 agents stopped. Their work is kept." [Go on] [Throw away] |
| Stop takes long | "Stopping", and "Stopped" only when the programs are gone. Not stopping was a bug in 1.x more than once |
| Throw away | Undo for as long as the message is visible, then gone |
| No sign of life for 6 minutes (1.x rule) | "No answer for 6 minutes." [Try again] [Leave it out] |

### 5.4 When it goes wrong
One rule: **the card says what happened, in one line, with one main button. Kural retries by itself first when that is harmless.**

| What | By itself | Shown | Column |
|---|---|---|---|
| Check of a part fails | One try to repair | "Error messages: 2 of 18 tests fail." [Try again] [Leave it out] | Needs you |
| Agent crashed | One new start | Only if it fails again: "Panel texts stopped twice." [Try again] [Leave it out] | Needs you |
| Session limit | Waits and goes on at the reset. Claude Code does this itself, but its docs promise it only for an open interactive session. Kural runs it another way (`-p`), so Kural has to do the waiting | "Waits for Claude, goes on at 14:30." Link: "Use the API key now" | Working |
| Weekly limit | Can't wait that long | "Claude is used up until Monday." [Use the API key] [Stop] | Needs you |
| No internet | Waits | "No internet. Goes on by itself." Once, not once per agent | Working |
| Login ended | No | "Claude needs you to log in." [Log in] One card for all jobs | Needs you |
| Computer slept | Goes on | Nothing | Working |
| Copy could not be prepared | No | "`npm ci` fails in cell-panel." [Show] [Go on without checks] | Needs you |
| Check never ran | No | "not checked", in amber, never as good | To review |

### 5.5 Bringing together, and the clash
**Job:** "Give me one result, not four."
1. A part owns its files. An edit to another part's file is refused and becomes a note to the lead (built in the multi-agent branch). So a clash is an exception, not a step.
2. The lead puts the parts together and solves the rest. Each solved clash is in Review under "Look first": "two agents changed this line, Kural put them together".
3. Only what the lead can't decide reaches you, inside the diff, with the words from VS Code that every developer knows: **Take Panel texts | Take Glossary | Take both**, and "Edit by hand".
4. The checks over all repos run *after* that. Before, it says "not checked".

I disagree with the review that calls the clash page the best screen. It is pretty, but it shows a drawn operator panel for each version of a line. The real Kural would have to build and start the panel three times for that. It also makes the rarest moment the biggest page.

### 5.6 The Board, and questions
**Job:** "I was away. What needs me, and what is ready?" With one running chat it has no job, so it must cost nothing: no number, no colour.

| Column | What is in it | Card |
|---|---|---|
| Needs you | Questions, failures, red pipelines | Project, title, the question, the answers |
| Working | Running and waiting jobs | Title and one line. A split: its slashes and "2 of 4 done" |
| To review | Finished or stopped, not committed | "25 files, 3 repos, checks passed", and what is not checked |
| Done | Committed today, folded | "Pull requests: pipeline running" |

- **Off the Board:** the three counts in the header (the columns show them), Pause all, the icons on every row (12 with a split), the agent panel, the "Split a big task" button. "Stop all" shows only while something runs. Project filter stays.
- **A card moves by itself.** Dragging stays only from To review to Done and back, with "Done" also in the menu of the card.
- **Click = open** that chat in the form you came from. The Board is a third tab beside Chat and Code, so you are always somewhere.
- Done has a use after all: it is where a pull request waits for the team.

| Scenario | Shown |
|---|---|
| First time, empty | "Nothing is running." No picture, no example button |
| 20 cards | Columns scroll. Done holds today only, older ones are in the chat list |
| Three agents want the same (`npm ci`) | One card: "3 agents want to run `npm ci`." [Allow] [Always here] [No] |
| The question needs words | [Answer] opens the chat with the cursor in the box |
| Answered in the chat meanwhile | The card is gone |
| Kural is behind other windows | One notification of the system per job, as in 1.x. Click opens the question |
| 900 px wide | One column with four headings, not a 2 by 2 grid |
| Enter with an empty box means yes today (F17) | Remove it. A yes needs a click, or the focus on the button |

### 5.7 Review
**Job:** "Check what changed in all repos, before my name is on it."

It is **not a page of its own**. It is the Changes panel made wide, with the chat still beside it. Same in Chat and in Code, where it is an editor tab like VS Code's view of all changes. So a note goes to the chat you see, and "Back to work" is not needed.

**Left:** files by repo, because commits, branches and checks are per repo. The check stands on the repo line: "cell-api, 18 passed" or "not checked, Run". On top, only if there is something, **Look first**: ask-first repo, a solved clash, you changed it too, many lines gone, files that run later (scripts, Dockerfile, pipeline). These are plain rules, no AI.
**Right:** all diffs in one scroll. The file you are in has **Undo** and **Keep**. Keep folds it and goes to the next one. That replaces "seen", J/K and "Keep all".
**Header:** the job, "7 files, 3 repos", a filter (this chat, everything, one agent), **Commit**. "Undo all" sits in the menu.

| Scenario | Shown |
|---|---|
| My own edits are in the same repo | Not in this list. "2 more files changed by you" opens them |
| One file has mine and Kural's | Marked "you changed this too" |
| 25 files or more | Texts and lock files folded: "12 files, only texts". Look first stays short |
| Picture, binary, moved, deleted file | One line: "deleted", "moved from …", before and after for pictures |
| Undo an old change after I edited on | It asks: "You changed 3 lines since. Undo them too?" In 1.x this loses work (audit D1) |
| Notes | Click a line, write. Header: **Send 2 notes**. Then "Kural is on it", and the changed files come back open |
| The answer to the notes | Filter "since my notes" |
| Kural still works on it | Same view, header "still working", no Commit yet |
| "Let another AI look" | In the menu, Quick or Deep, as in 1.x. The findings are notes |

### 5.8 Commit, push, pull request, pipeline
**Job:** "Hand this over to the team, in every repo it touches." This is one job, so it is one step. Commit opens at the place of the file list, not in a window over it:

> weld-module, 2 files. feat: wait for the gas pre-flow time
> cell-api, 2 files. feat: add PUT /settings/gas-preflow. **not checked**
> cell-panel, 3 files. feat: gas pre-flow slider
> Branch `feature/gas-preflow` (new, the same in all three)
> Pull requests into `main`
> **[Check, commit and open 3 pull requests]** (menu: commit only, commit and push, without checks)

The button remembers the last choice per project. The warning stands once, not three times. In Code, the Git panel stays exactly as in VS Code for one repo at a time.

**Pull requests at work** : fetch first and say when the target is ahead, ask for the target branch, a fixed text format, a Jira ticket if there is one, no "made by AI" line. So Kural writes the text with the template of the repo (`.azuredevops/pull_request_template.md`, `.github/…`) or the team's skill, and shows it before it goes out. Each text names the pull requests in the other repos and the order to merge.

**Azure DevOps and GitHub are the same to him.** Kural sees which one from the address of the repo. No setting.
- Signed in: Kural opens the pull requests and shows the pipeline.
- Not signed in: it pushes and opens the browser at the filled-in page. Both services have such an address. GitHub also takes title and text in it. For Azure DevOps I found branch and template only, so the text goes to the clipboard.
- Reviewers, work items and merging are policies there. Kural does not copy them. **Kural never merges.**

**The result is a list, one line per repo,** because with several repos one of them often fails:

> weld-module, pull request 412, pipeline running
> cell-api, pull request 87, pipeline running
> cell-panel, **push refused: main has 2 newer commits.** [Get them and try again]

| Scenario | Shown |
|---|---|
| Pipeline red | Card goes back to Needs you: "Pipeline failed in cell-api, 1 of 19 tests." [Fix it] [Open log]. The fix is a new commit on the same branch |
| Pipeline green, waits for a colleague | "waits for review", in Done |
| A colleague writes comments | "Mira wrote 2 comments." [Show]. They appear as notes in Review. Later |
| Direct push to a protected `main` | Azure DevOps refuses it. So New branch is the start when you stand on `main`, your branch when you already have one |
| Hook fails | Its last lines and [Fix it]. Never skipped quietly. VS Code's own agent commit does skip hooks |
| No name in Git yet (new computer) | Two fields, name and mail, once |
| SSH key refused | The reason and the command to try in a terminal, as 1.x does for marketplaces |
| Wrong commit | "Undo commit" until it is pushed |
| Some repos done, one not | The done ones stay done. Only the failed line has a button |

### 5.9 The robot card
**Job:** "Kural prepares the command for a machine. I look at the cell and send it."

| Today | Change | Why |
|---|---|---|
| Tap Enter | Click the card, then **hold Enter** (about 1.5 s). A tap does nothing | Enter is the most pressed key in a chat. After typing the demo already leaves the focus away. From a button it does not |
| Or hold the button with the mouse | Cut | His rule says key press. One way is safer than two |
| Green ticks for arc and robot | **Cut.** Only: "Kural can't see the cell. Look at it first." | Kural knows what a program printed, not what the robot does |
| Dialog over everything | A card in its chat. On the Board: "Command ready for cell-robot" [Open]. It can't be sent from the Board | It must never pop up while he types something else |
| Valid for ever | After 2 minutes: "Old." [Prepare again] | The cell has changed since |
| Always ends well | "Sent. No answer for 10 s. Look at the cell." Never sent again by itself | A lost connection says nothing about the machine |
| Name in the title | The name of the device stands on the button line too: "Hold Enter to send to **cell-robot**" | Two cells, two tabs |

Agents of a split, a voice, Auto, a queue and "Allow all" can never reach it.

**The hole behind the card.** In his work robots are also moved by a Python program on the laptop, over the network, with the robot maker's library. `python -m weld --robot …` or a test with a real address moves the robot, and SSH rules never see it. "Robots only move by your key press" is then not true. What to do:
1. Each Machine has its address in Kural. A command that names it goes to the robot card. This catches the honest cases, not an address in a config file.
2. In the project, a run command can be marked "moves a machine". It always goes to the card.
3. Where the system allows it, commands by agents get no network to a Machine's address. Claude Code's own sandbox covers Mac, Linux and WSL2, not native Windows, and its makers say it is not a security boundary.
4. The text in the app promises only what holds: "Kural never sends a command to this device without your key." Not "robots can't move".

This needs one spike before Beta, and somebody responsible for machine safety should read it.

## 6. What the final demo must show
Rule: the app itself has no demo sentences. A list outside the window, "Show me", starts the hard cases.

**Must**
| # | State | How he gets there |
|---|---|---|
| M1 | Split plan as a card in the chat, number changes, a written change makes a new plan | Type "Translate the panel to German", press Split into agents |
| M2 | The same card live, in Chat and in Code | Go, then switch the form |
| M3 | An agent's chat with its own box, message shown as "reads it after this step" | Click a line, type |
| M4 | Stop one, stop all, Go on, Throw away | Button on the card |
| M5 | An agent fails, Try again or Leave it out | Show me: "A check fails" |
| M6 | Limit reached, goes on by itself, API key link | Show me: "Limit reached" |
| M7 | Second job in the same repo works in its own copy, both on the Board | Send a second message in a new chat |
| M8 | Board with the four columns in all states, answers on the card, grouped question | Board |
| M9 | Result of the split in Review, filter by agent, two versions inside the diff, "not checked" until solved | Review on the finished card |
| M10 | Review of one chat, my own edits left out, Keep folds, notes sent to the chat beside it | Review |
| M11 | Commit over 3 repos with branch and pull requests, a result list with one refused push and its fix | Commit |
| M12 | Robot card: tap does nothing, hold sends, gets old, no false ticks | Type "restart the program on the robot" |

**Should**
| # | State |
|---|---|
| S1 | Pipeline red, back to Needs you, Fix it, green |
| S2 | Text of a pull request in the team's format, with the target branch |
| S3 | Not signed in to Azure DevOps: sign in, or open in the browser |
| S4 | "This is one piece of work, I do it alone" |
| S5 | Not enough left in the Session before Go |
| S6 | No internet, login ended |
| S7 | First copy of a repo: how to prepare it |
| S8 | Undo after I edited the file myself |
| S9 | Folder without Git |
| S10 | Board and Review at 900 px |

**Later:** comments of colleagues as notes, hook failure, name in Git, robot without an answer, 20 cards, notification of the system, size of old copies, Start at 14:30.

## 7. Numbers to aim for
Counted in the demo at 1440 by 860 (Review at 900 by 940).
| Place | Buttons and fields today | Goal |
|---|---|---|
| Board, one chat works | 14 | 9 |
| Board, a split works | 27, with an agent open 31 | 11 |
| Review, 7 files | 29 | 14 |
| Places from idea to pull request | 11 | 3 |

## 8. Questions for Adithya
1. Stop keeps the work, and Pause goes away. Good?
2. May the button say "Commit and open pull requests" as its normal text, and remember your choice?
3. Board: Done stays as a small folded column with the pull requests. Or cut?
4. Which of your commands on the laptop move a robot? We need two real examples for 5.9.

## 9. Sources
- Claude Code: [agent teams](https://code.claude.com/docs/en/agent-teams) (start with 3 to 5, one owner per file, plan before work, messages reach an agent directly), [costs](https://code.claude.com/docs/en/costs) (about 7 times the tokens when teammates run in plan mode), [agent view](https://code.claude.com/docs/en/agent-view) (needs input first, ready for review, working, completed; answer without opening; the pull request's state in the row), [desktop](https://code.claude.com/docs/en/desktop) (notes on lines sent together, state of the checks beside the changes), [waiting for the limit](https://code.claude.com/docs/en/interactive-mode), [worktrees](https://code.claude.com/docs/en/worktrees) (copying `.env`, never removing work), [sandbox](https://code.claude.com/docs/en/sandboxing)
- Cursor, now Grok Build: [changelog 7 May 2026](https://cursor.com/changelog/05-07-26) (Build in Parallel from a plan, dependent steps in order)
- VS Code: [Agents window](https://code.visualstudio.com/docs/agents/run/agents-window) (repo picker in Changes, Create PR commits and pushes first, its commit skips hooks), [merge conflicts](https://code.visualstudio.com/docs/sourcecontrol/merge-conflicts)
- Azure DevOps: [pull requests](https://learn.microsoft.com/azure/devops/repos/git/pull-requests), [templates](https://learn.microsoft.com/en-us/azure/devops/repos/git/pull-request-templates), [branch policies](https://learn.microsoft.com/en-us/azure/devops/repos/git/branch-policies), [az repos pr](https://learn.microsoft.com/en-us/cli/azure/repos/pr), [address of the create page](https://dev.to/eidellev/open-a-pull-request-in-azure-devops-from-powershell-575f) (a blog post, not Microsoft)
- GitHub: [create a pull request by address](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/using-query-parameters-to-create-a-pull-request)
- Kural 1.x: `docs/wiki/Parallel-Agents.md`, `Agent-Review.md`, `Devices.md`, `RELEASE_NOTES.md`, `docs/kural-core/README.md` (October measurements), branch `multi-agent-mode`
