# Kural 2.0: decisions by Adithya
Six rounds, 24 and 25 December 2026. The last round wins over the rounds above it.

## First round (24 Dec 2026)
| Topic | Decision |
|---|---|
| Colour | Peacock turquoise is the accent. Light and dark both. He likes the light theme of the project home. |
| Slash strokes | He loves them. Icon: a K with only TWO strokes on each side (top and bottom), maybe a KK. It must say "agentic code app", not "vibe coding app". |
| Fonts | He wants to see samples of different fonts in the UI. |
| Voice | The core idea. Kural means voice in Tamil. Voice is part of the whole app, not only of the chat. A developer should not need the keyboard: "open this file and go to the line where this happens", "explain line 220 and the 10 lines from there". Keyboard only when he wants to edit a line, and even that can be done by voice. |
| Mute | Not everybody can speak at work, but they may want to listen: mute the microphone, a box opens, you type, Kural still answers aloud. |
| Search & Ask | No separate block. It becomes part of the voice / chat box. |
| Model Router | Hardly used, because Opus does everything. Take it out of the way. |
| Terminal | Can also run inside the chat box, so people stop going back and forth. |
| Projects | Come back with a new meaning: one Kural works on several projects, each with its own context. Context can be shared: a repo can be "context only" (read, no edits), e.g. working on the application with backend and frontend as context, and the other way round. |
| Windows | One application, one window. Never several Kural sessions. Multi-monitor is not needed. |
| Split | A button. 3 agents to start with; more when the user asks for more. (Twelfth round: no button. Agents come by words, as many as the user says) |
| Board | Loves the Kanban board and the project drop-down. |
| 1.x | Ship 1.3 with voice, then only fixes. |
| AI | Claude first (most developers there use it), then API key as an option, ChatGPT as plan B. In this order. |
| Base | Kural around VS Code, as thin as possible: extensions and VS Code's security updates come from VS Code; he does not want to maintain the rest. |
| Platforms | Mac, Windows, Ubuntu. |
| Next | A design of ALL pages with the whole flow in one PDF. |

## Second round (24 Dec 2026, afternoon, by voice, after the design book)
| Topic | Decision |
|---|---|
| Accent colour | Peacock stays the default, but the user can choose. About 10 colours to start with, each good in dark and in light, plus any colour he wants. |
| Font | Number 2: Hanken Grotesk (code: JetBrains Mono). |
| Listening | Hold a key to talk is the default. The user can change it in the settings. |
| Code form | For agentic coding. Keeps the explorer (file and folder structure) and easy navigation, as today. |
| Chat form | For vibe coding and ideas. |
| Both | Always intact, in the same project. While coding he can go to Chat and back. Chats are organised so that he can come back to them again and again. |
| Rules and memory | Users can set memories and rules for their agents: how they want things done. |
| Moving from 1.x | Must be easy: a normal update of today's Kural installs 2.0 and everything comes along. |
| Way of working | Use multi agents whenever and as much as possible. |
| Next | A clickable HTML demo of how Kural 2.0 feels (update, setup, open a workspace, code, terminal, find, voice as a demo). Not a working app. |

## Third round (24 Dec 2026, evening, after the first demo)
| Topic | Decision |
|---|---|
| Voice | Off when someone opens Kural for the first time. The user turns it on. It must not be in the foreground and must not feel like an accessibility feature: only a small microphone in the chat box |
| Mute | No Mute button. Voice is on or off; "Kural answers aloud" is a setting inside voice |
| Chat box | Belongs to the chat: inside the chat column in Chat, beside the code in Code. No bar over the whole window |
| Side panels in Code | Explorer, Git and everything else look exactly as before (VS Code, as in Kural 1.x), because developers are comfortable with that |
| Rules | No switches. Show which rule files exist, with a one-line summary each: CLAUDE.md, AGENTS.md, any .md in .claude/rules (security.md, design.md ...). A file can be added from there |
| Memory | One box with a summary, not a list of points. A click shows the full text |
| "How agents work here" | Not needed. Removed |
| Where rules and memory live | In the project, on one simple page. Never in Kural's settings: those are for Kural in general |

## Fourth round (24/25 Dec 2026, night)
The wish: a minimalist look, nothing cluttered, no box in a box, turquoise only where needed, the whole application finished in the demo, then straight on to coding. First principles: which features are used, which make sense.

| Topic | Decision (made while building the demo, Adithya can change each one) |
|---|---|
| Look | Three flat surfaces, thin lines only between panes, no cards. Neutral greys. Turquoise only for the one main button of a view, keyboard focus and switched-on controls. Amber only for "waits for you". Details: `final-design.md` |
| Slashes | One slash is one agent, nowhere else decoration. It leans and moves while the agent works, amber when it waits, red when it stopped by itself, upright and green when it is finished and not looked at yet |
| Pages | Chat, Code, Board, one page per project (repos, rules, memory), Settings. Gone: project home, all chats, review page, split, result, clash and commit windows, welcome and "where did it go" pages |
| Chat | Repo chips, folder, Rules and Split buttons left the head of the chat. Finished work is one line that unfolds. The preview stays closed until there is something to see |
| Changes | One place for review, notes, commit, pull requests and pipelines, beside the chat |
| A chat owns its changes | Undo, numbers, commit and pull request hold only what this chat did. It has its own branch from the first change |
| Commit | An open question or a failed check stops it. "Commit and open pull requests" is one step, one line per repo afterwards |
| Settings | Nine pages became five: Look, AI, Connections, Voice, General. Look has five rows: theme, colour, app font, code font, text size |
| First start, update | No wizard. First start is the empty chat. After the update the last chat opens, with one line |
| When Kural can't go on | One line above the chat box, one sentence, one button. At the 5 hour limit Kural waits and goes on by itself |
| Robots | A command for a machine is only sent by holding Enter on its card or in its terminal. Kural never says "the arc is off", it can't know that |
| Modes | Agent, Plan, Auto. A question is simply answered in each of them |
| "Keep" | Only in the editor. A commit keeps too |

## Fifth round (25 Dec 2026, after the final design)
| Topic | Decision |
|---|---|
| Settings | A floating window over the page the user is on, no full page |
| Projects on top | Pin projects so that they stand on top like the tabs of a browser, with colours that say what works, what needs the user and what is complete. In the same row as Chat, Code, Board. Moving slash = works, amber number = needs you, green = finished and not looked at, red = stopped by itself |
| Notifications | Pop-ups when something is done, in the style of the system and with a number. On by default for every chat the user is not looking at, not while the Board is open |

## Sixth round (25 Dec 2026, start of the real build)
| Topic | Decision |
|---|---|
| Where | On top of the Kural repository, in the new branch `feat/2.0` |
| Systems | Linux first. When it is solid, move to the Mac. Windows not for now |
| Who | Six agents, one per area, and one lead who joins everything. Each works in its own Git worktree |
| Pace | Quick. Small steps that can be started and looked at |

## Seventh round (26 Dec 2026, after the first morning of use)
| Topic | Decision |
|---|---|
| Folders | A folder can be added to a project from everywhere: the K menu, the project's menu, File in Code, the Explorer |
| Welcome page | It is back: Start, Recent, colours. Shown when no project is open, or at every start if switched on |
| Zoom | Ctrl and + zooms the whole window, chat and Code together. VS Code's own zoom is gone |
| Colours | Backgrounds, accent colours, themes for Code and a colour per project, in Settings and in the K menu |
| Computers | The saved SSH computers of 1.3 are back: terminal, a chat that works there, the desktop through an installed program |
| Closing | Closing a project keeps its folders and chats; it stands under Recent. Taking it out of Kural is separate |
| Upgrade | 2.0 is the package `kural` and replaces 1.3. Its data stays apart: 1.3's is only read and copied on request |
| Ctrl K | VS Code's comment box is out. A small card of Kural's own stands at the lines, as wide as the chat box, in the same look: change, ask, chat. A change is shown in the code itself, red and green, until Keep. What a chat changed shows its old lines the same way |

## Eighth round (26 Dec 2026, 20 points after the first day of use)
Written out in [eighth-round.md](eighth-round.md); it wins over older pages. How voice listens and interrupts: [voice-loud.md](voice-loud.md). Added while building:
| Topic | Decision |
|---|---|
| Another AI | It gets only the text and files on the card, once, after a yes, in every mode. It works in an empty folder, never in the project |
| Low chats | When chats on top of each other can't be read any more, the active one gets the height and the others keep their row of tabs |
| "Run the tests" by voice | After a yes it goes to Claude, not into the terminal: there the rules for permissions and machines hold |
| VS Code's questions | Drawn in the window in Kural's look, never as system windows |
| Tooltips | One look. The system's own box only where the editor would cover Kural's |

## Ninth round (26 Dec 2026, 11 points after alpha.2)
Written out in [ninth-round.md](ninth-round.md); it wins over older pages. Added while building:
| Topic | Decision |
|---|---|
| Chats on ChatGPT | OpenAI's program has only Kural's seven tools (`isolatedDynamicTools`, from 0.180); anything else it does ends it. After a restart it hears the conversation as text |
| Not with ChatGPT | Skills, connectors, helpers, the web and a linked computer: only Claude has them, and the chat says so |
| Pictures from the web | Only after a click, and only from the internet: never from an address in his network, not by a redirect or a name that points there either |
| Width of the chat | A share of the window, kept apart for one chat, several chats and small windows. A click on something of the editor makes a very narrow editor 480 wide |
| Folders of chats | Made in a chat's menu, "Move to folder". The heading stands in the list only when there is one |
| Taking a folder out | At once, with Undo until Kural is closed. Nothing on the disk changes |

## Tenth round (26 Dec 2026, 11 points after alpha.3)
Written out in [tenth-round.md](tenth-round.md); it wins over older pages. Added while building:
| Topic | Decision |
|---|---|
| Questions of the editor | Kural's page draws them. No word from the page within 2 seconds: VS Code's own box. A question of another project waits, with a number at its tab. Enter, Space and Esc don't count for the first 0.3 s |
| Esc | Stops an answer that runs, never a chat that waits for his answer. A click beside a question doesn't close it |
| Tab completion | Automatic: the model on this computer (Ollama, qwen2.5-coder base); Claude only when there is none. Offered once, downloaded only by a click. VS Code's own wait before a suggestion is taken out |
| Files he adds | By their path, readable for the AI without a question, their folder not. Pasted ones are kept with the chat (`chats/<id>/added`); a fork gets copies |
| Ctrl+Space | The frame takes it before VS Code. Ctrl+P opens the same box. On a Mac only Cmd+P |
| Two projects with one name | Allowed; the folder stands beside the name |
| Not done | VS Code's boxes with pictures or tables dim only the editor; at 900 wide its small boxes sit left of the middle; the graph can name another repository than it shows until one is clicked |

## Eleventh round (26 Dec 2026, late evening)
Written out in [eleventh-round.md](eleventh-round.md); it wins over older pages.
| Topic | Decision |
|---|---|
| Direction | Design and features are good now. Security, stability and optimisation come first, for the move from 1.x and for fresh installs on Linux, Mac and Windows |
| Agents | Kural's own tool for Claude and ChatGPT, every agent a chat inside the leading chat, all in his files |
| Tab model | `qwen2.5-coder:1.5b-base` stays the first choice. Measured on his computer with real typing (811 keys, Python, C++, JavaScript, YAML): 1.5b median 64 ms, 97 % within 150 ms, next word right 85 %, whole line right 57 %. 3b: 102 ms, 79 %, 87 %, 61 % |
| Release | He merges the pull request to `main`; then a pre-release v2.0.0-alpha, later the beta |

## Rounds 12 to 17 (26 and 27 Dec 2026, security, stability and optimisation)
No new features. What was decided while repairing:
| Topic | Decision |
|---|---|
| A file changed on disk while he has unsaved text | "Save my text" keeps what changed on disk in other lines; his text wins only where both changed the same ones. The question goes away by itself when it is over |
| Closing | Asks also when a part of a chat can't be saved. A command that doesn't listen is ended before Kural goes. A server or a browser a chat started on purpose goes on |
| A host that hangs | The page keeps what he typed and sent in its own store until the host has it |
| A push that was cut off | "doesn't know if this was pushed"; Kural looks at the server's branch by itself for 10 minutes |
| A file of Kural that can't be opened | An important one: Kural doesn't start with an empty copy, says which file, and starts by itself once it can be read. A small one (usage, limits, models, the updater's note) counts as not there. The lists of what ran before (commands, servers, addresses) don't keep it from starting either: they are read later and never written over unread |
| A folder that is away | Undo looks once more before it says so. A write that ends while its folder is really away goes on waiting: the chat did not delete the file. It is recorded once the folder is back ("perhaps not all of it is from this chat"), and until then Undo says that the folder is away. A whole folder without Git that went away while a command ran counts as deleted, with that same mark: once the folder is there again, Undo brings back what was in it |
| Installed by MacPorts, and sqlite3 | Known programs: no robot card. /opt/local counts only on a Mac. What sqlite3, psql, mysql, vim, tar and others like them give to a shell inside them is judged like a command, also from a file or a heredoc; an encoded text asks. So is what ssh, scp and sftp start here themselves (ProxyCommand) |
| A command on another computer that a signal ended | Its exit code comes with the name ("Exit code 139: Segmentation fault") |
| `release-2.*` branches | GitHub builds and tests them on all systems, and never releases from them |
| Paths on Windows | One folder is one folder by whichever letters and slashes a program writes it: compared in one helper per side (`app/frame/paths.js`, `bridge/paths.js`, the host's `real()`, the page's `sameFolder()`). A whole drive is not a project |
| What Kural started for itself | Sign-ins, checks and installers end with Kural, also after a crash at the next start. A chat's server or a browser it started on purpose, apps and terminals stay as before |
| Installers | Fetched whole over https into a folder of their own, run only if the last address belongs to that company. Test copies (`KURAL_TEST_COPY`) can't install, sign in or download at all |
| Trust given later | The folder gets back the access that "No" took. Context only that he chose himself stays |
| Another build than last time | VS Code's kept list of its built-in extensions goes at the start, also after an installation by hand (`app/frame/fresh.js`) |
| Commands on Windows | Auto asks as Agent does. `dir`, `type` and `where` are reading commands. npm, node and python ask as on Linux in Agent |

## Auto, Run and the search box (29 Dec 2026)
| Topic | Decision |
|---|---|
| Auto | "Like god mode": the same as Auto in Claude Code. No card for `main` (commit, merge, pull, push, release), for connectors, rule files or a Mac's private folders, for opening a website or leaving one. This wins over rule 3 and over every "Auto too" on older pages |
| What still asks in Auto | What Kural recognises as a robot, a device or another computer (rule 1; see 1 Jan 2027 below), a repository he locked himself, a file that may be secret on its way to ChatGPT, sending a form, paying, deleting, accepting or signing out on a website, a file sent to a website. A spoken message goes by the rules of Agent. Publishing in the browser stays refused |
| Auto on Windows | As everywhere since 1 Jan 2027 (below) |
| Run | Beside Copy at every command in an answer. It goes into the terminal at the bottom of Code: the one he sees if nothing runs in it, else another free one, a new one only when there is none. Never one on another computer. A command that reaches another machine is only written there; his Enter starts it |
| A chat's own branch | Made at the first change that waits for a commit. A stash, a switch or a pull alone makes none: he stays on the branch he asked for |
| The search box | Has a close button at the top right, also while an answer is shown |

## Pictures and the mode (29 Dec 2026, alpha.9)

| What | Decision |
|---|---|
| A picture, opened | Takes the whole window. Zoom with the wheel, a pinch, the buttons, + and -; pulled with the mouse; a double click or a click on the per cent goes between all of it and its own size (0 and 1). Two fingers on a touchpad move it |
| What the AI only makes to show | Lies in the chat's own folder (`chats/<id>/made` in Kural's data), never in a repository unless he wants the file there. Written without a question in every mode, also in Plan. Agents use the folder of their chat, a fork gets a copy |
| When it goes | With the chat. A deleted chat can come back for 30 days, then the disk is freed. Pictures from ChatGPT and Gemini go then too |
| The mode of a new chat | Agent or Auto, as he chose it last, in every project and after a restart. Plan isn't kept. "Build it" goes back to the mode before Plan, a fork keeps its mode. Before he ever chose Auto it is Agent. What he says by voice still counts as Agent |

## Auto: nothing on this computer asks (1 Jan 2027, alpha.10)

His words: "any operation on this PC I don't have to hold and press Enter, when in Auto".

| What | Decision |
|---|---|
| Runs at once in Auto | Everything on this computer: containers, sudo, a program of his own that Kural can't look into, cron, hidden text, a PATH of its own, also on Windows and a Mac. That Kural can't see into something is no reason to ask |
| Still the held key in Auto | Only what Kural recognises: a program such as ssh with another host, an address of his network, a serial port or a CAN bus, a robot's or controller's name beside something Kural can't look into, a container whose command or settings name such an address |
| This computer has more names | Its own network addresses, its name, what its hosts file turns to itself, and Docker's own network are this computer, in every mode; a cluster that runs here (kind, minikube, k3s) is it in Auto |
| A project called robot | Its containers, pods, databases, packages, topics and web pages are none. A robot is a name where an address stands: `ROBOT_HOST=ur10e`, `--host robot-cell3`, `ssh robot`. Services of the same compose file and simulators (`ursim`, `robot-sim`) are this computer |
| What this costs | A compiled program of his own, a container or a command with sudo that takes a robot's address from somewhere else runs without a card in Auto. On Linux every other program is still stopped at the connection itself; on Windows and a Mac nothing stands there |
| Run beside Copy | Waits for his Enter only where Auto would ask, too |
| Agent and Plan | As before |
