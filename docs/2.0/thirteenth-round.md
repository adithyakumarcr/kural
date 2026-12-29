# Thirteenth round (29 Dec 2026): 16 points after the first look at alpha.6

This file wins over every older one in docs/2.0. The words in quotes are the owner's. "Rules that don't bend" (README.md) and "Rules for every area" (eighth-round.md) stay in force, except where a point here says otherwise in words.
Goal: v2.0.0-alpha.7, quickly. Automatic tests of what changed and one short look in a running copy; no long rounds of trying.

## 1. The window is called Settings (area: tidy)
"Call this page Settings on top. I always think that Colours and themes is the page name and there are settings below."
- The window has one name, **Settings**, at its top left above the list, as large as a window's title. The page on the right has its own, clearly smaller heading in line with it, so that nobody takes "Colours and themes" for the name of the window. No new box, no new line, no icon. Narrow windows: Settings on top, then the pages.

## 2. Kural Rules (area: rules)
"Rules under AI as a separate section called Kural Rules. The user can give common rules here, and when he says in the chat 'I want this as part of the Kural rules' or 'I want it this way', it is set up. He can customise on a higher level."
- A page **Kural Rules** in Settings, right under AI: the rules that count in every project and every chat, for Claude, ChatGPT and agents. Write one, change it in its place, switch it off, delete with Undo, order by dragging or with the keyboard. Empty: one sentence and three examples he can take with a click.
- They are the rules "for every project" that exist already (app/host/rules, `every`), so nothing exists twice; the page Rules of a project shows them as one quiet line that leads there.
- **From the chat**: when he says something that is meant to last ("always", "from now on", "add this to the Kural rules", "I want it this way every time"), the AI proposes the rule with its exact words on the card that is there (RuleAsk): *All projects* (Kural Rules) or *This project*. His click saves it, never the AI alone. When he names Kural Rules himself, All projects is the first button. The AI can also propose to change or remove one of them, on the same card, with old and new words.
- A rule never gives permission for anything: that stays in permission-policy.js.

## 3. Roles: only the model (area: roles)
"What it may do isn't needed. The model is a good idea. Remove how long it thinks."
- Both rows go from the form, the file format and the behaviour. Saved values are no longer read. A role of his own that said "Changes nothing" gets the sentence "Change nothing: only read and report." at the end of its instructions once, so that the wish isn't lost silently. Ready-made ones say it in their words already, or get it.

## 4. Skills from anywhere (area: skills)
"Add a skill from a GitHub repo, ssh or https; the available skills online, grouped, like brainstorming; and search."
- Settings > Skills has two parts: **Yours** and **Find skills**.
- Find skills: a search field over everything, and groups by what they are for (Thinking and planning, Writing code, Testing and review, Design, Documents, Data, and so on), not by who made them. Each line: name, one sentence, where it is from, *Add*. A click opens what it is: its text, the files it brings, and whether it holds scripts.
- Sources: well-known public collections on GitHub (Anthropic's skills, superpowers with brainstorming, and a few more that are really good), read at a fixed place without a login, kept for a day; and whatever public search for skills exists and answers without an account.
- **Add from an address**: `owner/repo`, an https address (also of a folder inside a repository), or ssh (`git@host:path`), with his own Git and his own keys; Kural never sees them. A repository with several skills shows them all, to be ticked.
- Adding shows first what comes: text and scripts are somebody else's. Nothing of it runs while it is added; no hooks, no links that lead out of the folder, limits for number and size, no secret files. For all projects or for this one. Remove and *Update* when there is something newer.

## 5. Shortcuts (area: tidy)
- The page "Shortcuts for messages" is called **Shortcuts**, everywhere.

## 6. Connectors: search goes on by itself (area: roles)
"Don't show 'Not in Kural's short list', search directly."
- Typing filters Kural's own list at once, and the public list is searched by itself shortly after the last letter (from two letters on). Both results stand in one list, his and the known ones first. While it looks: one quiet line. Nothing found: "Nothing found for “garmin”." with *Add by hand*. No network: says so with *Try again*. The button "Search the public list" and the sentence about the short list are gone. An older answer never overwrites a newer one.

## 7. Remote PC (area: tidy)
- "Computers" is called **Remote PC** everywhere he reads it (settings, menus, search, cards, voice words also keep understanding "computer"). In a sentence: "a remote PC", several: "remote PCs". Names in the code stay.

## 8. "What leaves this computer" goes (area: tidy)
- The section leaves Settings, the search and what Kural says about itself. Its text stays for whoever is asked by a customer: docs/2.0/what-leaves.md.

## 9. Effort (area: wizard)
"Low, Medium, High... the same way Claude Code has it."
- The model menu of the chat box, as in his picture: the models with their number keys, a line, **Effort** with its value and an arrow, a line, **More models** with an arrow. Effort opens beside it: one sentence ("Higher effort means more thorough answers, but takes longer and uses your limits faster."), Low, Medium, High, Extra, Max, with the usual one marked *Recommended* and Max with "uses much more", a line, and the switch **Ultracode**: "Big coding tasks. Kural plans and shares the work among agents."
- The chat box shows model and effort: "Opus 5.6 High", with "Ultracode" when it is on.
- Only levels the chosen model has (Claude Code and Codex say which). A model without effort shows no Effort. For ChatGPT the same menu with its own levels.
- Kept with the chat; a new chat begins with what he chose last; agents take over their leader's. It can be changed in a running chat, for the next message, without losing the conversation.
- Ultracode: the highest usual effort, and the AI is told to plan big work first and share it among Kural's agents by itself. It gives no permission.

## 10. More models (area: wizard)
- **More models** opens a list of the older models that can still be used with his login: for Claude the exact model names, for ChatGPT what its program lists as further ones. Never a name that was guessed: each is checked against the maker's documentation or program. One that his account doesn't have says so in one sentence with a button back to the usual model, and the message isn't lost.

## 11. Plan mode works in the terminal (area: browse)
"Plan must be able to do terminal actions. Everything is allowed except modifying the code in the workspaces."
- Plan runs commands without a card, looks things up, uses connectors, the browser and remote PCs under the rules of Agent, and may write outside the project's folders under the rules of Agent (the temp folder freely).
- It may not change the code of the project: no Write or Edit there, no command that is seen to do so (redirecting into a file, sed -i, rm, mv, git commit/checkout/reset/merge/rebase/stash/push, a formatter, installing packages into it). What Git ignores there (build output, caches) may change, so tests and builds run.
- And because no list of commands is complete: when a command in Plan changed the code all the same, Kural puts exactly that back from its record (never what he or another chat changed meanwhile), and says so in one line to him and to the AI.
- What always asks goes on asking, also in Plan: machines, main, passwords, sudo and what can't be undone, files outside.
- The plan at the end and *Build it* stay as they are.

## 12. No Commands in a project's settings (area: tidy)
- The section goes. Preview goes on finding the commands by itself; where it can't, Preview itself asks for the command, and there a wrong one can be changed. What was typed before goes on counting.

## 13. Remove a folder in the Explorer (area: fasttab)
- Right click on a folder of the project: **Remove folder from project**. As in Manage project: at once, with Undo, nothing on the disk changes. Not on folders inside one.

## 14. Tab in the terminal is back (area: fasttab)
"The tab completion in the terminal is gone. I need that back."
- As in 1.3 (extension/lib/tab/terminal.js, its lessons in CLAUDE.md): suggestions while typing in the terminal, Tab takes one: commands, options, files, what he used before, one line from the model for Tab (with a commit message from the changes), and plain words ("push this to main") that become a command. Never run by itself, only written. On at once for everybody, off with the switch for Tab completion in Settings > General, which gets the row "In the terminal, too".
- Only what begins with what was typed. No waiting for the model: the list stands at once and the model's line comes in when it is there. Nothing from a line that may hold a password goes anywhere. In the terminal of a robot or remote PC only what the shell itself offers.

## 15. ChatGPT is asked without a card (area: browse)
"I don't want to see Ask ChatGPT again and again. It can do it automatically."
- When the other AI is set up and signed in and has room in its limit, Kural asks it at once, in every mode. The chat shows the line "Asking ChatGPT" with what is sent, to unfold, and Stop. This changes the older decision "only after a yes".
- A card stays only where he has to do or decide something: add it, sign in, its limit is used up, or a file goes along that may hold a password or lies outside the project. What Kural hides from Claude is hidden from the other AI, too. It still gets only the text and the files named, in an empty folder.

## 16. Agents talk with each other, like in a group chat (areas: team = host, talk = page)
"I cannot have agents do a back and forth conversation. When two agents are working I must be able to see them in a group chat."
- **A conversation**: he says "let two agents discuss this", "a role play with Maya, Sam and Arjun", "let them talk, you only watch". The leading AI starts it once with a tool; from then on Kural leads it: one speaks after the other, each hears what was said since its last turn, each with its own name, role and model (Claude and ChatGPT mixed too). The leading AI isn't asked between two turns.
- It goes on until he stops it, the agreed number of turns is reached, or all have nothing more to say. Without a number: 20 turns. "Until I stop": without an end, but it pauses by itself when a limit of the plan is nearly used up and every 200 turns, with *Go on*.
- **While agents work** they can write to each other, too (to one or to all). It is read at the next step, never an instruction that gives permission.
- **What he sees**: in the chat, in the flow, a group chat: sign and name in the role's colour, the words as they are written, who writes now. No boxes. Long ones show the end and *Show all*. Above it who takes part, *Pause* and *Stop*. While it runs the chat box writes to the group: "To everyone", or one of them (also with @name). His words come next.
- Afterwards the leading AI gets the conversation (its end in full, the rest short) and says in a sentence or two what came out of it, or goes on with the work.
- Contract between host and page. Item in the leading chat: `{k: "group", topic, state: "run"|"pause"|"done"|"stopped"|"err", who: [{chat, t: name, model, role?: {t, id?, sign?, color?}}], list: [{id, by: <chat>|"me"|"lead", to?: <chat>, t: text, at}], live: null | {by: <chat>, t: text so far}, turns, most: 0 = no end, why?: a sentence, t0, ms}`. Events of the chat: `{k: "said", id: item, m: {one of list}}` adds one and clears live, `{k: "live", id: item, live}` replaces what is being written (a few times a second at most, not kept on disk). Everything else through the usual change of an item. Commands of the page: `group.say {chat, item, text, to?}`, `group.pause {chat, item}`, `group.go {chat, item}`, `group.stop {chat, item}`. Messages between working agents stand in an item of the same kind with `work: true` (no turns, no pause).

## Tried with the real Claude Code (2.1.358, 29 December 2026)
`node app/host/claude/test/real.mjs effort talk pause crew shell ultra` (a login, a little of the plan, a throwaway folder):
- The effort changes from one message to the next in the same running program: Claude Code tells its commands `low`, `high`, `max` in `$CLAUDE_EFFORT`.
- Two agents talk, his words in between are taken up, pause, go on, stop, and one of them answers afterwards. Agents side by side report when the leading answer has ended.
- Plan runs a command; one that would change the code is refused, without a card. Ultracode writes a small module with its test.
- **What it found**: after its `result` the real program sends one more message, `command_lifecycle` with `completed`. Kural took it for writing, so a waiting answer ("parked") never ended: every conversation of agents hung at its end. The stand-in sends it now too. A change to how an answer ends or waits is tried with the real program before a release.
- Not tried for real: ChatGPT in a conversation, fetching a skill from GitHub in Kural itself.
