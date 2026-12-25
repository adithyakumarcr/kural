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
| Split | A button. 3 agents to start with; more when the user asks for more. |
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
