# Eleventh round (26 Dec 2026, 22:15 to 23:00)

What he said: "multi agents still doesn't work. We need multi-agents." "please make multi-agents work." He had asked a chat to count 1, 2, 3 with three agents, and it answered that it has no tool for it. Also: make Kural faster where it is worth it, prepare it for the Mac, then a pull request to `main` and a v2.0.0 alpha, so that he can test on all systems and make a beta.

This page wins over `features-agents.md` where they differ.

## Agents: how they work

1. **One job is one chat.** The chat he writes in leads. It starts agents with a tool of Kural, for Claude and for ChatGPT alike. Claude Code's own `Task` tool stays off: its helpers can't be seen, stopped or answered one by one.
2. **They simply start.** No plan card and no question before it. "Do this with three agents" starts three agents. Without being asked the lead takes agents only when a job clearly falls into parts that don't wait for each other. Three to start with, more when he asks for more, at most eight in one call; at most four work at the same time, the others wait.
3. **An agent is a chat like any other**, with `parent` set: the same engine, permissions, steps, thinking, limits. It is not in the list of chats, not on the Board and not in search as a chat of its own. It can't start agents and can't ask the user questions of taste: it decides, or says it in its report.
4. **All work in his files, no copies.** The first agent that changes a file owns it until all are done. Another one that wants it is refused with the name of the owner and puts it in its report; the lead does it afterwards. So there is never a clash, nothing to merge, and nothing to install twice. Changes count as changes of the leading chat's answer: the line "3 files changed", Review, Undo and Commit stand there and hold everything.
5. **What he sees** in the chat, where the agents were started: one card with a line per agent: its slash (the slash rule of `final-design.md` section 12: leans and moves while it works, amber when it waits for him, red when it failed, upright and green when it is done), its name, one short word or what it does now ("Reading a.py"), its time. Above it: "3 agents" with the time, and Stop while they work. A click on a line opens that agent's chat in the same place, with the way back in its head ("Translate the panel / Panel texts") and a chat box "Tell this agent something". When all are done the card folds to one line that can be opened again.
6. **Questions of an agent** (may I run this command?) stand in the leading chat, below the card, with the agent's name in front. They are answered there, or in the agent's own view: one question, two places. The chat, its tab, the bell and the Board say "needs you" as always.
7. **Mode**: the agents have the mode of the chat (Agent, Plan, Auto), and follow when it changes. In Plan they only read. "Allow all" of the chat counts for its agents, theirs for nobody else.
8. **Model**: the model of the chat, unless he or the lead names another one from the list of his models. Small, clear work may go to a smaller model of the same AI.
9. **Stop** on the card stops all agents, Stop on a line stops one; Esc and Stop of the chat stop everything. What they did stays. Continue goes on with the agents that were stopped or cut off. Kural closed or crashed in between: the lines say "Stopped", nothing hangs.
10. **He writes meanwhile** into the leading chat: the lead reads it at once, not only when all agents are done; it can go on waiting, tell an agent something, stop one or start another.
11. **When it goes wrong**: an agent that fails, reaches the limit or has no internet says so in its line, the others go on, and the lead gets it in the result and says it in the answer. It never says "done" for something that wasn't.
12. **Split** (in the chat box beside the model, only with text in it; also in the + menu and as /split): sends the message with the wish to do it with agents.

## The contract between host and page

Item in the leading chat, `k: "agents"`:
`{k: "agents", id, at, state: "run" | "done" | "stopped", t0, ms, list: [{chat, t, model, state: "wait" | "run" | "ask" | "ok" | "err" | "stopped", now, ms, why?, files?}]}`
- `chat`: the id of the agent's chat (`parent` = the leading chat). `now`: what it does, as in `sub` of a chat. `files`: how many it changed.
- `me` item with `agents: true`: sent with Split.
- An `ask` item of an agent is mirrored into the leading chat with `agent: {chat, t}`; answering either one settles both.
Calls of the page: `agents.stop {chat, agent?}` (without agent: all of them), `agents.go {chat}` = Continue. An agent's chat is opened with the same calls as any chat; messages to it with the same `chat.send`.
Tools of the lead (server `kural` for Claude, dynamic tools for ChatGPT): `start_agents {agents: [{name, task, files?, model?}]}` and `wait_for_agents {}`, `tell_agent {name, message}`, `stop_agent {name}`. `start_agents` waits for all and returns their reports; when the user writes meanwhile it returns at once and says that they still work.
