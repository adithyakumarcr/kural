# Everything around the work: update, first start, settings, accounts, failures
Reviewed on 24 December 2026 against the second version of the demo, Kural 1.3 and other tools. Older than `decisions.md`, `final-design.md` and `demo/`: where they differ, those win. Names of pictures (`crit/…`, `team/…`) point to files that are not in this repository.

Evidence marks: [git] Kural 1.3 repo, [notes] RELEASE_NOTES.md, [doc] vendor documentation read today, [his words], [assumed] = nobody has shown it.

**The one idea: this area should be invisible.** Nobody opens Kural to see a welcome, a settings page or an error. Every wizard page, card and slider here is a cost. What stays must earn its place.

## 1. Verdicts
| Feature | Job in one sentence | Used today? | Verdict |
|---|---|---|---|
| Update from 1.3 | "Go on where I was, in the new version" | Every colleague gets it within a day; updates.js 14 commits [git] | **SIMPLIFY**: 3 pages become 0. It opens the last chat |
| First start | "Get to the first answer" | getstarted.js: 28 commits, the most touched single file outside chat and AI [git] | **SIMPLIFY**: 4 pages become the empty home page |
| Settings, 9 pages | "Change one thing, leave" | settings-page.js: 19 commits, rebuilt again and again; he: "minimal, linear journeys" [git, CLAUDE.md:1099] | **SIMPLIFY**: 5 pages |
| Look page | "Make it mine" | Asked for by him [his words] | **SIMPLIFY**: 52 controls and 198 words become 18 controls and about 25 words |
| Ready looks, my looks, share a look, corners, line spacing, side left/right, preview | None I can say in one sentence | Never existed in 1.3 [assumed] | **CUT** |
| AI accounts and usage | "Can I still work, and until when?" | account.js 19 commits; limits stopped his own project in October [git, docs/kural-core] | **KEEP**, one page, one small pop-up |
| What happens at the limit | "Don't lose my work, go on when you can" | Real, weekly with split agents | **SIMPLIFY**: it waits and goes on by itself. This moment is missing in the demo |
| Agents page (9 x 3 permission table, 4 options) | Already answered by repo access and by the plan card | [assumed] | **CUT** the page, keep 1 row |
| Personal rules page (2 controls) | "How I like my answers, everywhere" | Moods and "/" texts were used (#107) [notes] | **SIMPLIFY**: 1 row on the AI page |
| Project rules and memory page | "What does Kural know about this project?" | Fixed by him | **KEEP** as it is, plus 4 states (section 7) |
| Connectors, skills | "Let Kural use our tools" | Issue #105; team skills marketplace with SSH, used with his team [notes, git] | **KEEP**, one page with devices |
| Devices | "Work on the robot's computer" | 10 commits, 6 of them on one day [git]; fits his job | **KEEP** as a group on that page |
| Shortcuts page with the drawn keyboard | VS Code has this page already | [assumed] | **CUT**, 1 row opens VS Code's own list, filtered to "kural" |
| Voice page | "Talk instead of typing" | Newest work, no real microphone tried yet [voice report] | **SIMPLIFY**: off = 1 switch, on = 4 rows |
| Names it should hear, own phrases | | [assumed] | **HIDE** until real use shows wrong names |
| Notifications | "Tell me when I am needed" | Built, then repaired for the Mac [notes 514] | **KEEP**, 1 row |
| About page with the ring picture | Explains our architecture to the user | [assumed] | **CUT**, the version is a row in General |
| "Update by itself at night" | | Breaks 1.3's promise "never installed without asking" [notes 821]; Ubuntu needs a password | **CUT** |
| Profiles (personal, work) | "Private and company login apart" | 7 commits [git] | **HIDE**: Claude row, "Add another account". Shown only if a second one exists |
| Settings export, remove data, crash reports, log | Rare, but needed on a bad day | [notes] | **HIDE** at the foot of General |

## 2. The five decisions that change the design most
1. **One place for "Kural can't go on": the line directly above the chat box.** One sentence, one button. Same place in Chat, in Code and on the home page. 1.3 has 143 pop-up calls in its code (counted), and the demo shows none of the failures below, except a small computer that is off.
2. **No wizard.** First start is the empty home page. If the login is missing, that same line says so. A new user and an expired login are the same state, built once.
3. **After the update, no pages.** Kural opens the last chat with the same files. One line says what came along. Questions wait until they matter.
4. **At the limit Kural waits and goes on by itself**, and says when. The choice is on the spot, not in settings.
5. **Settings are 5 quiet pages**: Look, AI, Connections, Voice, General. Everything about the editor stays in VS Code's settings.

## 3. Failures
### Rules
| Rule | Why |
|---|---|
| **AI can't go on → the line above the chat box.** Grey dot = wait, amber = you are needed, red = work is in danger | It is where he looks when he wants something. Always the same spot |
| **No chat box on the page (Board) → same sentence, same button on the card** | One list of texts in the code, drawn in two places |
| **The editor's own trouble → VS Code's message, bottom right, as in 1.x** (save failed, extension, Git) | He wants Code exactly as before. VS Code already has good texts: "Failed to save", "Retry as Sudo", "Extension host terminated unexpectedly 3 times" (checked in 1.140) |
| **A pop-up window only before something is lost**: quit while agents work, delete, go back to 1.3 | VS Code's own guideline: "consider to not show anything and relax" [doc] |
| **Repair first, speak second.** Silent for 20 s | Claude Code already tries up to 10 times by itself and shows its own notice after 20 s [doc]. It reports each try as `system/api_retry`, so Kural knows without guessing |
| **One line at a time.** Order: disk, Claude Code, login, limit, internet, slow, stopped | Five agents at the limit = one line, not five |
| **A click on the sentence shows the program's own words, with Copy** | His users are developers. They want the real error, but not first |
| **What you typed is never lost.** It waits as "sent when possible", with a way to take it back | 1.x loses queued messages and unsent text [audit-core] |
| **It ends by itself.** When the cause is gone, the line is gone. No "Success!" | |

### All failures (picture: ear-m3.png)
"Here" = how likely in his and his colleagues' work.
| # | Failure | Here | Words above the chat box | One action | One level deeper |
|---|---|---|---|---|---|
| 1 | Offline | Often: a laptop on the robot's own network has no internet | "No internet. Kural sends this when you are back." | none | Grey, it is not an error. Editor, Git and the robot's terminal still work. Agents pause and go on by themselves |
| 2 | Company network blocks Claude | Likely at customers | "This network doesn't let Kural reach Claude." | Copy for IT | Certificate errors are not retried by Claude Code [doc], so this must not look like "slow" |
| 3 | Login expired | Sometimes | "Claude needs you to sign in again." | Sign in | The login belongs to Claude Code: signing out in a terminal signs Kural out too. One sign-in wakes all chats |
| 4 | Account without Claude Code (free plan) | Each new colleague once | "This account has no Claude Code. It needs a paid plan." | Use another account | The free plan does not include it [doc] |
| 5 | 5 hour limit | Weekly with 3 agents: in October five used it up in 35 min | "Claude's 5 hours are used up. Kural goes on at 15:40." | Go on now | See section 4 |
| 6 | Week limit | Sometimes | "This week is used up. Free again on Monday, 09:00." | Go on now | Days away: Kural never goes on by itself, it asks |
| 7 | API key: day limit or wrong key | Rare | "Today's 10 dollars are used." / "This key doesn't work." | Raise to 20 / Change the key | Money is never spent without a limit |
| 8 | Claude Code missing | Each new computer | "Kural works with Claude Code. It isn't on this computer." | Install | Progress in the same line: "Installing Claude Code, 40 s". Installed but not found (nvm): "Choose the file" [notes] |
| 9 | Claude Code too old | Homebrew, WinGet and apt don't update it by themselves [doc] | "Claude Code is too old for this Kural." | Update | Can't finish by itself: opens the terminal with the command filled in |
| 10 | Claude Code too **new** for Kural | Real risk for one maintainer: the default for `-p` will change to a mode without the plan login [doc] | "This Claude Code is newer than Kural knows." | Update Kural | Kural must check what it can do at start, not the number only |
| 11 | No Git | New Windows PC | Nothing, until Split or commit is pressed: "Splitting work needs Git." | Install Git | Folder without Git: "This folder has no Git yet." Turn on Git |
| 12 | May not write | Often with Docker: files made in a container belong to root | "Kural may not write to cell-deploy/data. It belongs to root." | Show the fix | Puts the command in the terminal, he presses Enter. Kural never runs sudo |
| 13 | Folder gone (renamed, stick pulled, network drive) | Sometimes | "weld-module isn't where it was." | Find it | Today such a chat "runs" for ever [audit-core D5] |
| 14 | Disk full | Docker images and 3 copies with node_modules | "The disk is full. Kural stopped, nothing is lost." | Free 1.2 GB | Shows Kural's own leftovers, never other files. Before a split: "3 copies need 1.8 GB, you have 900 MB." |
| 15 | Agent crashed | Sometimes | Kural starts it again once, silently. Then: "This agent stopped by itself. Its 3 changed files are kept." | Go on | The other agents go on. Undo must still work [audit-core D2, D3: broken today] |
| 16 | Kural crashed, or the power went | Rare | "Kural closed unexpectedly. Everything is back, one answer had stopped." | Go on | Same words for both. Report is behind the sentence. Twice within 2 minutes: starts without extensions and says so |
| 17 | Very slow answer | Often | 0 to 10 s nothing new, then the seconds. 20 s without data: "Claude is slow right now. Kural keeps trying." After the last try: "Claude doesn't answer. Your message is kept." | Stop / Try again | A long command is not a slow AI: "docker build, 3:12" with its last line |
| 18 | Connector signed out | Azure logins end regularly | "Azure DevOps needs you to sign in again." | Sign in | The answer goes on without it and says so. Cursor users complain when this state hides on a setup page [doc: forum 168265] |
| 19 | Robot or device not reachable | Often: cell switched off | "cell-robot doesn't answer." | Try again | Only checked when needed. Kural never polls a controller |
| 20 | Device has a new identity | After service reinstalled it | "cell-robot looks like another computer. Was it reinstalled?" | Yes, connect | Never by itself, never by voice |
| 21 | Extension broken | Rare | VS Code's own message, bottom right | VS Code's | The AI must keep working when extensions crash. Doesn't fit 2.0: "off for now" in the Extensions list |
| 22 | Extension not in our store (Pylance, Remote SSH) | Python and Docker people, first week | In the empty search result: "Microsoft allows Pylance only in its own editor. basedpyright does the same job." | Install | Otherwise Kural looks broken |
| 23 | Update failed | Rare | On the "Update" button in the title bar: "The update didn't work. You still have 2.0.0." | Try again | Second time: "Download it" and do it by hand |

Same rule, not a failure: **quit while agents work.** Window: "2 agents are still working." Buttons: Let them finish / Stop and quit.

## 4. AI accounts, usage and the limit
**Title bar:** a small meter and "34%". Click = small pop-up, not a page: "5 hours 34 %, free again 15:40. Week 12 %, free again Monday." One link: AI settings. From 80 % amber, at the limit it reads "15:40". No setting for the 80 %. (1.3 has the same: number of the short limit, week only on hover, orange from 80 [his words].)

**The limit, minute by minute**
| Moment | What Kural does | What he sees |
|---|---|---|
| 80 % | Nothing | The number turns amber. No message |
| He presses Split at 70 % | The plan card compares | "This may reach your limit before it is done." |
| 100 % | Agents finish the step they are in (Claude gives a short allowance for this [doc]), then pause. One notification if he is away | The line of #5. Chats show "until 15:40". Editor, Git, tests: normal |
| He types anyway | Message waits | "Sent at 15:40", with a cross |
| "Go on now" | Small menu | With the API key / With ChatGPT (or "Add an API key", "Sign in to ChatGPT") / Don't go on by itself |
| ChatGPT takes over | Chat is handed over | A thin line in the chat: "ChatGPT goes on from here." Back to Claude: asks, never by itself |
| 15:40 | Goes on by itself | The line disappears |
| The laptop slept over 15:40 | Asks | "Your limit is free again. Go on with 2 chats?" Go on |
| Hits it a third time in a row | Stops waiting | Asks. Claude Code does the same after three times [doc] |

Why "wait, then go on" and not "ask me" (demo): Claude Code does this by default now, the Claude desktop app offers it as a tick box [doc]. **But not for `claude -p`, the way Kural starts Claude** [doc]: Kural must build the wait itself. Permission questions still stop it, robots never go on by themselves. Switching from Opus to Sonnet does not help at the 5 hour or week limit, they count all models together [doc], so don't offer it there.
Not solved: Anthropic does not allow other products to offer Claude login or limits without approval [research.md 98]. The sign-in must stay Claude Code's own window. The meter needs his decision.

**AI page** (ear-m2.png), 8 rows: Claude with two thin meters, API key, ChatGPT; then "At the 5 hour limit", "New commands: Ask me / Run them, ask when risky", "Your own rules: CLAUDE.md". Gone: cards, numbers 1 2 3, arrows to reorder (the order is decided), model (belongs in the chat box as a small menu, today that button jumps to settings), warning slider.

## 5. Update from 1.3
Job: "Let me go on working." Real worry of colleagues: "Are my chats gone?"
| Step | Now in the demo | Decision |
|---|---|---|
| Before | "Kural 2.0 is ready", Install and restart, What's new, Later | Keep. Add one case: "One chat is still answering." Buttons: When it is done / Now |
| During | Splash | Say the time before closing: "Kural closes for about a minute and opens again as 2.0." On Windows the silent setup shows nothing: people start Kural again in the middle. 2.0's setup needs a small window. (The minute is a guess, measure it) |
| After 1: "Everything came along", 8 ticks | Bragging | **Cut the page.** Open the last chat with its files, in the Code form, because that looks like 1.3. Line above the box: "This is Kural 2.0. Your 214 chats and 17 extensions are here." One button: What's new |
| After 2: "Which folders belong together?" with 12 switches | A question about a concept he doesn't know yet | **Move.** One folder = one project, nothing is guessed. In the project menu, once: "weld-module, cell-api and 2 more were often open together. Put them together?" |
| After 3: "Where did it go?", 8 numbers on 2 pictures | A manual | **Move** into What's new, 3 pictures: Chat and Code, projects, Board |
| Something didn't come along | Missing | Only then a line: "2 extensions don't fit yet. They are off." Show |
| Failed | Missing | 1.3 opens again: "The update didn't work. You still have 1.3, nothing is lost." Try again |
| Go back | On two pages and in About | One place: General, for 14 days. Window: "Your files are not touched. Chats from 2.0 stay readable in 1.3." Go back / Stay |

**Put into 1.3.0 before it ships (new, not in migration.md):**
- 1.3 has no "skip this version" (updates.js:229-231). Whoever goes back to 1.3 is asked every day to install 2.0 again. Remember the version he left.
- Already known there and still the worst: the download hangs for ever on a full disk; Ubuntu swaps the files while 1.3 runs.

## 6. First start (ear-m4.png)
Demo: Hello, Which AI, Look, First project = 4 screens, "Skip all" on each. When every page has a skip button, the page is not needed.
**New:** the home page without a project. Heading, the line, the chat box, two buttons: Open a folder, Clone a repo.
| Case | The line above the box |
|---|---|
| Claude Code there and signed in (most colleagues) | nothing. One click to work |
| Not installed | #8, Install, then the next row |
| Not signed in | "Kural works with your Claude account." **Sign in**. Quiet link: Other ways (API key, ChatGPT) |
| Browser is open | "Waiting for your browser." Open again. Closing the browser window costs nothing |
| Signed in, Kural tests it silently with one tiny question | nothing, or #2 / #4 |
| He just types, no folder | Works. At the first file: "Saved in ~/Kural/weld-timer." |
| Folder with someone else's code | VS Code's own question "Do you trust the authors?" as in 1.3. **Not decoration:** `claude -p` runs a repo's hooks and servers even in a folder nobody trusted [doc] |

**Look is not a step.** Dark or light follows the computer, peacock is the default, the rest is one click on the gear. Nobody picks a font before the first line of code.

## 7. Settings
Test for each row: would he miss it after the first week, and is there no better place for it? Rows, not cards. Name left, control right, a second line only if the row would be wrong without it. Max 8 rows, no scrolling at 1440 x 860. Everything counts at once, no Save.

| Page | Rows |
|---|---|
| **Look** (ear-m1.png) | Theme: Light, Dark, System. Colour: 10 dots and a plus. App font. Code font with one line of sample code. Text size − 13 + |
| **AI** (ear-m2.png) | see section 4 |
| **Connections** (ear-m5.png) | see section 8 |
| **Voice** | see section 9 |
| **General** | Notifications (When I'm away, Always, Never). Keep the computer awake while agents work. Keyboard shortcuts: Open. What leaves this computer: Read. Kural's storage, 1.2 GB: Free up. Version, up to date: Check. Go back to 1.3 (14 days). Foot: Report a problem, Log, Remove Kural's data |
| foot of the list | **Editor settings**: opens VS Code's own page |

### Look, exactly
- The app is its own preview: it changes while you click. No preview column, no mini windows.
- Colour names only when you point at a dot. The plus opens a small field: any colour or a code like #E2001A. "Kural keeps it readable" is our job, not a sentence.
- Fonts in one menu, each name written in its own font, last entry "Another font…". Not found: "Not on this computer." in the menu.
- "Back to normal" appears only when something was changed.
- He came with a theme from the store (One Dark Pro): the editor keeps it, one extra row appears: "Editor theme: One Dark Pro. Use Kural's". Otherwise there is no such row.
- Very big text, 900 px wide: rows break into two lines, the control below. At 900 px the page list becomes a menu, not nine tabs.

### What is a VS Code setting instead
Rule: **Kural Settings = the same in Chat and Code. VS Code's settings = inside the editor.** `Ctrl ,` in Code opens VS Code's as always, in Chat it opens Kural's. The search (Ctrl P) finds both and says which one. Cursor had two pages with one name, and users could not tell them apart [doc: forum 164457].
| 1.3's 47 `kural.*` settings | How many |
|---|---|
| Become rows in Kural Settings: notifications, awake, text size, limit (3) | 6 |
| Stay in VS Code's settings, unchanged: tab completion (9), program paths (2), selection buttons, Explorer colours, browser (2), Claude Code setup, local model size, updates (2), debug views | 20 |
| Become files: "/" texts | 1 |
| Gone: Model Router (12), moods (2), start model, mode and intensity (Kural remembers the last), workspace colour, welcome page, Gemini path | 20 |

### Rules and memory (page of the project)
Keep the page. Add what happens in real repos:
| State | Show |
|---|---|
| No rule file | "No rules yet." Let Kural write one |
| Many files | Grouped by repo, more than 5 folded: "3 more" |
| **A file Claude doesn't read** | In a project with several repos Claude Code reads only the first repo's files. The others need an environment variable, and even then their `AGENTS.md` and their rules "for .vue files" are not read. An `AGENTS.md` beside a `CLAUDE.md` is skipped too [doc]. The demo's own cell-api (`AGENTS.md`) and cell-panel (`design.md`, for .vue files) are exactly this. **Kural must hand these files over itself**, or the page lies |
| Kural learned something | In the chat: "Remembered: cell 3 is for training." Undo. Never silent |
| Memory empty / wrong | "Nothing yet." / click, change the text, done |
| Personal rules | Not here, not a page: one row on the AI page |

## 8. Connections (ear-m5.png)
One list, three groups: **Services** (Azure DevOps, GitHub), **Skills** (from the team's Git), **Devices**. One button "Add". Each row shows one thing at the right: a switch, or, if it needs him, a button ("Sign in again"). Fine = no words.
- The Extensions view in Code keeps its tabs Extensions, Plugins, Connectors, as in 1.x. Same list, same state. Browsing the catalogue happens there, "Add" opens it.
- On here = usable in all projects; a project can switch one off on its page. **Not for robots: a device that can move must be added to a project by hand.**
- Off without removing: asked for in #105, keep.
- Adding a service that writes: asks before each write, as in 1.3.
- Adding a device: name, address, user, password once ("used once, never saved"), "It can move" is **on** until he turns it off. The demo's form has no address and no user, so nobody can judge it.
- Team skills: Git asks for a login or the SSH key fails: "Git didn't let Kural in." Copy the command to try.

## 9. Voice
| State | What is shown |
|---|---|
| Off | Only the small microphone. First click: "Talk to Kural. English. Stays on this computer. Needs about 1 GB once." **Turn on** (a new user downloads 631 MB plus a 412 MB voice [voice report]; the demo says nothing) |
| Loading | A ring around the microphone, "480 MB of 1 GB" when pointed at. He goes on working |
| System asks for the microphone | Only now, not at start |
| Ready | Once: "Hold Alt K and talk." Then never again |
| Listening | The words appear in the chat box while he speaks, the microphone is filled. No panel, no example sentences (they belong to the demo bar) |
| Understood | The screen moves. Nothing else |
| Unsure | "preflow.py or test_preflow.py?" 1 / 2, above the box |
| Nothing heard / not understood | "I heard nothing." / the words stay in the box, he fixes them and presses Enter |
| Not allowed, no microphone, headset gone | Line above the box: "Kural may not use the microphone." Open system settings / "No microphone found." / silent, text only |
| Robot | "Yes" by voice is never enough: "Press the key at the robot card." |

Page when on: Talk (Hold, Tap) with the key, Microphone with a live level, Answer aloud, Voice and speed (speed was asked for in 1.3 [git c239f70]). Test on Windows and Ubuntu: VS Code gives Alt to the menu bar.

## 10. Notifications, privacy, updates
- **Three reasons only:** needs you, done, stopped. One per chat, the new one replaces the old one. Three agents of one job = one. Only when he is away. Click opens that chat. The system is asked for permission at the first real one. Blocked: a line in General, "Your Mac blocks Kural's notifications." Open. On an unsigned Mac app they show as "Script Editor" and can't be clicked [notes 516]: a certificate fixes that.
- **What leaves this computer**, one short text, no switches: "To Claude: what you write, the files Kural reads for you, what commands print. To GitHub: the question if there is a new Kural. Nothing else, no counting. Your voice stays here, only its words go." Colleagues will be asked this by customers. **Before we print it:** 1.3 can send `.env` text from tab completion and commit messages [audit-features D2, D6].
- **Update of 2.x:** no message. The word "Update" appears in the title bar. Click: "Kural 2.0.1, fixes only." Restart and update. Agents working: "When they are done". Never at night, never by itself.

## 11. What the final demo must show
Put a menu **"What if"** in the grey demo bar, outside the app: Everything works, No internet, Slow answer, Limit reached, Login expired, Claude Code missing, No Git, May not write, Disk full, Agent stopped, Kural crashed, Azure signed out, Robot not reachable. One state `S.fault`, one text list, one small component above the chat box (chat, side, home), the Board card reads the same list.

| # | He does | He must see | Rank |
|---|---|---|---|
| 1 | What if: Limit reached | Line, "15:40" in the title bar, agents paused on the Board with the same words. Go on now: menu. Pick ChatGPT: thin line in the chat. "Everything works" = 15:40: goes on by itself | must |
| 2 | What if: No internet, types, Enter | Message waits, cross takes it back. Terminal still runs `pytest`. Internet back: it is sent | must |
| 3 | What if: Login expired, Sign in | "Waiting for your browser", 2 s, line gone, message goes | must |
| 4 | Start with: First start | Home page of section 6, both ways: with and without Claude Code. Install, Sign in, Open a folder. 3 clicks | must |
| 5 | Start with: Update from 1.3 | 1.3, message, closing, opening, last chat with one line. What's new. Then General, Go back | must |
| 6 | Settings | 5 pages. Look: every row changes the app at once, plus = any colour | must |
| 7 | Click on 34 % | Pop-up, not a page | must |
| 8 | What if: Agent stopped / Kural crashed | Line, Go on, files still listed, Undo works | must |
| 9 | Rest of "What if" | Line and button, each button does something | should |
| 10 | Microphone, Turn on | Loading ring, "Hold Alt K", words in the box; one failure (not allowed) | should |
| 11 | Rules page of a new project | Empty state, "Let Kural write one" | should |
| 12 | Connections, Add, Device | Form with address and user, "It can move" on | should |
| 13 | Close the window while agents work | The window of section 3 | should |
| 14 | Update failed; "Update" in the title bar | Section 10 | should |
| 15 | Notification of the system, click opens the chat | | later |
| 16 | Second account, device with a new identity, network blocks Claude, extension not in the store | | later |

**Take out of the demo:** Look preview, ready and own looks, share, corners, spacing, side; Shortcuts page; About page; Agents page; Personal rules page; wizard frame with steps and skip; "Everything came along" and "Where did it go?" pages; the panel of sentences while listening.

## 12. Not checked
GitHub issues (no access here: issue numbers come from notes and commits); the project docs decisions.md and voice-spec.md I read as local copies of 24 Dec, a later round may exist; nothing was asked of colleagues, so "here" in section 3 is judgment unless a source is named; no Mac or Windows was run; the update time, 1.2 GB, 1.8 GB and 214 chats are example numbers.
Sources read today: code.claude.com/docs/en (errors, interactive-mode, headless, memory, setup, desktop), support.claude.com article 15036540 (plan and `claude -p`), code.visualstudio.com/api/ux-guidelines/notifications, learn.chatgpt.com/docs/reference/settings.md (Codex: Appearance has theme, accent, fonts, share), forum.cursor.com 164457, 167882, 168265.
